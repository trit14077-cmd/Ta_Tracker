-- 0067_saved_filters.sql – Task 29: lưu bộ lọc bảng ứng viên (thiết kế sếp duyệt 03/12/2026).
-- 1) Bộ lọc riêng: user_preferences.filters = {"items":[{id,name,filters,sortBy,sortDir}], "default": "p:<id>" | "s:<id>" | null},
--    tối đa 10 bộ / người, theo tài khoản (đổi máy vẫn còn). Ghi qua PostgREST như cột hiển thị (RLS: chỉ dòng của mình).
-- 2) Bộ lọc dùng chung: dùng lại bảng saved_views (0005) + view_save / view_delete (0020, chỉ Admin), đánh dấu
--    config.kind = 'candidate_filter'. TA đọc được (sv_read), không sửa được. view_delete: không còn chặn "view cuối cùng"
--    với bộ lọc dùng chung (luật cũ chỉ áp cho view của hệ cũ).
-- 3) list_candidates (0065) thêm 2 ô lọc: p_filters.loss = nhóm lý do mất ứng viên (company | candidate | contact | other)
--    và p_filters.rehire = '1' (hồ sơ khớp danh sách "Không nên tuyển lại" đang hiệu lực, giống cờ rehire_flags).
-- Không đổi dữ liệu cũ. Hoàn tác: supabase/rollback/0067_saved_filters_rollback.sql.

-- ============ 1) bộ lọc riêng ============
alter table public.user_preferences
  add column if not exists filters jsonb not null default '{"items":[],"default":null}'::jsonb;
alter table public.user_preferences drop constraint if exists user_preferences_filters_chk;
alter table public.user_preferences add constraint user_preferences_filters_chk check (
  jsonb_typeof(filters) = 'object'
  and jsonb_typeof(coalesce(filters -> 'items', '[]'::jsonb)) = 'array'
  and jsonb_array_length(coalesce(filters -> 'items', '[]'::jsonb)) <= 10
  and pg_column_size(filters) <= 32768
);

-- ============ 2) bộ lọc dùng chung: view_delete (0020) ============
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
  if coalesce(cur.config ->> 'kind', '') <> 'candidate_filter'
     and (select count(*) from public.saved_views where coalesce(config ->> 'kind', '') <> 'candidate_filter') <= 1 then
    raise exception 'LAST_VIEW' using errcode = 'PT400', detail = 'Phải còn ít nhất một view trong hệ thống.';
  end if;
  delete from public.saved_views where id = p_id;
  perform app.audit(me, 'VIEW', 'saved_view', cur.name, 'Xóa view "' || cur.name || '"');
end $$;

-- ============ 3) ô lọc mới ============
-- Nhóm lý do (= reasonGroup trong shared/reasonRules.ts; ngoài 3 nhóm, kể cả "(Chưa ghi lý do)", là 'other').
create or replace function public.rr_loss_group(p_reason text)
returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_reason in ('Không đạt chuyên môn', 'Thái độ', 'Độ tuổi', 'Sức khỏe', 'Hợp vị trí khác hơn') then 'company'
    when p_reason in ('Lương', 'Phụ cấp, chế độ', 'Xa nơi ở', 'Ca xoay', 'Môi trường làm việc (nóng, bê vác)',
                      'Công việc đi lại nhiều', 'Định hướng nghề nghiệp', 'Gia đình', 'Nhận việc nơi khác',
                      'Lý do cá nhân khác') then 'candidate'
    when p_reason in ('Không liên lạc được', 'Không đến') then 'contact'
    else 'other' end
$$;

-- Mã hồ sơ (người gọi xem được) khớp 1 dòng "Không nên tuyển lại" đang hiệu lực theo SĐT / email / CCCD
-- (cùng điều kiện app.rehire_find). Chỉ trả mã hồ sơ, không lộ nội dung danh sách.
create or replace function public.rr_rehire_ids()
returns bigint[]
language sql stable security definer set search_path = ''
as $$
  with d as (
    select phone, email, id_number from public.do_not_rehire
     where status = 'active' and (expires_at is null or expires_at >= public.rr_today())
  )
  select coalesce(array_agg(r.id), '{}'::bigint[])
    from public.recruitment_records r
    left join public.hr_info h on h.record_id = r.id
   where exists (select 1 from d)
     and exists (select 1 from d
                  where (d.phone <> '' and d.phone = app.rehire_phone(r.phone))
                     or (d.email <> '' and d.email = app.rehire_email(r.email))
                     or (d.id_number <> '' and d.id_number = app.rehire_idn(h.id_number)))
     and app.can_see_record(r.pic)
$$;

-- ============ list_candidates (0065) + lọc lý do mất / không tuyển lại ============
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
  v_loss text;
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
    -- Task 29: có ít nhất 1 bước mất ứng viên (như report_loss_reasons, không giới hạn ngày) thuộc nhóm lý do đã chọn
    v_loss := p_filters ->> 'loss';
    if v_loss in ('company', 'candidate', 'contact', 'other') then
      v_where := v_where || format(
        ' and ((r1_status in (''Failed'', ''Không liên lạc được'') and public.rr_loss_group(public.rr_loss_reason(r1_status, r1_sub_status)) = %1$L)'
        || ' or (r2_status in (''Failed'', ''Canceled'', ''Không liên lạc được'') and public.rr_loss_group(public.rr_loss_reason(r2_status, r2_sub_status)) = %1$L)'
        || ' or (ob_status in (''Canceled'', ''Noshow'', ''Không liên lạc được'') and public.rr_loss_group(public.rr_loss_reason(ob_status, ob_sub_status)) = %1$L))',
        v_loss);
    end if;
    -- Task 29: khớp danh sách "Không nên tuyển lại" (tính 1 lần cho cả câu)
    if p_filters ->> 'rehire' = '1' then
      v_where := v_where || ' and v.id = any ((select public.rr_rehire_ids())::bigint[])';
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

revoke all on function public.rr_loss_group(text), public.rr_rehire_ids() from public, anon;
grant execute on function public.rr_loss_group(text), public.rr_rehire_ids() to authenticated, service_role;
