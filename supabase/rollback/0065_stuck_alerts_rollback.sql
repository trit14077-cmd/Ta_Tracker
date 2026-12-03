-- Rollback 0065_stuck_alerts.sql (task 28). Chạy trong SQL Editor nếu cần gỡ.
-- Trả list_candidates về bản 0010, xóa 3 hàm mới và khóa app_settings 'stuck_rules'.
begin;
create or replace function public.list_candidates(
  p_page int default 1, p_page_size int default 25, p_sort_by text default 'id', p_sort_dir text default 'desc',
  p_search text default '', p_filters jsonb default '{}'::jsonb, p_box text default '', p_sub text default '',
  p_tenor text default '', p_dup boolean default false, p_archived boolean default false,
  p_date_from text default '', p_date_to text default ''
) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_page int := greatest(1, coalesce(p_page, 1));
  v_size int := least(200, greatest(10, coalesce(p_page_size, 25)));
  v_sort text := 'id';
  v_dir text := case when lower(coalesce(p_sort_dir, '')) = 'asc' then 'asc' else 'desc' end;
  v_search text := lower(btrim(coalesce(p_search, '')));
  v_like text;
  v_phone text;
  v_from date; v_to date;
  v_subs text[];
  v_where text := format('where is_archived = %L', coalesce(p_archived, false));
  v_total int;
  v_items jsonb := '[]'::jsonb;
  k text;
begin
  if p_sort_by = any (array['id','created_at','candidate_code','full_name','position','site','pic','source','r1_date','r1_status',
                            'r2_date','r2_status','ob_date','ob_month','ob_status','basic_salary','emp_status','attrition_date']) then
    v_sort := p_sort_by;
  end if;

  -- khoảng ngày (ISO): giữ đúng điều kiện cũ "ob_date hoặc r1_date nằm trong khoảng"
  if coalesce(p_date_from, '') ~ '^\d{4}-\d{2}-\d{2}$' then v_from := p_date_from::date; end if;
  if coalesce(p_date_to, '') ~ '^\d{4}-\d{2}-\d{2}$' then v_to := p_date_to::date; end if;
  if v_from is not null then v_where := v_where || format(' and (ob_date >= %L or r1_date >= %L)', v_from, v_from); end if;
  if v_to is not null then v_where := v_where || format(' and (ob_date <= %L or r1_date <= %L)', v_to, v_to); end if;

  -- tìm theo mã / tên / SĐT (chuỗi con, không phân biệt hoa thường; %, _ được hiểu là ký tự thường)
  if v_search <> '' then
    v_like := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    v_phone := regexp_replace(regexp_replace(v_search, '[\s.\-()]', '', 'g'), '^(\+84|0)', '');
    v_where := v_where || format(' and (lower(candidate_code) like %L or lower(full_name) like %L or phone like %L', v_like, v_like, v_like);
    if v_phone <> '' then
      v_where := v_where || format(' or phone like %L', '%' || replace(replace(v_phone, '%', '\%'), '_', '\_') || '%');
    end if;
    v_where := v_where || ')';
  end if;

  if p_box = any (array['lead','r1','lusu','r2','ob']) then v_where := v_where || format(' and board_col = %L', p_box); end if;
  select array_agg(s) into v_subs from unnest(string_to_array(coalesce(p_sub, ''), ',')) s0, lateral (select btrim(s0) s) t
   where s = any (array['lead_new','r1_wait','su','lu','r2_passed','r2_failed','r2_canceled','ob_wait']);
  if v_subs is not null then v_where := v_where || format(' and board_sub = any (%L::text[])', v_subs); end if;
  if p_tenor = any (array['<1D','<3D','<7D','<15D','<30D','>30D']) then v_where := v_where || format(' and tenor = %L', p_tenor); end if;
  if coalesce(p_dup, false) then v_where := v_where || ' and has_phone_dup'; end if;

  if jsonb_typeof(p_filters) = 'object' then
    foreach k in array array['pic','position','site','source','r1_status','r2_status','ob_status','emp_status','ob_month','region','location'] loop
      if coalesce(p_filters ->> k, '') <> '' then v_where := v_where || format(' and %I = %L', k, p_filters ->> k); end if;
    end loop;
  end if;

  -- Hệ cũ so chuỗi: ô trống nhỏ nhất => tăng dần thì trống đứng đầu, giảm dần thì đứng cuối; hòa thì id giảm dần.
  v_dir := v_dir || case when v_dir = 'asc' then ' nulls first' else ' nulls last' end;
  execute 'select count(*) from public.v_records ' || v_where into v_total;
  if v_total > 0 then
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object(''dup'', public.candidate_dup_info(t.id), ''cccd_dup'', public.candidate_cccd_dup_info(t.id))
                                order by t.%I %s, t.id desc), ''[]''::jsonb)
         from (select * from public.v_records %s order by %I %s, id desc limit %s offset %s) t',
      v_sort, v_dir, v_where, v_sort, v_dir, v_size, (v_page - 1) * v_size)
      into v_items;
  end if;

  return jsonb_build_object('items', v_items, 'total', v_total, 'page', v_page, 'pageSize', v_size,
                            'totalPages', greatest(1, ceil(v_total::numeric / v_size)::int));
end $$;

drop function if exists public.stuck_summary(date);
drop function if exists public.rr_stuck_lateral_sql(text, date);
drop function if exists public.stuck_rules();
delete from public.app_settings where key = 'stuck_rules';
commit;
