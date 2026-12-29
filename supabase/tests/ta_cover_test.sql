-- 0119: Admin bật / tắt quyền làm thay. Chạy trong 1 giao dịch, rollback ở cuối.
begin;
do $$
declare
  c int := 0;
  a  uuid := '00000000-0000-4000-8000-0000000119a0';
  t1 uuid := '00000000-0000-4000-8000-0000000119b1';
  t2 uuid := '00000000-0000-4000-8000-0000000119b2';
  r1 bigint;
begin
  insert into auth.users (id) values (a), (t1), (t2);
  insert into public.pics (code, name) values ('COV-P1', 'COV-P1'), ('COV-P2', 'COV-P2'), ('COV-P3', 'COV-P3');
  insert into public.profiles (id, username, role, pic_code, active) values
    (a, 'cov_admin', 'admin', null, true), (t1, 'cov_t1', 'pic', 'COV-P1', true), (t2, 'cov_t2', 'pic', 'COV-P2', true);
  insert into public.recruitment_records (candidate_code, full_name, phone, pic) values ('COV01', 'Test', '0900119001', 'COV-P1') returning id into r1;
  insert into public.pic_delegations (manager_pic, managed_pic) values ('COV-P2', 'COV-P3');
  execute 'set local role authenticated';

  perform set_config('request.jwt.claim.sub', t2::text, true);
  assert not exists (select 1 from public.recruitment_records where id = r1), 'chưa bật: không thấy'; c := c + 1;
  begin perform public.ta_cover_set('COV-P1', 'COV-P2', true); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm <> 'EXPECTED_DENY', 'TA tự bật được'; end; c := c + 1;

  perform set_config('request.jwt.claim.sub', a::text, true);
  begin perform public.ta_cover_set('COV-P1', 'COV-P1', true); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'VALIDATION_FAILED', 'cùng một TA: ' || sqlerrm; end; c := c + 1;
  begin perform public.ta_cover_set('COV-P1', 'COV-P3', true); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'VALIDATION_FAILED', 'không có tài khoản: ' || sqlerrm; end; c := c + 1;
  begin perform public.ta_cover_set('COV-P3', 'COV-P2', true); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'CONFLICT', 'đã có quyền nhóm: ' || sqlerrm; end; c := c + 1;
  perform public.ta_cover_set('COV-P1', 'COV-P2', true);

  perform set_config('request.jwt.claim.sub', t2::text, true);
  assert exists (select 1 from public.recruitment_records where id = r1), 'bật rồi: thấy hồ sơ'; c := c + 1;
  assert app.can_see_record('COV-P1'), 'can_see_record'; c := c + 1;
  assert not public.can_edit_target('COV-P1') and public.can_edit_target('COV-P3'), 'không sửa target của TA nghỉ, nhóm giữ nguyên'; c := c + 1;
  perform set_config('request.jwt.claim.sub', t1::text, true);
  assert exists (select 1 from public.recruitment_records where id = r1), 'TA nghỉ vẫn thấy hồ sơ của mình'; c := c + 1;

  perform set_config('request.jwt.claim.sub', a::text, true);
  perform public.ta_cover_set('COV-P1', 'COV-P2', false);
  perform public.ta_cover_set('COV-P3', 'COV-P2', false);
  perform set_config('request.jwt.claim.sub', t2::text, true);
  assert not exists (select 1 from public.recruitment_records where id = r1), 'tắt rồi: hết thấy'; c := c + 1;
  assert app.can_see_record('COV-P3'), 'tắt không đụng quyền nhóm'; c := c + 1;
  execute 'reset role';
  assert (select count(*) from public.audit_logs where action = 'TA_COVER' and actor_id = a) = 2, 'nhật ký bật và tắt'; c := c + 1;
  raise notice 'TA_COVER_TEST_PASSED: % checks đạt', c;
end $$;
rollback;
