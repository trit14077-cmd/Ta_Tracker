-- 0127_sub_site_code.sql – hai trường mới trên hồ sơ ứng viên (mục 2 Vị trí): Sub (theo vị trí) và Site số (theo kho).
-- Cần 0122 trước. Chỉ thêm cột trống, không đổi hồ sơ nào. Quan hệ vị trí -> Sub, kho -> mã site: shared/siteCodes.ts.
-- Hoàn tác: supabase/rollback/0127_sub_site_code_rollback.sql
alter table public.recruitment_records add column if not exists sub_position text not null default '';
alter table public.recruitment_records add column if not exists site_code text not null default '';

insert into public.dropdown_options (list_key, value, sort_order) values
  ('sub_position', 'Pick Pack', 0),
  ('sub_position', 'Inbound', 1),
  ('sub_position', 'Outbound', 2),
  ('sub_position', 'Inventory', 3),
  ('sub_position', 'Forklift', 4),
  ('sub_position', 'Reachtruck', 5),
  ('site_code', '1291', 0),
  ('site_code', '1330', 1),
  ('site_code', '1399', 2),
  ('site_code', '1331', 3),
  ('site_code', '1332', 4),
  ('site_code', '1368', 5),
  ('site_code', '1386', 6),
  ('site_code', '1360', 7),
  ('site_code', '1361', 8),
  ('site_code', '1362', 9),
  ('site_code', '1363', 10),
  ('site_code', '1324', 11),
  ('site_code', '1325', 12),
  ('site_code', '1326', 13),
  ('site_code', '1312', 14),
  ('site_code', '1379', 15),
  ('site_code', '1355', 16),
  ('site_code', 'IB', 17),
  ('site_code', 'OB', 18),
  ('site_code', '1336', 19),
  ('site_code', '1337', 20),
  ('site_code', '1338', 21),
  ('site_code', '1339', 22),
  ('site_code', '1357', 23),
  ('site_code', '1358', 24),
  ('site_code', '1359', 25),
  ('site_code', '1352', 26),
  ('site_code', '1354', 27),
  ('site_code', '1388', 28),
  ('site_code', '1389', 29),
  ('site_code', '1391', 30),
  ('site_code', '1392', 31),
  ('site_code', '1393', 32)
on conflict (list_key, value) do nothing;

-- danh sách cột ghi được qua RPC: như 0086, thêm sub_position, site_code
create or replace function public.rr_writable_columns() returns text[]
language sql immutable set search_path = ''
as $$
  select array[
    'full_name','phone','email','position','rank','region','location','unit','dept','site','sub_source',
    'r1_date','r1_time','r1_status','r1_sub_status','r1_note','r1_cdd_fb',
    'r2_date','r2_time','r2_status','r2_sub_status','r2_note','r2_cdd_fb',
    'ob_date','ob_status','ob_sub_status','hire_type','ob_note',
    'basic_salary','meal_allowance','fmcg_allowance','attraction_allowance','nightshift_allowance',
    'probation_pct','probation_period','contract_signed_date','emp_id',
    'doc_099_250','dept_confirm','ob_mail','probation_contract_type','probation_contract','drive_upload',
    'edu_certificate','health_check','id_card','resume','doc_note',
    'emp_status','attrition_date','attrition_reason','attrition_sub_reason','attrition_note','cutoff','cutoff_mail',
    'gender','birth','ethnicity','address','cv_link','forklift_cert',
    'contract_sign_status','salary_pay_status','wd_process','wd_step','wd_status','pending_at','wd_deadline','wd_note',
    'education_level','experience_years','experience_summary','r2_interviewer','current_salary','salary_expectation',
    'source','ob_month','offer_status','sub_position','site_code'
  ]::text[]
$$;

-- v_records dùng r.*: phải tạo lại view thì mới thấy cột mới
drop view public.v_records;
create view public.v_records with (security_invoker = true) as
select
  r.*,
  public.rr_tenor(r.ob_date, r.emp_status, r.attrition_date, (now() at time zone 'Asia/Ho_Chi_Minh')::date) as tenor,
  public.rr_board_col(r.r1_status, r.r1_date, r.r2_status, r.r2_date, r.ob_status, r.ob_date) as board_col,
  public.rr_board_sub(r.r1_status, r.r1_date, r.r2_status, r.r2_date, r.ob_status, r.ob_date) as board_sub,
  public.rr_has_phone_dup(r.id, r.phone, r.is_archived) as has_phone_dup,
  (select f.file_name from public.record_files f
    where f.record_id = r.id and f.kind = 'cv' and f.deleted_at is null order by f.uploaded_at desc limit 1) as cv_file
from public.recruitment_records r;

revoke all on public.v_records from anon, authenticated;
grant select on public.v_records to authenticated, service_role;

-- ô lọc tự thêm (0122): nhận hai trường mới
do $mig$
declare
  d text := replace(pg_get_functiondef('public.rr_extra_filter_sql(jsonb)'::regprocedure), E'\r', '');
  a constant text := $a$'experience_summary','offer_status']$a$;
begin
  if position('sub_position' in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception '0127: rr_extra_filter_sql does not match 0122'; end if;
  execute replace(d, a, $a$'experience_summary','offer_status','sub_position','site_code']$a$);
end $mig$;
