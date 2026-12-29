-- 0124: ffm_position_add – chỉ admin, bắt buộc Unit/Region/Site/Position, chặn trùng, có sẵn các tuần của năm.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/ffm_position_add_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  a  uuid := '00000000-0000-4000-8000-0000000124a0';
  t1 uuid := '00000000-0000-4000-8000-0000000124b1';
  v jsonb := '{"dept":"D","sub_dept":"D-1","region":"Miền Nam","location":"HCM","site":"HO-TEST","position":"Picker","rank":"5A","pic":"P","ap":3}';
  r public.ffm_positions; k text; ok boolean;
begin
  insert into auth.users (id) values (a), (t1);
  insert into public.pics (code, name) values ('PA-P1', 'PA-P1') on conflict do nothing;
  insert into public.profiles (id, username, full_name, role, pic_code, active) values
    (a, 'pa_admin', 'Admin Test', 'admin', null, true), (t1, 'pa_t1', 'TA Một', 'pic', 'PA-P1', true);
  insert into public.ffm_positions (year, dept, region, site, "position", weeks) values (2099, 'X', 'Miền Bắc', 'A', 'Q', '{"0":{},"1":{"actual_end":5}}');
  execute 'set local role authenticated';

  perform set_config('request.jwt.claim.sub', t1::text, true);
  ok := false;
  begin perform public.ffm_position_add(2099, v); exception when others then ok := true; end;
  assert ok, 'TA không thêm được';

  perform set_config('request.jwt.claim.sub', a::text, true);
  r := public.ffm_position_add(2099, v);
  assert r.line = 0 and r.ap = 3 and r.sub_dept = 'D-1' and r.location = 'HCM', 'lưu đủ cột';
  assert r.weeks->'1'->>'actual_end' = '0' and r.weeks->'1'->>'ffm_ap' = '0' and not (r.weeks->'0' ? 'ffm_ap'), 'có sẵn các tuần';
  ok := false;
  begin perform public.ffm_position_add(2099, v || '{"position":"PICKER"}'); exception when sqlstate 'PT409' then ok := true; end;
  assert ok, 'trùng thì chặn';
  r := public.ffm_position_add(2099, v || '{"rank":"5B"}');
  assert r.line = 1, 'khác rank thì thành dòng riêng';
  foreach k in array array['dept', 'region', 'site', 'position'] loop
    ok := false;
    begin perform public.ffm_position_add(2099, v || jsonb_build_object(k, ' ')); exception when sqlstate 'PT422' then ok := true; end;
    assert ok, k || ' trống thì chặn';
  end loop;
  execute 'reset role';
  assert exists (select 1 from public.audit_logs where changes->>'position_add' = r.id::text), 'có nhật ký';
  raise notice 'FFM_POSITION_ADD_TEST_PASSED';
end $$;
rollback;
