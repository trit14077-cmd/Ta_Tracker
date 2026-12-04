-- 0073: user_preferences.report – mỗi người tự chọn chỉ số báo cáo (danh sách mục bị ẩn), chỉ thấy / sửa của mình.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/report_prefs_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  c int := 0;
  t1 uuid := '00000000-0000-4000-8000-0000000073b1';
  t2 uuid := '00000000-0000-4000-8000-0000000073b2';
  ok boolean;
begin
  insert into auth.users (id) values (t1), (t2);
  insert into public.pics (code, name) values ('RP-P1', 'RP-P1'), ('RP-P2', 'RP-P2') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (t1, 'rp_t1', 'pic', 'RP-P1', true), (t2, 'rp_t2', 'pic', 'RP-P2', true);

  execute 'set local role authenticated';

  -- ---------- TA1: mặc định hiện tất cả, lưu mục ẩn ----------
  perform set_config('request.jwt.claim.sub', t1::text, true);
  insert into public.user_preferences (report) values ('{"hidden":["att","loss"]}');
  assert (select report -> 'hidden' from public.user_preferences) = '["att","loss"]'::jsonb, 'lưu mục ẩn'; c := c + 1;
  assert (select columns from public.user_preferences) = '{"visible":null,"order":[]}'::jsonb, 'cột hiển thị giữ mặc định'; c := c + 1;

  -- ghi cột report không đụng bộ lọc riêng
  update public.user_preferences set filters = '{"items":[{"id":"x"}],"default":null}';
  update public.user_preferences set report = '{"hidden":[]}';
  assert (select filters -> 'items' -> 0 ->> 'id' from public.user_preferences) = 'x', 'bộ lọc riêng còn nguyên'; c := c + 1;

  -- sai kiểu bị chặn
  begin
    update public.user_preferences set report = '{"hidden":"att"}';
    ok := false;
  exception when check_violation then ok := true;
  end;
  assert ok, 'hidden phải là mảng'; c := c + 1;
  begin
    update public.user_preferences set report = '[]';
    ok := false;
  exception when check_violation then ok := true;
  end;
  assert ok, 'report phải là object'; c := c + 1;

  -- ---------- TA2: không thấy / không sửa được của TA1 ----------
  perform set_config('request.jwt.claim.sub', t2::text, true);
  assert not exists (select 1 from public.user_preferences), 'TA2 không thấy lựa chọn của TA1'; c := c + 1;
  update public.user_preferences set report = '{"hidden":["perf"]}' where user_id = t1;
  perform set_config('request.jwt.claim.sub', t1::text, true);
  assert (select report -> 'hidden' from public.user_preferences) = '[]'::jsonb, 'TA2 không sửa được của TA1'; c := c + 1;

  raise notice 'REPORT_PREFS_TEST_PASSED (% assertions)', c;
end $$;
rollback;
