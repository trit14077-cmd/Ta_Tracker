-- 0101: Báo cáo HR – chỉ admin đọc/ghi số người nghỉ đã đếm, chi phí, ghi chú.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/hr_report_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  a  uuid := '00000000-0000-4000-8000-0000000101a0';
  t1 uuid := '00000000-0000-4000-8000-0000000101b1';
  att jsonb := '[{"month":1,"site":"DC A","invol":false,"blue":true,"n":2},{"month":1,"site":"DC A","invol":false,"blue":true,"n":1}]';
  cst jsonb := '[{"month":1,"cost":1000000,"ob":5,"budget":2000000}]';
  ok boolean;
begin
  insert into auth.users (id) values (a), (t1);
  insert into public.pics (code, name) values ('HRR-P1', 'HRR-P1') on conflict do nothing;
  insert into public.profiles (id, username, full_name, role, pic_code, active) values
    (a, 'hrr_admin', 'Admin Test', 'admin', null, true),
    (t1, 'hrr_t1', 'TA Một', 'pic', 'HRR-P1', true);

  execute 'set local role authenticated';

  perform set_config('request.jwt.claim.sub', t1::text, true);
  ok := false;
  begin perform public.hr_attrition_import(2026, att); exception when others then ok := true; end;
  assert ok, 'TA không nhập được số nghỉ';
  ok := false;
  begin perform public.hr_cost_import(2026, cst); exception when others then ok := true; end;
  assert ok, 'TA không nhập được chi phí';
  ok := false;
  begin perform public.hr_report_note_save('2026-W51|Ambient FMCG', 'x', '', ''); exception when others then ok := true; end;
  assert ok, 'TA không ghi được ghi chú';

  perform set_config('request.jwt.claim.sub', a::text, true);
  assert public.hr_attrition_import(2026, att) = 1, 'dòng trùng khóa được cộng gộp';
  assert (select n from public.hr_attrition_counts where year = 2026) = 3, 'cộng đúng số người';
  assert public.hr_cost_import(2026, cst) = 1, 'admin nhập được chi phí';
  perform public.hr_report_note_save('2026-W51|Ambient FMCG', 'thiếu nguồn', 'chạy ads', '');
  perform public.hr_report_note_save('2026-W51|Ambient FMCG', 'thiếu nguồn 2', 'chạy ads', 'ngân sách');
  assert (select root_cause = 'thiếu nguồn 2' and support = 'ngân sách' from public.hr_report_notes), 'lưu lại thì ghi đè';

  ok := false;
  begin perform public.hr_report_note_save('sai', '', '', ''); exception when sqlstate 'PT422' then ok := true; end;
  assert ok, 'khóa sai dạng bị chặn';
  ok := false;
  begin perform public.hr_attrition_import(2026, '[]'); exception when sqlstate 'PT422' then ok := true; end;
  assert ok, 'danh sách rỗng bị chặn, không xóa mất số cũ';

  perform set_config('request.jwt.claim.sub', t1::text, true);
  assert (select count(*) from public.hr_attrition_counts) = 0, 'TA không đọc được số nghỉ';
  assert (select count(*) from public.hr_costs) = 0, 'TA không đọc được chi phí';
  assert (select count(*) from public.hr_report_notes) = 0, 'TA không đọc được ghi chú';
  raise notice 'HR_REPORT_TEST_PASSED';
end $$;
rollback;
