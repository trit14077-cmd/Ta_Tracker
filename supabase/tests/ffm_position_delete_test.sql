-- 0116: ffm_position_delete – chỉ admin, khớp tên, chặn khi còn ca thuyên chuyển, ghi nguyên dòng vào nhật ký.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/ffm_position_delete_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  a  uuid := '00000000-0000-4000-8000-0000000116a0';
  t1 uuid := '00000000-0000-4000-8000-0000000116b1';
  p1 bigint; p2 bigint; p3 bigint; x bigint; ok boolean;
begin
  insert into auth.users (id) values (a), (t1);
  insert into public.pics (code, name) values ('PD-P1', 'PD-P1') on conflict do nothing;
  insert into public.profiles (id, username, full_name, role, pic_code, active) values
    (a, 'pd_admin', 'Admin Test', 'admin', null, true), (t1, 'pd_t1', 'TA Một', 'pic', 'PD-P1', true);
  insert into public.ffm_positions (year, dept, region, site, "position", weeks) values (2026, 'D', 'R', 'A', 'Picker', '{"1":{"actual_end":5}}') returning id into p1;
  insert into public.ffm_positions (year, dept, region, site, "position", line) values (2026, 'D', 'R', 'A', 'Picker', 1) returning id into p2;
  insert into public.ffm_positions (year, dept, region, site, "position") values (2026, 'D', 'R', 'B', 'Picker') returning id into p3;
  execute 'set local role authenticated';

  perform set_config('request.jwt.claim.sub', t1::text, true);
  ok := false;
  begin perform public.ffm_position_delete(p1, 'A', 'Picker'); exception when others then ok := true; end;
  assert ok, 'TA không xóa được';

  perform set_config('request.jwt.claim.sub', a::text, true);
  ok := false;
  begin perform public.ffm_position_delete(p1, 'Z', 'Picker'); exception when sqlstate 'PT409' then ok := true; end;
  assert ok, 'tên không khớp thì chặn';

  x := public.ffm_transfer_add(jsonb_build_object('from', p1, 'to', p3, 'qty', 1, 'date', '2026-03-02'));
  perform public.ffm_position_delete(p1, 'A', 'Picker');
  assert not exists (select 1 from public.ffm_positions where id = p1), 'còn dòng khác cùng khóa thì xóa được';
  ok := false;
  begin perform public.ffm_position_delete(p2, 'A', 'Picker'); exception when sqlstate 'PT409' then ok := true; end;
  assert ok, 'dòng cuối còn ca chuyển đi thì chặn';
  ok := false;
  begin perform public.ffm_position_delete(p3, 'B', 'Picker'); exception when sqlstate 'PT409' then ok := true; end;
  assert ok, 'còn ca chuyển đến thì chặn';
  perform public.ffm_transfer_delete(x);
  perform public.ffm_position_delete(p2, 'A', 'Picker');
  ok := false;
  begin perform public.ffm_position_delete(p2, 'A', 'Picker'); exception when sqlstate 'PT404' then ok := true; end;
  assert ok, 'đã xóa rồi thì báo không tìm thấy';
  execute 'reset role';
  assert (select changes->'row'->'weeks'->'1'->>'actual_end' = '5' from public.audit_logs where changes->>'position_delete' = p1::text), 'nhật ký giữ nguyên dòng';
  raise notice 'FFM_POSITION_DELETE_TEST_PASSED';
end $$;
rollback;
