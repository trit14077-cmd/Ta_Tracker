-- 0102: TA tự đăng ký ngày onsite; chỉ PIC của mình, đúng tháng, khóa khi kỳ đã chốt. 1 giao dịch, ROLLBACK ở cuối.
begin;
do $$
declare
  a  uuid := '00000000-0000-4000-8000-0000000102a0';
  t1 uuid := '00000000-0000-4000-8000-0000000102b1';
  t0 uuid := '00000000-0000-4000-8000-0000000102b2';
  n int;
begin
  insert into auth.users (id) values (a), (t1), (t0);
  insert into public.pics (code, name) values ('OR-P1', 'OR-P1'), ('OR-P2', 'OR-P2') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (a, 'or_admin', 'admin', null, true), (t1, 'or_t1', 'pic', 'OR-P1', true), (t0, 'or_off', 'pic', 'OR-P2', false);
  delete from public.bonus_periods;
  insert into public.bonus_onsite_days (pic_code, day) values ('OR-P1', '2026-10-30'), ('OR-P2', '2026-11-05');

  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', t1::text, true);
  assert public.bonus_onsite_register('2026-11', array['2026-11-02', '2026-11-03', '2026-11-02']::date[]) = 2, 'trùng ngày chỉ tính 1';
  assert public.bonus_onsite_register('2026-11', array['2026-11-03']::date[]) = 1, 'thay cả tháng';
  begin
    perform public.bonus_onsite_register('2026-11', array['2026-12-01']::date[]); assert false, 'ngày ngoài tháng';
  exception when others then assert sqlerrm = 'INVALID_INPUT', sqlerrm; end;
  begin
    perform public.bonus_onsite_register('2026-13', '{}'); assert false, 'tháng sai';
  exception when others then assert sqlerrm = 'BONUS_BAD_PERIOD', sqlerrm; end;
  perform set_config('request.jwt.claim.sub', t0::text, true);
  begin
    perform public.bonus_onsite_register('2026-11', '{}'); assert false, 'tài khoản khóa';
  exception when others then assert sqlerrm = 'FORBIDDEN', sqlerrm; end;
  perform set_config('request.jwt.claim.sub', a::text, true);
  begin
    perform public.bonus_onsite_register('2026-11', '{}'); assert false, 'không có PIC';
  exception when others then assert sqlerrm = 'FORBIDDEN', sqlerrm; end;

  execute 'reset role';
  select count(*) into n from public.bonus_onsite_days where pic_code = 'OR-P1'; assert n = 2, 'tháng khác giữ nguyên';
  select count(*) into n from public.bonus_onsite_days where pic_code = 'OR-P2'; assert n = 1, 'TA khác giữ nguyên';
  insert into public.bonus_periods (kind, period_key, status, locked_at, asof_date) values ('onsite', '2026-11', 'da_chot', now(), '2026-11-30');
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', t1::text, true);
  begin
    perform public.bonus_onsite_register('2026-11', '{}'); assert false, 'kỳ đã chốt';
  exception when others then assert sqlerrm = 'BONUS_PART_LOCKED', sqlerrm; end;
  execute 'reset role';
  raise notice 'ONSITE_REGISTER_TEST_PASSED';
end $$;
rollback;
