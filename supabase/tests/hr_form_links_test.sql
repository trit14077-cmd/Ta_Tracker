-- 0107: link form nhân sự riêng – tạo, mở, gửi một lần, hết hạn, hồ sơ đã xác nhận / lưu trữ, quyền.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/hr_form_links_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  a uuid := '00000000-0000-4000-8000-0000000107a0';
  r1 bigint; r2 bigint; h text := repeat('a', 64); h2 text := repeat('b', 64); h3 text := repeat('c', 64); j jsonb; ok boolean;
begin
  insert into auth.users (id) values (a);
  insert into public.profiles (id, username, full_name, role, active) values (a, 'hl_admin', 'Admin', 'admin', true);
  insert into public.recruitment_records (candidate_code, full_name, r1_status, r2_status) values ('HL1', 'Nguyen A', 'Passed', 'Passed') returning id into r1;
  insert into public.recruitment_records (candidate_code, full_name, r1_status, r2_status) values ('HL2', 'Tran B', 'Passed', 'Passed') returning id into r2;
  insert into public.hr_info (record_id, data, status) values (r1, '{"old_id_number":"123456789","email":"cu@gmail.com"}', 'draft');

  assert public.hr_link_open(h) = '{"state":"bad"}'::jsonb, 'mã lạ';
  assert public.hr_link_submit(h, '{}', '') = 'bad', 'gửi mã lạ';
  perform public.hr_link_create(a, r1, h, 14);
  perform public.hr_link_create(a, r1, h2, 14);
  assert (select count(*) from public.hr_form_sends where record_id = r1) = 2, 'đếm lần gửi';
  j := public.hr_link_open(h);
  assert j ->> 'state' = 'ok' and j ->> 'full_name' = 'Nguyen A', 'mở được';
  assert j::text not like '%123456789%' and j::text not like '%gmail%', 'không lộ thông tin đã lưu';

  assert public.hr_link_submit(h, '{"email":"moi@gmail.com","old_id_number":"","id_number":"079123456789"}', '079123456789') = 'ok', 'gửi';
  assert (select status = 'submitted' and id_number = '079123456789' and updated_by is null and data ->> 'email' = 'moi@gmail.com'
            and data ->> 'old_id_number' = '123456789' from public.hr_info where record_id = r1), 'ghi đúng, giữ ô TA đã nhập khi ứng viên bỏ trống';
  assert not exists (select 1 from public.hr_info where record_id = r2), 'không ghi sang hồ sơ khác';
  assert exists (select 1 from public.audit_logs where record_id = r1 and actor_username = 'ung-vien' and changes::text not like '%079123%'), 'nhật ký không chứa giá trị';
  assert public.hr_link_submit(h, '{"email":"x@gmail.com"}', '') = 'used', 'chỉ gửi một lần';
  assert public.hr_link_submit(h2, '{"email":"x@gmail.com"}', '') = 'used', 'link khác của cùng hồ sơ cũng hết dùng';
  assert (select data ->> 'email' from public.hr_info where record_id = r1) = 'moi@gmail.com', 'không bị ghi đè';

  perform public.hr_link_create(a, r1, h3, 14);
  assert public.hr_link_open(h3) ->> 'state' = 'ok', 'TA cấp link mới để sửa';
  update public.hr_info set status = 'verified' where record_id = r1;
  assert public.hr_link_submit(h3, '{"email":"x@gmail.com"}', '') = 'used', 'đã xác nhận thì không ghi';
  ok := false;
  begin perform public.hr_link_create(a, r1, repeat('d', 64), 14); exception when sqlstate 'PT409' then ok := true; end;
  assert ok, 'đã xác nhận thì không tạo link';

  perform public.hr_link_create(a, r2, repeat('e', 64), 14);
  update public.hr_form_links set expires_at = now() - interval '1 minute' where record_id = r2;
  assert public.hr_link_submit(repeat('e', 64), '{}', '') = 'expired', 'hết hạn';
  update public.recruitment_records set is_archived = true where id = r2;
  assert public.hr_link_open(repeat('e', 64)) ->> 'state' = 'bad', 'hồ sơ lưu trữ';

  assert not has_table_privilege('anon', 'public.hr_form_links', 'select') and not has_table_privilege('authenticated', 'public.hr_form_links', 'select'), 'quyền bảng';
  assert not has_function_privilege('anon', 'public.hr_link_open(text)', 'execute') and not has_function_privilege('authenticated', 'public.hr_link_submit(text, jsonb, text)', 'execute'), 'quyền hàm';
  raise notice 'HR_FORM_LINKS_TEST_PASSED';
end $$;
rollback;
