-- 0063_loss_reasons.sql – Task 20: lý do mất ứng viên (thiết kế sếp chốt 03/12/2026, quy tắc ở shared/reasonRules.ts).
-- 1) Danh mục lý do R1/R2/Onboard = một bộ chung 3 nhóm (Công ty không chọn / Ứng viên từ chối / Mất liên lạc).
--    Tên cũ chuyển sang tắt (active = false), không xóa: hồ sơ còn tên lạ vẫn sửa được các ô khác.
-- 2) Hồ sơ: đổi tên lý do cũ sang tên mới (chỉ tên cùng nghĩa, không đoán), chuyển "Tuyển mới / Tuyển thay thế /
--    Tái tuyển dụng" từ ô lý do Onboard sang ô Loại tuyển (nếu ô đó trống), tự điền lý do cho trạng thái
--    "Không liên lạc được" (= Không liên lạc được) và Noshow (= Không đến) khi ô lý do trống.
--    Hồ sơ đổi được tăng row_version (form đang mở báo xung đột thay vì ghi đè). Giá trị cũ lưu ở
--    public.reason_migration_backup_0063 để hoàn tác (supabase/rollback/0063_loss_reasons_rollback.sql).
--    Mỗi nhóm thay đổi ghi 1 dòng nhật ký DROPDOWN (người thực hiện 'system'). Chạy lại không đổi gì thêm.
-- 3) RPC báo cáo "Vì sao mất ứng viên": report_loss_reasons (đếm) + report_loss_reason_rows (danh sách hồ sơ).
-- Gói phần dữ liệu trong 1 khối DO (như 0027): SQL Editor có thể chạy từng câu trên kết nối khác nhau.

create table if not exists public.reason_migration_backup_0063 (
  record_id bigint primary key,
  r1_sub_status text not null,
  r2_sub_status text not null,
  ob_sub_status text not null,
  hire_type text not null,
  row_version int not null,
  backed_up_at timestamptz not null default now()
);
alter table public.reason_migration_backup_0063 enable row level security;
revoke all on public.reason_migration_backup_0063 from public, anon, authenticated;

do $$
declare
  n_ren int; n_hire int; n_auto int;
begin
drop table if exists _reason_ren;
create temporary table _reason_ren (old text primary key, new text not null) on commit drop;
insert into _reason_ren values
  ('Không đáp ứng công việc', 'Không đạt chuyên môn'),
  ('Đổi vị trí', 'Hợp vị trí khác hơn'),
  ('Vị trí phù hợp', 'Hợp vị trí khác hơn'),
  ('Mức lương', 'Lương'),
  ('Phụ cấp', 'Phụ cấp, chế độ'),
  ('Chế độ', 'Phụ cấp, chế độ'),
  ('Xa nhà', 'Xa nơi ở'),
  ('Xoay ca', 'Ca xoay'),
  ('Môi trường', 'Môi trường làm việc (nóng, bê vác)'),
  ('Môi trường nóng', 'Môi trường làm việc (nóng, bê vác)'),
  ('Bê vác nặng', 'Môi trường làm việc (nóng, bê vác)'),
  ('Công việc bê vác nhiều', 'Môi trường làm việc (nóng, bê vác)'),
  ('Đi lại nhiều', 'Công việc đi lại nhiều'),
  ('Công việc di chuyển nhiều', 'Công việc đi lại nhiều'),
  ('Định hướng', 'Định hướng nghề nghiệp'),
  ('Cá nhân', 'Lý do cá nhân khác'),
  ('Cá nhân khác', 'Lý do cá nhân khác');

-- ---------- sao lưu các hồ sơ sắp đổi (lần chạy đầu; chạy lại không ghi đè bản sao lưu) ----------
insert into public.reason_migration_backup_0063 (record_id, r1_sub_status, r2_sub_status, ob_sub_status, hire_type, row_version)
select x.id, x.r1_sub_status, x.r2_sub_status, x.ob_sub_status, x.hire_type, x.row_version
  from public.recruitment_records x
 where x.r1_sub_status in (select old from _reason_ren)
    or x.r2_sub_status in (select old from _reason_ren)
    or x.ob_sub_status in (select old from _reason_ren)
    or x.ob_sub_status in ('Tuyển mới', 'Tuyển thay thế', 'Tái tuyển dụng')
    or (x.r1_sub_status = '' and x.r1_status = 'Không liên lạc được')
    or (x.r2_sub_status = '' and x.r2_status = 'Không liên lạc được')
    or (x.ob_sub_status = '' and x.ob_status in ('Không liên lạc được', 'Noshow'))
on conflict (record_id) do nothing;

-- ---------- nhật ký (trước khi đổi) ----------
insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
select null, 'system', 'admin', 'DROPDOWN', null, '',
       jsonb_build_object('reason', jsonb_build_object('old', r.old, 'new', r.new || ' (task 20: gộp tên lý do; ' || c.n || ' ô lý do)'))
  from _reason_ren r
  cross join lateral (
    select (select count(*) from public.recruitment_records x where x.r1_sub_status = r.old)
         + (select count(*) from public.recruitment_records x where x.r2_sub_status = r.old)
         + (select count(*) from public.recruitment_records x where x.ob_sub_status = r.old) as n
  ) c
 where c.n > 0 or exists (select 1 from public.dropdown_options o
                           where o.list_key in ('r1_sub_status', 'r2_sub_status', 'ob_sub_status') and o.value = r.old and o.active);

-- ---------- hồ sơ: đổi tên lý do ----------
update public.recruitment_records x
   set r1_sub_status = coalesce((select r.new from _reason_ren r where r.old = x.r1_sub_status), x.r1_sub_status),
       r2_sub_status = coalesce((select r.new from _reason_ren r where r.old = x.r2_sub_status), x.r2_sub_status),
       ob_sub_status = coalesce((select r.new from _reason_ren r where r.old = x.ob_sub_status), x.ob_sub_status),
       row_version = x.row_version + 1, updated_at = now()
 where x.r1_sub_status in (select old from _reason_ren)
    or x.r2_sub_status in (select old from _reason_ren)
    or x.ob_sub_status in (select old from _reason_ren);
get diagnostics n_ren = row_count;

-- ---------- hồ sơ: "Tuyển mới…" là loại tuyển, không phải lý do ----------
update public.recruitment_records x
   set hire_type = case when x.hire_type = '' then x.ob_sub_status else x.hire_type end,
       ob_sub_status = '',
       row_version = x.row_version + 1, updated_at = now()
 where x.ob_sub_status in ('Tuyển mới', 'Tuyển thay thế', 'Tái tuyển dụng');
get diagnostics n_hire = row_count;

-- ---------- hồ sơ: trạng thái chỉ có một lý do => tự điền ----------
update public.recruitment_records x
   set r1_sub_status = case when x.r1_sub_status = '' and x.r1_status = 'Không liên lạc được' then 'Không liên lạc được' else x.r1_sub_status end,
       r2_sub_status = case when x.r2_sub_status = '' and x.r2_status = 'Không liên lạc được' then 'Không liên lạc được' else x.r2_sub_status end,
       ob_sub_status = case
         when x.ob_sub_status = '' and x.ob_status = 'Không liên lạc được' then 'Không liên lạc được'
         when x.ob_sub_status = '' and x.ob_status = 'Noshow' then 'Không đến'
         else x.ob_sub_status end,
       row_version = x.row_version + 1, updated_at = now()
 where (x.r1_sub_status = '' and x.r1_status = 'Không liên lạc được')
    or (x.r2_sub_status = '' and x.r2_status = 'Không liên lạc được')
    or (x.ob_sub_status = '' and x.ob_status in ('Không liên lạc được', 'Noshow'));
get diagnostics n_auto = row_count;

if n_hire + n_auto > 0 then
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (null, 'system', 'admin', 'DROPDOWN', null, '',
          jsonb_build_object('reason', jsonb_build_object('old', '', 'new',
            format('task 20: %s hồ sơ chuyển Tuyển mới/Tuyển thay thế/Tái tuyển dụng sang Loại tuyển; %s hồ sơ tự điền lý do Không liên lạc được / Không đến', n_hire, n_auto))));
end if;
raise notice '0063: đổi tên lý do % hồ sơ, chuyển loại tuyển % hồ sơ, tự điền % hồ sơ', n_ren, n_hire, n_auto;

-- ---------- danh mục: tắt tên cũ, thêm bộ mới theo thứ tự của shared/reasonRules.ts ----------
update public.dropdown_options set active = false
 where list_key in ('r1_sub_status', 'r2_sub_status', 'ob_sub_status');

insert into public.dropdown_options (list_key, value, active, sort_order)
select l.list_key, v.value, true, v.ord
  from (values ('r1_sub_status'), ('r2_sub_status'), ('ob_sub_status')) l(list_key)
  join (values
    ('Không đạt chuyên môn', 0, 'company'), ('Thái độ', 1, 'company'), ('Độ tuổi', 2, 'company'),
    ('Sức khỏe', 3, 'company'), ('Hợp vị trí khác hơn', 4, 'company'),
    ('Lương', 5, 'candidate'), ('Phụ cấp, chế độ', 6, 'candidate'), ('Xa nơi ở', 7, 'candidate'),
    ('Ca xoay', 8, 'candidate'), ('Môi trường làm việc (nóng, bê vác)', 9, 'candidate'),
    ('Công việc đi lại nhiều', 10, 'candidate'), ('Định hướng nghề nghiệp', 11, 'candidate'),
    ('Gia đình', 12, 'candidate'), ('Nhận việc nơi khác', 13, 'candidate'), ('Lý do cá nhân khác', 14, 'candidate'),
    ('Không liên lạc được', 15, 'contact'), ('Không đến', 16, 'contact')
  ) v(value, ord, grp)
    -- Onboard không có Failed => không có nhóm "Công ty không chọn"; "Không đến" chỉ có ở Onboard (Noshow)
    on not (l.list_key = 'ob_sub_status' and v.grp = 'company')
   and not (l.list_key <> 'ob_sub_status' and v.value = 'Không đến')
on conflict (list_key, value) do update set active = true, sort_order = excluded.sort_order;

drop table _reason_ren;
end $$;

-- ============ lý do mất ứng viên trong kỳ (biểu đồ "Vì sao mất ứng viên") ============
-- Mất ứng viên = trạng thái của bước là loại / không đi tiếp (REASON_REQUIRED trong shared/reasonRules.ts), theo ngày
-- của bước trong [p_from, p_to]. KIV / Pending không tính. Lý do trống: "Không liên lạc được" / Noshow lấy theo trạng
-- thái, còn lại '(Chưa ghi lý do)'. Trả [[bước, lý do, số], ...] với bước = 'r1' | 'r2' | 'ob'.
create or replace function public.rr_loss_reason(p_status text, p_reason text)
returns text
language sql immutable set search_path = ''
as $$
  select coalesce(nullif(p_reason, ''),
                  case p_status when 'Không liên lạc được' then 'Không liên lạc được' when 'Noshow' then 'Không đến' end,
                  '(Chưa ghi lý do)')
$$;

create or replace function public.report_loss_reasons(p_from date, p_to date, p_filters jsonb default '{}'::jsonb)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  res jsonb;
begin
  perform public.rr_check_periods(jsonb_build_array(jsonb_build_array(p_from, p_to)));
  execute format($q$
    with r as not materialized (select q.* from public.v_report_rows q where %s),
    lst as (
      select 'r1' as st, public.rr_loss_reason(r1s, r1r) as reason
        from r where r1d between $1 and $2 and r1s in ('Failed', 'Không liên lạc được')
      union all
      select 'r2', public.rr_loss_reason(r2s, r2r)
        from r where r2d between $1 and $2 and r2s in ('Failed', 'Canceled', 'Không liên lạc được')
      union all
      select 'ob', public.rr_loss_reason(obs, obr)
        from r where obd between $1 and $2 and obs in ('Canceled', 'Noshow', 'Không liên lạc được')
    )
    select coalesce(jsonb_agg(jsonb_build_array(st, reason, n) order by n desc, reason, st), '[]'::jsonb)
      from (select st, reason, count(*)::int as n from lst group by st, reason) c
  $q$, public.rr_filter_sql(p_filters)) into res using p_from, p_to;
  return res;
end $$;

-- Hồ sơ của một lý do (bấm vào thanh của biểu đồ): tối đa 300 dòng, mới nhất trước. RLS của người gọi áp vào
-- recruitment_records (security invoker) nên TA chỉ thấy hồ sơ mình được xem.
create or replace function public.report_loss_reason_rows(p_from date, p_to date, p_filters jsonb, p_reason text)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  res jsonb;
begin
  perform public.rr_check_periods(jsonb_build_array(jsonb_build_array(p_from, p_to)));
  execute format($q$
    with r as not materialized (
      select q.* from public.recruitment_records q where not q.is_archived and %s
    ), lst as (
      select id, candidate_code, full_name, coalesce(pic, '') as pic, site, position,
             'r1' as st, r1_status as status, r1_note as note, r1_date as d, public.rr_loss_reason(r1_status, r1_sub_status) as reason
        from r where r1_date between $1 and $2 and r1_status in ('Failed', 'Không liên lạc được')
      union all
      select id, candidate_code, full_name, coalesce(pic, ''), site, position,
             'r2', r2_status, r2_note, r2_date, public.rr_loss_reason(r2_status, r2_sub_status)
        from r where r2_date between $1 and $2 and r2_status in ('Failed', 'Canceled', 'Không liên lạc được')
      union all
      select id, candidate_code, full_name, coalesce(pic, ''), site, position,
             'ob', ob_status, ob_note, ob_date, public.rr_loss_reason(ob_status, ob_sub_status)
        from r where ob_date between $1 and $2 and ob_status in ('Canceled', 'Noshow', 'Không liên lạc được')
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', id, 'code', candidate_code, 'name', full_name, 'pic', pic, 'site', site, 'position', position,
             'stage', st, 'status', status, 'note', note, 'date', d) order by d desc, candidate_code), '[]'::jsonb)
      from (select * from lst where reason = $3 order by d desc, candidate_code limit 300) x
  $q$, public.rr_filter_sql(p_filters)) into res using p_from, p_to, p_reason;
  return res;
end $$;

do $$
declare s text;
begin
  foreach s in array array[
    'public.rr_loss_reason(text, text)',
    'public.report_loss_reasons(date, date, jsonb)',
    'public.report_loss_reason_rows(date, date, jsonb, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', s);
    execute format('grant execute on function %s to authenticated, service_role', s);
  end loop;
end $$;
