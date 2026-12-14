-- 0078: ffm_transfer_add / ffm_transfer_delete – chỉ admin, kiểm dữ liệu, đổi tên vị trí thì ca chuyển đi theo.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/ffm_transfer_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  a  uuid := '00000000-0000-4000-8000-0000000078a0';
  t1 uuid := '00000000-0000-4000-8000-0000000078b1';
  p1 bigint; p2 bigint; x bigint;
  ok boolean;
begin
  insert into auth.users (id) values (a), (t1);
  insert into public.pics (code, name) values ('TR-P1', 'TR-P1') on conflict do nothing;
  insert into public.profiles (id, username, full_name, role, pic_code, active) values
    (a, 'tr_admin', 'Admin Test', 'admin', null, true),
    (t1, 'tr_t1', 'TA Một', 'pic', 'TR-P1', true);
  insert into public.ffm_positions (year, dept, region, site, "position") values (2026, 'D', 'R', 'A', 'Picker') returning id into p1;
  insert into public.ffm_positions (year, dept, region, site, "position") values (2026, 'D', 'R', 'B', 'Picker') returning id into p2;

  execute 'set local role authenticated';

  perform set_config('request.jwt.claim.sub', t1::text, true);
  ok := false;
  begin perform public.ffm_transfer_add(jsonb_build_object('from', p1, 'to', p2, 'qty', 1, 'date', '2026-03-02')); exception when others then ok := true; end;
  assert ok, 'TA không ghi được';

  perform set_config('request.jwt.claim.sub', a::text, true);
  x := public.ffm_transfer_add(jsonb_build_object('from', p1, 'to', p2, 'qty', 2, 'date', '2026-03-02', 'note', ' n '));
  assert (select week = 10 and qty = 2 and from_site = 'A' and to_site = 'B' and note = 'n' from public.ffm_transfers where id = x), 'ghi đúng tuần và hai đầu';

  ok := false;
  begin perform public.ffm_transfer_add(jsonb_build_object('from', p1, 'to', p1, 'qty', 1, 'date', '2026-03-02')); exception when sqlstate 'PT422' then ok := true; end;
  assert ok, 'hai đầu trùng bị chặn';
  ok := false;
  begin perform public.ffm_transfer_add(jsonb_build_object('from', p1, 'to', null, 'qty', 0, 'date', '2026-03-02')); exception when sqlstate 'PT422' then ok := true; end;
  assert ok, 'số người 0 bị chặn';
  ok := false;
  begin perform public.ffm_transfer_add(jsonb_build_object('from', p1, 'to', null, 'qty', 1, 'date', current_date + 30)); exception when sqlstate 'PT422' then ok := true; end;
  assert ok, 'ngày tương lai bị chặn';

  perform public.ffm_position_save(p2, jsonb_build_object('site', 'B2'));
  assert (select to_site = 'B2' from public.ffm_transfers where id = x), 'đổi tên site thì ca chuyển đi theo';

  perform public.ffm_transfer_delete(x);
  assert not exists (select 1 from public.ffm_transfers where id = x), 'xóa được';
  raise notice 'FFM_TRANSFER_TEST_PASSED';
end $$;
rollback;
