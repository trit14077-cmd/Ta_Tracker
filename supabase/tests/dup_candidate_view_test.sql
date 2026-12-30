-- 0118: TA mở hồ sơ trùng của TA khác (chỉ xem). Chạy trong 1 giao dịch, rollback ở cuối.
begin;
do $$
declare
  c int := 0;
  a  uuid := '00000000-0000-4000-8000-0000000118a0';
  t1 uuid := '00000000-0000-4000-8000-0000000118b1';
  t2 uuid := '00000000-0000-4000-8000-0000000118b2';
  t3 uuid := '00000000-0000-4000-8000-0000000118b3';
  r1 bigint; r2 bigint; r3 bigint; r4 bigint; f bigint;
  j jsonb;
begin
  insert into auth.users (id) values (a), (t1), (t2), (t3);
  insert into public.pics (code, name) values ('DUP-P1', 'DUP-P1'), ('DUP-P2', 'DUP-P2'), ('DUP-P3', 'DUP-P3');
  insert into public.profiles (id, username, role, pic_code, active) values
    (a, 'dup_admin', 'admin', null, true), (t1, 'dup_t1', 'pic', 'DUP-P1', true),
    (t2, 'dup_t2', 'pic', 'DUP-P2', false), (t3, 'dup_t3', 'pic', 'DUP-P3', true);
  insert into public.recruitment_records (candidate_code, full_name, phone, pic) values ('DUP01', 'Test Một', '0900118001', 'DUP-P1') returning id into r1;
  insert into public.recruitment_records (candidate_code, full_name, phone, email, pic, r1_status, r1_date)
    values ('DUP02', 'Test Hai', '0900118001', 'dup118@test.local', 'DUP-P2', 'Passed', '2026-11-10') returning id into r2;
  insert into public.recruitment_records (candidate_code, full_name, phone, pic) values ('DUP03', 'Test Ba', '0900118003', 'DUP-P2') returning id into r3;
  insert into public.recruitment_records (candidate_code, full_name, phone, pic, is_archived) values ('DUP04', 'Test Bốn', '0900118001', 'DUP-P2', true) returning id into r4;
  insert into public.comments (record_id, author_id, author_username, author_role, body) values (r2, t2, 'dup_t2', 'pic', 'ghi chú thử');
  insert into public.record_files (record_id, kind, drive_file_id, file_name) values (r2, 'cv', 'x1', 'cv.pdf'), (r2, 'payslip', 'x2', 'pay.pdf');
  select id into f from public.record_files where record_id = r2 and kind = 'payslip';

  perform set_config('request.jwt.claim.sub', t1::text, true);
  execute 'set local role authenticated';

  j := public.check_phone('0900118001', r1) -> 'duplicates';
  assert jsonb_array_length(j) = 1 and j -> 0 ->> 'candidate_code' = 'DUP02' and j -> 0 ->> 'pic' = 'DUP-P2', 'thấy mã và PIC hồ sơ trùng: ' || j; c := c + 1;
  assert (j -> 0 ->> 'mine')::boolean is false and (j -> 0 ->> 'ta_off')::boolean, 'không phải của mình, TA đã nghỉ'; c := c + 1;
  assert jsonb_array_length(public.check_email('DUP118@test.local') -> 'duplicates') = 1, 'trùng email không phân biệt hoa thường'; c := c + 1;
  assert public.dup_of_record(r1) -> 'duplicates' -> 0 ->> 'id' = r2::text, 'dup_of_record từ hồ sơ của mình'; c := c + 1;
  assert public.dup_of_record(r2) -> 'duplicates' = '[]'::jsonb, 'dup_of_record từ hồ sơ TA khác: rỗng'; c := c + 1;

  -- chưa mở thì chưa có quyền tải
  execute 'reset role';
  begin perform public.file_open(t1, r2, 'cv'); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'NOT_FOUND', 'chưa mở mà tải được: ' || sqlerrm; end; c := c + 1;
  execute 'set local role authenticated';

  -- không nêu khóa / sai khóa / không trùng / đã lưu trữ => 404
  begin perform public.dup_open(r2); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'NOT_FOUND', 'mở không khóa: ' || sqlerrm; end; c := c + 1;
  begin perform public.dup_open(r3, '0900118001', null, r1); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'NOT_FOUND', 'mở hồ sơ không trùng: ' || sqlerrm; end; c := c + 1;
  begin perform public.dup_open(r2, null, null, r3); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'NOT_FOUND', 'via hồ sơ TA khác: ' || sqlerrm; end; c := c + 1;
  begin perform public.dup_open(r4, '0900118001'); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'NOT_FOUND', 'mở hồ sơ lưu trữ: ' || sqlerrm; end; c := c + 1;

  j := public.dup_open(r2, '0900118001');
  assert j -> 'record' ->> 'r1_status' = 'Passed' and j -> 'record' ->> 'full_name' = 'Test Hai', 'đủ thông tin hồ sơ'; c := c + 1;
  assert j -> 'comments' -> 0 ->> 'body' = 'ghi chú thử' and jsonb_typeof(j -> 'history') = 'array', 'có ghi chú và lịch sử'; c := c + 1;
  assert public.dup_open(r2, null, null, r1) -> 'record' ->> 'id' = r2::text, 'mở qua hồ sơ của mình'; c := c + 1;
  -- vẫn không đọc / sửa trực tiếp được
  assert not exists (select 1 from public.recruitment_records where id = r2), 'RLS không mở rộng'; c := c + 1;
  assert public.get_candidate(r2) is null, 'get_candidate vẫn chặn'; c := c + 1;
  assert not has_table_privilege('authenticated', 'public.dup_view_grants', 'select'), 'không đọc được bảng quyền tạm'; c := c + 1;
  assert not has_function_privilege('anon', 'public.dup_open(bigint,text,text,bigint)', 'execute'), 'anon không gọi được'; c := c + 1;

  execute 'reset role';
  assert (select count(*) from public.record_views where record_id = r2 and user_id = t1) = 1, 'ghi đúng 1 lượt xem'; c := c + 1;
  assert public.file_open(t1, r2, 'cv') ->> 'drive_file_id' = 'x1', 'tải được CV sau khi mở'; c := c + 1;
  begin perform public.file_open(t1, r2, 'payslip'); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'NOT_FOUND', 'payslip: ' || sqlerrm; end; c := c + 1;
  begin perform public.file_open(t1, r2, 'cv', f); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'NOT_FOUND', 'payslip qua file_id: ' || sqlerrm; end; c := c + 1;
  begin perform public.file_open(t3, r2, 'cv'); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'NOT_FOUND', 'TA khác chưa mở: ' || sqlerrm; end; c := c + 1;
  update public.dup_view_grants set expires_at = now() - interval '1 minute' where user_id = t1;
  begin perform public.file_open(t1, r2, 'cv'); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'NOT_FOUND', 'hết hạn: ' || sqlerrm; end; c := c + 1;

  -- tài khoản bị khóa không tra được
  perform set_config('request.jwt.claim.sub', t2::text, true);
  execute 'set local role authenticated';
  assert public.check_phone('0900118001') -> 'duplicates' = '[]'::jsonb, 'tài khoản khóa không tra được'; c := c + 1;
  begin perform public.dup_open(r2, '0900118001'); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'FORBIDDEN', 'tài khoản khóa: ' || sqlerrm; end; c := c + 1;
  execute 'reset role';
  raise notice 'DUP_CANDIDATE_VIEW_TEST_PASSED: % checks đạt', c;
end $$;
rollback;
