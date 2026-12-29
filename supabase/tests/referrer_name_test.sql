-- Tên người giới thiệu từ form (0128): TA chỉ hồ sơ của mình, giữ dữ liệu thưởng của admin, khóa khi đã chốt, không chặn xóa hồ sơ.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/referrer_name_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  a  uuid := '00000000-0000-4000-8000-0000000127a0';
  t1 uuid := '00000000-0000-4000-8000-0000000127b1';
  t2 uuid := '00000000-0000-4000-8000-0000000127b2';
  r1 bigint; r2 bigint; r3 bigint; n int; msg text;
begin
  insert into auth.users (id) values (a), (t1), (t2);
  insert into public.pics (code, name) values ('RN-P1', 'RN-P1'), ('RN-P2', 'RN-P2');
  insert into public.profiles (id, username, role, pic_code, active) values
    (a, 'rn_admin', 'admin', null, true), (t1, 'rn_t1', 'pic', 'RN-P1', true), (t2, 'rn_t2', 'pic', 'RN-P2', true);
  insert into public.recruitment_records (candidate_code, pic, full_name, sub_source) values ('RNR01', 'RN-P1', 'Một', 'Referrals') returning id into r1;
  insert into public.recruitment_records (candidate_code, pic, full_name, sub_source) values ('RNR02', 'RN-P1', 'Hai', 'Referrals') returning id into r2;
  insert into public.recruitment_records (candidate_code, pic, full_name, sub_source) values ('RNR03', 'RN-P1', 'Ba', 'Referrals') returning id into r3;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', t1::text, true);
  assert public.referrer_name_get(r1) = '', 'chưa có tên';
  assert public.referrer_name_save(r1, '  Trần   Văn B ') = 'Trần Văn B', 'gọn khoảng trắng';
  assert public.referrer_name_get(r1) = 'Trần Văn B', 'TA đọc lại được';
  assert (select count(*) from public.bonus_referrals) = 0, 'TA vẫn không đọc thẳng bảng thưởng';
  begin perform public.referrer_name_save(r1, repeat('x', 201)); raise exception 'EXPECTED_DENY'; exception when others then msg := sqlerrm; end;
  assert msg = 'INVALID_INPUT', 'quá dài: ' || msg;

  -- TA khác: không đọc, không ghi
  perform set_config('request.jwt.claim.sub', t2::text, true);
  assert public.referrer_name_get(r1) is null, 'TA khác không đọc được';
  begin perform public.referrer_name_save(r1, 'Kẻ lạ'); raise exception 'EXPECTED_DENY'; exception when others then msg := sqlerrm; end;
  assert msg = 'FORBIDDEN', 'TA khác: ' || msg;

  -- Admin thấy tên ở Bonus, nhập thêm; TA đổi tên không mất phần admin nhập
  perform set_config('request.jwt.claim.sub', a::text, true);
  assert (select referrer_name from public.bonus_referrals where record_id = r1) = 'Trần Văn B', 'Bonus có sẵn tên';
  perform public.bonus_referral_save(r1, '{"referrer_emp_id":"E01","referrer_eligible":"Yes","note":"ghi chú"}');
  perform set_config('request.jwt.claim.sub', t1::text, true);
  perform public.referrer_name_save(r1, 'Trần Văn C');
  perform public.referrer_name_save(r1, '');
  execute 'reset role';
  assert exists (select 1 from public.bonus_referrals where record_id = r1 and referrer_name = '' and referrer_emp_id = 'E01'
                 and referrer_eligible = 'Yes' and note = 'ghi chú'), 'giữ dữ liệu thưởng';

  -- Xóa tên khi dòng không có gì khác: bỏ dòng
  execute 'set local role authenticated';
  perform public.referrer_name_save(r2, 'Lê D');
  perform public.referrer_name_save(r2, '');
  execute 'reset role';
  assert not exists (select 1 from public.bonus_referrals where record_id = r2), 'không để dòng rỗng';

  -- Đã chốt phần người giới thiệu
  insert into public.bonus_periods (kind, period_key, status, asof_date, locked_at) values ('referral', '2099-11', 'da_chot', '2099-11-27', now());
  insert into public.bonus_lines (period_id, kind, record_id, part, payee_type, payee_key, payee_name, emp_id, amount, pit, net)
    select id, 'referral', r1, 'referrer', 'referrer', 'E01', 'x', 'E01', 1000000, 0, 1000000 from public.bonus_periods where kind = 'referral' and period_key = '2099-11';
  execute 'set local role authenticated';
  begin perform public.referrer_name_save(r1, 'Đổi'); raise exception 'EXPECTED_DENY'; exception when others then msg := sqlerrm; end;
  assert msg = 'BONUS_PART_LOCKED', 'đã chốt: ' || msg;
  assert public.referrer_name_save(r1, '') = '', 'giữ nguyên tên khi đã chốt thì không lỗi';

  -- Xóa hồ sơ: chỉ có tên thì xóa được, có dữ liệu thưởng thì không
  perform public.referrer_name_save(r3, 'Phạm E');
  perform public.record_delete(r3, 'RNR03');
  begin perform public.record_delete(r1, 'RNR01'); raise exception 'EXPECTED_DENY'; exception when others then msg := sqlerrm; end;
  assert msg = 'IN_USE', 'có thưởng: ' || msg;

  execute 'reset role';
  assert not exists (select 1 from public.recruitment_records where id = r3), 'đã xóa';
  select count(*) into n from public.audit_logs where action = 'BONUS_REFERRAL_SAVE' and actor_id = t1;
  assert n = 6, 'nhật ký: ' || n;
  raise notice 'REFERRER_NAME_TEST_PASSED';
end $$;
rollback;
