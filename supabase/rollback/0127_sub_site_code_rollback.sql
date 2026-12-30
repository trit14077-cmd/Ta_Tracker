-- Hoàn tác 0127. Gỡ web bản có Sub / Site (số) trước. MẤT dữ liệu đã nhập ở hai cột này: sao lưu trước khi chạy.
do $mig$
declare d text := replace(pg_get_functiondef('public.rr_extra_filter_sql(jsonb)'::regprocedure), E'\r', '');
begin
  execute replace(d, $a$,'sub_position','site_code']$a$, ']');
end $mig$;
delete from public.dropdown_options where list_key in ('sub_position', 'site_code');

-- danh sách cột ghi được qua RPC: như 0007, thêm offer_status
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
    'source','ob_month','offer_status'
  ]::text[]
$$;

-- v_records dùng r.*: phải tạo lại view thì mới thấy cột mới
drop view public.v_records;
alter table public.recruitment_records drop column if exists sub_position, drop column if exists site_code;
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
