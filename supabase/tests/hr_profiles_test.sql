-- 0072: hr_profile_list – chỉ người Joined, chỉ hồ sơ người gọi xem được, liệt kê trường bắt buộc còn thiếu, không lộ dữ liệu cá nhân.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/hr_profiles_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  c int := 0;
  a  uuid := '00000000-0000-4000-8000-0000000072a0';
  t1 uuid := '00000000-0000-4000-8000-0000000072b1';
  t2 uuid := '00000000-0000-4000-8000-0000000072b2';
  j1 bigint; j2 bigint; j3 bigint;
  n int;
  ok boolean;
  req text[] := array['full_name', 'email', 'id_number'];
begin
  insert into auth.users (id) values (a), (t1), (t2);
  insert into public.pics (code, name) values ('HP-P1', 'HP-P1'), ('HP-P2', 'HP-P2') on conflict do nothing;
  insert into public.profiles (id, username, full_name, role, pic_code, active) values
    (a, 'hp_admin', 'Admin', 'admin', null, true),
    (t1, 'hp_t1', 'TA 1', 'pic', 'HP-P1', true),
    (t2, 'hp_t2', 'TA 2', 'pic', 'HP-P2', true);

  -- j1: Joined, TA1, đã có đủ 2/3 trường; j2: Joined, TA2, chưa có thông tin; j3: chưa Joined (không được liệt kê)
  insert into public.recruitment_records (candidate_code, full_name, pic, ob_status, ob_date, position, site)
    values ('HPQ1', 'Nguyen A', 'HP-P1', 'Joined', '2026-11-20', 'Legal', 'HO') returning id into j1;
  insert into public.recruitment_records (candidate_code, full_name, pic, ob_status, ob_date)
    values ('HPQ2', 'Tran B', 'HP-P2', 'Joined', '2026-11-25') returning id into j2;
  insert into public.recruitment_records (candidate_code, full_name, pic, ob_status)
    values ('HPQ3', 'Le C', 'HP-P1', 'Waiting OB') returning id into j3;

  insert into public.hr_info (record_id, data, status)
    values (j1, '{"full_name":"Nguyen A","email":"a@gmail.com","id_number":"   ","bank_account":"123456789"}'::jsonb, 'submitted');
  insert into public.hr_form_sends (record_id) values (j1), (j1);

  execute 'set local role authenticated';

  -- TA1 thấy đúng hồ sơ Joined của mình
  perform set_config('request.jwt.claim.sub', t1::text, true);
  select count(*) into n from public.hr_profile_list(req) where record_id in (j1, j2, j3);
  assert n = 1, 'TA1 chỉ thấy hồ sơ Joined của mình'; c := c + 1;
  assert (select missing_keys = array['id_number'] from public.hr_profile_list(req) where record_id = j1), 'liệt kê trường còn thiếu (chuỗi rỗng coi như thiếu)'; c := c + 1;
  assert (select info_status = 'submitted' and form_sent_count = 2 from public.hr_profile_list(req) where record_id = j1), 'trạng thái thông tin và số lần gửi form'; c := c + 1;

  -- TA2 không thấy hồ sơ của TA1
  perform set_config('request.jwt.claim.sub', t2::text, true);
  assert (select count(*) from public.hr_profile_list(req) where record_id = j1) = 0, 'TA2 không thấy hồ sơ TA1'; c := c + 1;
  assert (select info_status = 'none' and array_length(missing_keys, 1) = 3 from public.hr_profile_list(req) where record_id = j2), 'chưa có thông tin: thiếu đủ 3 trường'; c := c + 1;

  -- admin thấy cả hai người Joined
  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.hr_profile_list(req) where record_id in (j1, j2, j3);
  assert n = 2, 'admin thấy mọi người Joined, không thấy người chưa Joined'; c := c + 1;

  -- người chưa có quyền (không đăng nhập) không thấy dòng nào
  perform set_config('request.jwt.claim.sub', '', true);
  assert (select count(*) from public.hr_profile_list(req)) = 0, 'chưa đăng nhập không thấy dòng nào'; c := c + 1;

  execute 'reset role';
  raise notice 'HR_PROFILES_TEST_PASSED (% kiểm tra)', c;
end $$;
rollback;
