-- 0071: lịch sử mở hồ sơ – record_view_log (ai xem được thì ghi, chống ghi lặp 10 phút) và record_view_list (chỉ admin).
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/record_views_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  c int := 0;
  a  uuid := '00000000-0000-4000-8000-0000000071a0';
  t1 uuid := '00000000-0000-4000-8000-0000000071b1';
  r1 bigint; r2 bigint;
  n int;
  ok boolean;
  js jsonb;
begin
  insert into auth.users (id) values (a), (t1);
  insert into public.pics (code, name) values ('RV-P1', 'RV-P1'), ('RV-P2', 'RV-P2') on conflict do nothing;
  insert into public.profiles (id, username, full_name, role, pic_code, active) values
    (a, 'rv_admin', 'Admin Test', 'admin', null, true),
    (t1, 'rv_t1', 'TA Một', 'pic', 'RV-P1', true);
  insert into public.recruitment_records (candidate_code, pic) values ('RVQ1', 'RV-P1') returning id into r1;
  insert into public.recruitment_records (candidate_code, pic) values ('RVQ2', 'RV-P2') returning id into r2;

  execute 'set local role authenticated';

  -- TA mở hồ sơ của mình: được ghi
  perform set_config('request.jwt.claim.sub', t1::text, true);
  perform public.record_view_log(r1);
  -- mở lại trong 10 phút: không ghi thêm
  perform public.record_view_log(r1);
  -- hồ sơ của TA khác: im lặng bỏ qua
  perform public.record_view_log(r2);

  execute 'reset role';
  assert (select count(*) from public.record_views where record_id = r1) = 1, 'TA mở lại trong 10 phút không ghi thêm'; c := c + 1;
  assert (select count(*) from public.record_views where record_id = r2) = 0, 'không ghi lượt xem hồ sơ không xem được'; c := c + 1;

  -- TA không đọc được lịch sử
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', t1::text, true);
  ok := false;
  begin
    perform public.record_view_list(r1, 10);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'TA không được xem lịch sử mở hồ sơ'; c := c + 1;

  -- admin xem được, và hồ sơ không xem được vẫn ghi được khi admin mở
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform public.record_view_log(r2);
  js := public.record_view_list(r1, 10);
  assert (js->>'total')::int = 1, 'admin thấy tổng lượt xem'; c := c + 1;
  assert js->'last'->0->>'name' = 'TA Một', 'admin thấy tên người xem'; c := c + 1;
  assert (public.record_view_list(r2, 10)->>'total')::int = 1, 'admin mở được hồ sơ TA khác'; c := c + 1;

  -- người chưa đăng nhập: bị chặn
  perform set_config('request.jwt.claim.sub', '', true);
  ok := false;
  begin
    perform public.record_view_log(r1);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'chưa đăng nhập không được ghi'; c := c + 1;

  execute 'reset role';
  raise notice 'RECORD_VIEWS_TEST_PASSED (% kiểm tra)', c;
end $$;
rollback;
