-- Rollback 0067_saved_filters.sql: trả list_candidates về bản 0065, view_delete về bản 0020; bỏ rr_loss_group, rr_rehire_ids
-- và cột user_preferences.filters (MẤT các bộ lọc riêng đã lưu). Bộ lọc dùng chung trong saved_views giữ nguyên.
-- Chạy trong SQL Editor (1 lần).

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
  v_stk text := public.rr_stuck_lateral_sql('v', public.rr_today());
  v_count_from text := 'public.v_records v';
  v_page_from text := 'public.v_records v';
  k text;
begin
  if p_sort_by = any (array['id','created_at','candidate_code','full_name','position','site','pic','source','r1_date','r1_status',
                            'r2_date','r2_status','ob_date','ob_month','ob_status','basic_salary','emp_status','attrition_date','stuck_days']) then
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
    -- Task 28: chỉ hồ sơ kẹt / treo (chỉ khi lọc mới ghép lateral vào câu đếm)
    if p_filters ->> 'stuck' in ('stuck', 'treo') then
      v_where := v_where || format(' and stk.stuck_level = %L', p_filters ->> 'stuck');
      v_count_from := v_count_from || v_stk;
    end if;
  end if;
  -- lọc / sắp xếp theo kẹt mới cần lateral trong câu chọn trang; còn lại chỉ tính cho các dòng của trang
  if v_sort = 'stuck_days' then v_page_from := v_page_from || v_stk;
  elsif v_count_from <> 'public.v_records v' then v_page_from := v_count_from;
  end if;

  -- Hệ cũ so chuỗi: ô trống nhỏ nhất => tăng dần thì trống đứng đầu, giảm dần thì đứng cuối; hòa thì id giảm dần.
  v_dir := v_dir || case when v_dir = 'asc' then ' nulls first' else ' nulls last' end;
  execute 'select count(*) from ' || v_count_from || ' ' || v_where into v_total;
  if v_total > 0 then
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object(''dup'', public.candidate_dup_info(t.id), ''cccd_dup'', public.candidate_cccd_dup_info(t.id))
                                order by t.%I %s, t.id desc), ''[]''::jsonb)
         from (select p.*, stk.stuck_state, stk.stuck_days, stk.stuck_limit, stk.stuck_level
                 from (select v.* from %s %s order by %s %s, v.id desc limit %s offset %s) p %s) t',
      v_sort, v_dir, v_page_from, v_where,
      case when v_sort = 'stuck_days' then 'stk.stuck_days' else 'v.' || quote_ident(v_sort) end, v_dir, v_size, (v_page - 1) * v_size,
      public.rr_stuck_lateral_sql('p', public.rr_today()))
      into v_items;
  end if;

  return jsonb_build_object('items', v_items, 'total', v_total, 'page', v_page, 'pageSize', v_size,
                            'totalPages', greatest(1, ceil(v_total::numeric / v_size)::int));
end $$;

create or replace function public.view_delete(p_id bigint)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me public.profiles := app.require_admin();
  cur public.saved_views;
begin
  select * into cur from public.saved_views where id = p_id for update;
  if cur.id is null then raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Không tìm thấy view.'; end if;
  if (select count(*) from public.saved_views) <= 1 then
    raise exception 'LAST_VIEW' using errcode = 'PT400', detail = 'Phải còn ít nhất một view trong hệ thống.';
  end if;
  delete from public.saved_views where id = p_id;
  perform app.audit(me, 'VIEW', 'saved_view', cur.name, 'Xóa view "' || cur.name || '"');
end $$;

drop function if exists public.rr_rehire_ids();
drop function if exists public.rr_loss_group(text);
alter table public.user_preferences drop constraint if exists user_preferences_filters_chk;
alter table public.user_preferences drop column if exists filters;

commit;
