-- Test record_delete (0110). Chạy trong 1 transaction rồi rollback.
begin;
do $$
declare
  a uuid := '00000000-0000-0000-0000-0000000110a0'; t1 uuid := '00000000-0000-0000-0000-0000000110b1';
  own bigint; other bigint; joined bigint; hired bigint; bonus bigint; msg text;
begin
  insert into auth.users (id) values (a), (t1);
  insert into public.pics (code, name) values ('TEST-D1', 'TEST-D1'), ('TEST-D2', 'TEST-D2');
  insert into public.profiles (id, username, role, pic_code, active) values (a, 'del_admin', 'admin', null, true), (t1, 'del_t1', 'pic', 'TEST-D1', true);
  insert into public.recruitment_records (candidate_code, full_name, phone, pic, r2_status) values ('DEL01', 'Xóa Một', '0900011001', 'TEST-D1', 'Passed') returning id into own;
  insert into public.recruitment_records (candidate_code, full_name, phone, pic) values ('DEL02', 'Xóa Hai', '0900011002', 'TEST-D2') returning id into other;
  insert into public.recruitment_records (candidate_code, full_name, phone, pic, ob_date, ob_status) values ('DEL03', 'Xóa Ba', '0900011003', 'TEST-D1', '2026-11-01', 'Joined') returning id into joined;
  insert into public.recruitment_records (candidate_code, full_name, phone, pic) values ('DEL04', 'Xóa Bốn', '0900011004', 'TEST-D1') returning id into hired;
  insert into public.recruitment_records (candidate_code, full_name, phone, pic) values ('DEL05', 'Xóa Năm', '0900011005', 'TEST-D1') returning id into bonus;
  insert into public.hiring_checklists (record_id, confirmed) values (hired, true);
  insert into public.bonus_referrals (record_id) values (bonus);
  insert into public.record_files (record_id, kind, drive_file_id, file_name) values (own, 'cv', 'drv-del-1', 'cv.pdf');

  perform set_config('request.jwt.claim.sub', t1::text, true);
  execute 'set local role authenticated';
  begin perform public.record_delete(other, 'DEL02'); raise exception 'EXPECTED_DENY'; exception when others then msg := sqlerrm; end;
  assert msg = 'NOT_FOUND', 'TA không xóa được hồ sơ PIC khác: ' || msg;
  begin perform public.record_delete(own, 'SAI'); raise exception 'EXPECTED_DENY'; exception when others then msg := sqlerrm; end;
  assert msg = 'CHANGED', 'mã phải khớp: ' || msg;
  begin perform public.record_delete(joined, 'DEL03'); raise exception 'EXPECTED_DENY'; exception when others then msg := sqlerrm; end;
  assert msg = 'FORBIDDEN', 'TA không xóa được hồ sơ Joined: ' || msg;
  begin perform public.record_delete(hired, 'DEL04'); raise exception 'EXPECTED_DENY'; exception when others then msg := sqlerrm; end;
  assert msg = 'IN_USE', 'đã xác nhận tuyển: ' || msg;
  begin perform public.record_delete(bonus, 'DEL05'); raise exception 'EXPECTED_DENY'; exception when others then msg := sqlerrm; end;
  assert msg = 'IN_USE', 'đã có bonus: ' || msg;
  perform public.record_delete(own, 'DEL01');

  execute 'reset role';
  assert not exists (select 1 from public.recruitment_records where id = own), 'hồ sơ đã mất';
  assert not exists (select 1 from public.record_files where record_id = own), 'dòng con xóa theo';
  assert (select count(*) from public.recruitment_records where id in (other, joined, hired, bonus)) = 4, 'hồ sơ khác còn nguyên';
  assert exists (select 1 from public.audit_logs where action = 'DELETE' and candidate_code = 'DEL01' and actor_id = t1
                 and changes -> 'drive_files' ->> 'old' = 'drv-del-1'), 'có nhật ký xóa';

  perform set_config('request.jwt.claim.sub', a::text, true);
  execute 'set local role authenticated';
  perform public.record_delete(joined, 'DEL03');
  begin perform public.record_delete(hired, 'DEL04'); raise exception 'EXPECTED_DENY'; exception when others then msg := sqlerrm; end;
  assert msg = 'IN_USE', 'Admin cũng không xóa hồ sơ đã xác nhận tuyển: ' || msg;
  execute 'reset role';
  assert not exists (select 1 from public.recruitment_records where id = joined), 'Admin xóa được Joined';
  raise notice 'RECORD_DELETE_TEST_PASSED';
end $$;
rollback;
