-- Gán CTV cho hồ sơ từ form (0059): TA chỉ hồ sơ + CTV của mình, giữ cờ / ghi chú, khóa khi đã chốt.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/ctv_link_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  c int := 0;
  a  uuid := '00000000-0000-4000-8000-0000000059a0';
  t1 uuid := '00000000-0000-4000-8000-0000000059b1';
  t2 uuid := '00000000-0000-4000-8000-0000000059b2';
  r1 bigint;
  r2 bigint;
  f1 public.bonus_freelancers;
  f2 public.bonus_freelancers;
  l public.bonus_freelancer_records;
  n int;
begin
  insert into auth.users (id) values (a), (t1), (t2);
  insert into public.pics (code, name) values ('LK-P1', 'LK-P1'), ('LK-P2', 'LK-P2') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (a, 'lk_admin', 'admin', null, true), (t1, 'lk_t1', 'pic', 'LK-P1', true), (t2, 'lk_t2', 'pic', 'LK-P2', true);
  insert into public.recruitment_records (candidate_code, pic, full_name, sub_source, ob_date, ob_status)
    values ('LKR01', 'LK-P1', 'Ứng viên 1', 'Freelancer', '2026-10-01', 'Joined') returning id into r1;
  insert into public.recruitment_records (candidate_code, pic, full_name, sub_source)
    values ('LKR02', 'LK-P2', 'Ứng viên 2', 'Freelancer') returning id into r2;
  delete from public.bonus_periods;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', t1::text, true);
  f1 := public.ctv_save('{"name":"CTV của TA1"}');
  perform set_config('request.jwt.claim.sub', t2::text, true);
  f2 := public.ctv_save('{"name":"CTV của TA2"}');

  -- TA 1: gán hồ sơ mình + CTV mình
  perform set_config('request.jwt.claim.sub', t1::text, true);
  l := public.ctv_link_record(r1, f1.id);
  assert l.freelancer_id = f1.id and l.flag = '', 'TA gán CTV của mình'; c := c + 1;
  begin
    perform public.ctv_link_record(r1, f2.id);
    assert false, 'CTV người khác';
  exception when others then assert sqlerrm = 'FORBIDDEN', 'CTV người khác: ' || sqlerrm; c := c + 1;
  end;
  begin
    perform public.ctv_link_record(r2, f1.id);
    assert false, 'hồ sơ người khác';
  exception when others then assert sqlerrm = 'FORBIDDEN', 'hồ sơ người khác: ' || sqlerrm; c := c + 1;
  end;

  -- admin: đặt cờ, rồi TA đổi CTV không làm mất cờ
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform public.bonus_freelancer_record_save(r1, '{"flag":"Passed","note":"ok"}');
  perform set_config('request.jwt.claim.sub', t1::text, true);
  l := public.ctv_link_record(r1, null);
  assert l.freelancer_id is null and l.flag = 'Passed' and l.note = 'ok', 'bỏ gán giữ cờ + ghi chú'; c := c + 1;
  l := public.ctv_link_record(r1, f1.id);
  assert l.freelancer_id = f1.id and l.flag = 'Passed', 'gán lại giữ cờ'; c := c + 1;

  -- TA 2 không gỡ được CTV của TA 1 (hồ sơ của TA 1 cũng không thuộc TA 2)
  perform set_config('request.jwt.claim.sub', t2::text, true);
  begin
    perform public.ctv_link_record(r1, null);
    assert false, 'TA 2 gỡ';
  exception when others then assert sqlerrm = 'FORBIDDEN', 'TA 2 gỡ: ' || sqlerrm; c := c + 1;
  end;

  -- admin gán mọi thứ
  perform set_config('request.jwt.claim.sub', a::text, true);
  l := public.ctv_link_record(r2, f1.id);
  assert l.freelancer_id = f1.id, 'admin gán chéo'; c := c + 1;

  -- đã chốt kỳ Freelancer: không đổi CTV
  execute 'reset role';
  insert into public.bonus_periods (kind, period_key, status, asof_date, locked_at) values ('freelancer', '2026-11', 'da_chot', '2026-11-27', now());
  insert into public.bonus_lines (period_id, kind, record_id, part, payee_type, payee_key, payee_name, emp_id, amount, pit, net)
    select id, 'freelancer', r1, 'freelancer', 'freelancer', 'FL-' || f1.id, 'x', '', 700000, 70000, 630000 from public.bonus_periods where kind = 'freelancer';
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', a::text, true);
  begin
    perform public.ctv_link_record(r1, f2.id);
    assert false, 'đã chốt';
  exception when others then assert sqlerrm = 'BONUS_PART_LOCKED', 'đã chốt: ' || sqlerrm; c := c + 1;
  end;
  l := public.ctv_link_record(r1, f1.id);
  assert l.freelancer_id = f1.id, 'đặt lại cùng CTV khi đã chốt là no-op'; c := c + 1;

  execute 'reset role';
  select count(*) into n from public.audit_logs where action = 'CTV_LINK_RECORD';
  assert n >= 4, 'nhật ký: ' || n; c := c + 1;
  raise notice 'CTV_LINK_TEST_PASSED: % check đạt', c;
end $$;
rollback;
