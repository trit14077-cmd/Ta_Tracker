-- 0065_stuck_alerts.sql – Task 28: cảnh báo ứng viên kẹt ở một bước quá lâu (sếp duyệt 03/12/2026).
--
-- Hồ sơ (không lưu trữ) ở 1 trong 5 trạng thái chờ:
--   r1_pending : R1 = Pending, chưa có R2 / OB                  – tính từ ngày R1 (không có: ngày tạo)
--   r1_passed  : R1 = Passed, R2 còn trống, chưa có OB          – tính từ ngày R2 nếu đã hẹn, không thì ngày R1
--   r2_pending : R2 = Pending, chưa có OB                        – tính từ ngày R2
--   r2_passed  : R2 = Passed, chưa có OB / ngày OB               – tính từ ngày R2
--   ob_wait    : OB = Pending / Accepted, đã có ngày OB          – tính từ ngày OB
-- (r1..r2: nếu status_history có lần đổi sau mốc ngày đó thì lấy lần đổi gần nhất; KIV không phải trạng thái chờ.)
--   "kẹt"  = số ngày > ngưỡng của trạng thái và <= stale_after;
--   "treo" = số ngày > stale_after (mặc định 90) – không cảnh báo, chỉ để dọn.
-- Ngưỡng: app_settings 'stuck_rules' (Admin sửa, mọi người đọc); thiếu / sai thì dùng mặc định 7 / 7 / 7 / 14 / 7 / 90.
-- Không thêm cột dữ liệu. list_candidates (0010) định nghĩa lại: thêm lọc p_filters.stuck = 'stuck' | 'treo',
-- sắp xếp theo stuck_days, mỗi dòng có stuck_state / stuck_days / stuck_limit / stuck_level.
-- Rollback: supabase/rollback/0065_stuck_alerts_rollback.sql

-- ============ ngưỡng ============
insert into public.app_settings (key, value, sensitive) values
  ('stuck_rules', '{"r1_pending":7,"r1_passed":7,"r2_pending":7,"r2_passed":14,"ob_wait":7,"stale_after":90}'::jsonb, false)
on conflict (key) do nothing;

-- Ngưỡng đang áp: mặc định, đè bằng giá trị hợp lệ (số nguyên 1..365) trong app_settings.
create or replace function public.stuck_rules()
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  d jsonb := '{"r1_pending":7,"r1_passed":7,"r2_pending":7,"r2_passed":14,"ob_wait":7,"stale_after":90}';
  s jsonb;
  k text;
  v int;
begin
  select value into s from public.app_settings where key = 'stuck_rules';
  if jsonb_typeof(s) = 'object' then
    foreach k in array array['r1_pending','r1_passed','r2_pending','r2_passed','ob_wait','stale_after'] loop
      if jsonb_typeof(s -> k) = 'number' and (s ->> k) ~ '^\d{1,3}$' then
        v := (s ->> k)::int;
        if v between 1 and 365 then d := jsonb_set(d, array[k], to_jsonb(v)); end if;
      end if;
    end loop;
  end if;
  return d;
end $$;

-- Đoạn SQL "cross join lateral (…) stk" cho bảng có alias p_alias: stk.stuck_state, stuck_days, stuck_limit, stuck_level
-- ('stuck' | 'treo' | null). Ngưỡng chép thành hằng số (đọc 1 lần), ngày hôm nay = p_today.
create or replace function public.rr_stuck_lateral_sql(p_alias text, p_today date)
returns text
language plpgsql stable security invoker set search_path = ''
as $$
declare
  a text := quote_ident(p_alias);
  r jsonb := public.stuck_rules();
begin
  return format($s$ cross join lateral (
    select y.stuck_state, y.stuck_days, y.stuck_limit,
           case when y.stuck_days > %3$s then 'treo' when y.stuck_days > y.stuck_limit then 'stuck' end as stuck_level
      from (select x.stuck_state, %2$L::date - x.since as stuck_days,
                   case x.stuck_state when 'r1_pending' then %4$s when 'r1_passed' then %5$s when 'r2_pending' then %6$s
                                      when 'r2_passed' then %7$s when 'ob_wait' then %8$s end as stuck_limit
              from (select s.stuck_state,
                           case
                             when s.stuck_state = 'ob_wait' then %1$s.ob_date
                             when s.stuck_state = 'r1_pending' then greatest(coalesce(%1$s.r1_date, (%1$s.created_at at time zone 'Asia/Ho_Chi_Minh')::date), s.hist)
                             when s.stuck_state is not null then greatest(coalesce(%1$s.r2_date, %1$s.r1_date, (%1$s.created_at at time zone 'Asia/Ho_Chi_Minh')::date), s.hist)
                           end as since
                      from (select case
                                     when btrim(%1$s.r1_status) = 'Pending' and btrim(%1$s.r2_status) = '' and btrim(%1$s.ob_status) = '' and %1$s.ob_date is null then 'r1_pending'
                                     when btrim(%1$s.r1_status) = 'Passed' and btrim(%1$s.r2_status) = '' and btrim(%1$s.ob_status) = '' and %1$s.ob_date is null then 'r1_passed'
                                     when btrim(%1$s.r2_status) = 'Pending' and btrim(%1$s.ob_status) = '' and %1$s.ob_date is null then 'r2_pending'
                                     when btrim(%1$s.r2_status) = 'Passed' and btrim(%1$s.ob_status) = '' and %1$s.ob_date is null then 'r2_passed'
                                     when btrim(%1$s.ob_status) in ('Pending', 'Accepted') and %1$s.ob_date is not null then 'ob_wait'
                                   end as stuck_state,
                                   (select (max(h.at) at time zone 'Asia/Ho_Chi_Minh')::date from public.status_history h where h.record_id = %1$s.id) as hist
                           ) s
                   ) x
           ) y
  ) stk $s$,
    a, p_today, (r ->> 'stale_after')::int, (r ->> 'r1_pending')::int, (r ->> 'r1_passed')::int, (r ->> 'r2_pending')::int,
    (r ->> 'r2_passed')::int, (r ->> 'ob_wait')::int);
end $$;

-- ============ tổng hợp cho trang chủ + chuông ============
-- {rules, today, stuck, treo, by_state:{r1_pending:n,…}, by_pic:[{pic, stuck, treo}] (chỉ Admin), items:[top 30 kẹt lâu nhất]}
-- SECURITY INVOKER: TA chỉ thấy hồ sơ mình (RLS rr_read).
create or replace function public.stuck_summary(p_today date default null)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  td date := coalesce(p_today, public.rr_today());
  res jsonb;
begin
  execute format($q$
    with s as (
      select r.id, r.candidate_code, r.full_name, coalesce(r.pic, '') as pic, r.position,
             stk.stuck_state, stk.stuck_days, stk.stuck_limit, stk.stuck_level
        from public.recruitment_records r %s
       where not r.is_archived and stk.stuck_level is not null
    )
    select jsonb_build_object(
      'rules', public.stuck_rules(),
      'today', $1,
      'stuck', (select count(*) from s where stuck_level = 'stuck'),
      'treo', (select count(*) from s where stuck_level = 'treo'),
      'by_state', coalesce((select jsonb_object_agg(stuck_state, n) from (select stuck_state, count(*) n from s where stuck_level = 'stuck' group by 1) x), '{}'::jsonb),
      'by_pic', case when (select app.is_admin()) then coalesce((select jsonb_agg(jsonb_build_object('pic', pic, 'stuck', n1, 'treo', n2) order by n1 desc, pic)
                    from (select pic, count(*) filter (where stuck_level = 'stuck') n1, count(*) filter (where stuck_level = 'treo') n2
                            from s group by pic) x), '[]'::jsonb) else '[]'::jsonb end,
      'items', coalesce((select jsonb_agg(jsonb_build_object('candidate_id', id, 'candidate_code', candidate_code, 'full_name', full_name,
                           'pic', pic, 'position', position, 'state', stuck_state, 'days', stuck_days, 'limit', stuck_limit)
                           order by stuck_days desc, id)
                    from (select * from s where stuck_level = 'stuck' order by stuck_days desc, id limit 30) x), '[]'::jsonb))
  $q$, public.rr_stuck_lateral_sql('r', td)) into res using td;
  return res;
end $$;

-- ============ list_candidates (0010) + lọc / cột kẹt ============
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

revoke all on function public.stuck_rules(), public.rr_stuck_lateral_sql(text, date), public.stuck_summary(date) from public, anon;
grant execute on function public.stuck_rules(), public.rr_stuck_lateral_sql(text, date), public.stuck_summary(date) to authenticated, service_role;
