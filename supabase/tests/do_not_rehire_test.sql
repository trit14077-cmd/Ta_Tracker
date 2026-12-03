-- Task 21 (0064): danh sách không tuyển lại – đề xuất / duyệt / từ chối / gỡ, khớp SĐT / email / CCCD, quyền, nhật ký.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/do_not_rehire_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  c int := 0;
  a  uuid := '00000000-0000-4000-8000-0000000064a0';
  t1 uuid := '00000000-0000-4000-8000-0000000064b1';
  t2 uuid := '00000000-0000-4000-8000-0000000064b2';
  r1 bigint;
  r2 bigint;
  r3 bigint;
  r4 bigint;
  j jsonb;
  e1 bigint;
  n int;
begin
  insert into auth.users (id) values (a), (t1), (t2);
  insert into public.pics (code, name) values ('NR-P1', 'NR-P1'), ('NR-P2', 'NR-P2') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (a, 'nr_admin', 'admin', null, true), (t1, 'nr_t1', 'pic', 'NR-P1', true), (t2, 'nr_t2', 'pic', 'NR-P2', true);
  insert into public.recruitment_records (candidate_code, pic, full_name, phone, email)
    values ('NRR01', 'NR-P1', 'Ứng viên Một', '854000001', 'Mot@Mail.vn') returning id into r1;
  insert into public.recruitment_records (candidate_code, pic, full_name, phone, email)
    values ('NRR02', 'NR-P2', 'Ứng viên Hai', '854000002', '') returning id into r2;
  insert into public.recruitment_records (candidate_code, pic, full_name, phone, email)
    values ('NRR03', 'NR-P1', 'Ứng viên Ba', '', '') returning id into r3;
  insert into public.recruitment_records (candidate_code, pic, full_name, phone, email)
    values ('NRR04', 'NR-P2', 'Ứng viên Một (lần 2)', '', 'mot@mail.vn') returning id into r4;
  insert into public.hr_info (record_id, id_number) values (r2, '079000000002');

  -- chuẩn hóa
  assert app.rehire_phone('+84 854 000 001') = '854000001' and app.rehire_phone('0854000001') = '854000001'
     and app.rehire_phone('84854000001') = '854000001', 'chuẩn hóa SĐT'; c := c + 1;
  assert app.rehire_email(' Mot@Mail.VN ') = 'mot@mail.vn', 'chuẩn hóa email'; c := c + 1;

  execute 'set local role authenticated';

  -- TA1 đề xuất hồ sơ của mình => chờ duyệt, chưa cảnh báo
  perform set_config('request.jwt.claim.sub', t1::text, true);
  j := public.rehire_propose(r1, 'Bỏ việc không báo', 'Nghỉ ngang ngày 10/10/2026');
  e1 := (j ->> 'id')::bigint;
  assert j ->> 'status' = 'pending', 'TA đề xuất => pending: ' || j::text; c := c + 1;
  assert jsonb_array_length(public.rehire_check('0854000001', '', '', null) -> 'matches') = 0, 'pending chưa cảnh báo'; c := c + 1;
  begin
    perform public.rehire_propose(r1, 'Khác', 'lần 2');
    assert false, 'đề xuất trùng';
  exception when others then assert sqlerrm = 'ALREADY_LISTED', 'đề xuất trùng: ' || sqlerrm; c := c + 1;
  end;
  begin
    perform public.rehire_propose(r2, 'Khác', 'hồ sơ PIC khác');
    assert false, 'hồ sơ PIC khác';
  exception when others then assert sqlerrm = 'NOT_FOUND', 'hồ sơ PIC khác: ' || sqlerrm; c := c + 1;
  end;
  begin
    perform public.rehire_propose(r3, 'Khác', 'không có SĐT');
    assert false, 'không có khóa';
  exception when others then assert sqlerrm = 'NO_IDENTIFIER', 'không có khóa: ' || sqlerrm; c := c + 1;
  end;
  begin
    perform public.rehire_propose(r1, 'Nhóm lạ', 'x');
    assert false, 'nhóm lạ';
  exception when others then assert sqlerrm in ('INVALID_FIELD', 'ALREADY_LISTED'), 'nhóm lạ: ' || sqlerrm; c := c + 1;
  end;
  begin
    perform public.rehire_review(e1, true);
    assert false, 'TA duyệt';
  exception when others then assert sqlerrm = 'FORBIDDEN', 'TA duyệt: ' || sqlerrm; c := c + 1;
  end;
  begin
    perform public.rehire_admin_list('pending', '');
    assert false, 'TA xem trang Admin';
  exception when others then assert sqlerrm = 'FORBIDDEN', 'TA xem trang Admin: ' || sqlerrm; c := c + 1;
  end;
  -- RLS: TA2 không đọc được đề xuất của TA1
  perform set_config('request.jwt.claim.sub', t2::text, true);
  select count(*) into n from public.do_not_rehire;
  assert n = 0, 'RLS: TA2 thấy ' || n; c := c + 1;

  -- Admin: thấy chờ duyệt, duyệt 12 tháng
  perform set_config('request.jwt.claim.sub', a::text, true);
  j := public.rehire_admin_list('pending', '');
  assert (j -> 'counts' ->> 'pending')::int = 1, 'đếm chờ duyệt'; c := c + 1;
  assert (public.rehire_notices() ->> 'pending')::int = 1, 'chuông Admin'; c := c + 1;
  j := public.rehire_review(e1, true, '', false);
  assert j ->> 'status' = 'active' and (j ->> 'expires_at')::date = (public.rr_today() + interval '12 months')::date, 'duyệt 12 tháng: ' || j::text; c := c + 1;
  begin
    perform public.rehire_review(e1, false, 'muộn');
    assert false, 'duyệt lại';
  exception when others then assert sqlerrm = 'NOT_PENDING', 'duyệt lại: ' || sqlerrm; c := c + 1;
  end;

  -- TA2 nhập lại người này: khớp SĐT (dạng +84) và email (hoa thường); không lộ mã hồ sơ gốc của PIC khác
  perform set_config('request.jwt.claim.sub', t2::text, true);
  j := public.rehire_check('+84854000001', 'MOT@mail.vn', '', null);
  assert jsonb_array_length(j -> 'matches') = 1, 'khớp: ' || j::text; c := c + 1;
  assert j -> 'matches' -> 0 -> 'matched_by' = '["phone", "email"]'::jsonb, 'khớp theo: ' || j::text; c := c + 1;
  assert j -> 'matches' -> 0 ->> 'candidate_code' = '' and j -> 'matches' -> 0 -> 'record_id' = 'null'::jsonb, 'ẩn hồ sơ gốc: ' || j::text; c := c + 1;
  assert j -> 'matches' -> 0 ->> 'reason_group' = 'Bỏ việc không báo' and j -> 'matches' -> 0 ->> 'note' <> '', 'nhóm + ghi chú'; c := c + 1;
  -- cờ trong danh sách: r4 (TA2) khớp email
  j := public.rehire_flags(array[r2, r4]);
  assert j ? r4::text and not j ? r2::text, 'cờ danh sách: ' || j::text; c := c + 1;
  -- TA2 không lấy cờ hồ sơ của TA1
  assert not public.rehire_flags(array[r1]) ? r1::text, 'cờ hồ sơ PIC khác'; c := c + 1;
  -- chuông TA1: đề xuất vừa được duyệt
  perform set_config('request.jwt.claim.sub', t1::text, true);
  assert jsonb_array_length(public.rehire_notices() -> 'reviewed') = 1, 'chuông TA'; c := c + 1;
  assert public.rehire_check('', '', '', r1) -> 'matches' = '[]'::jsonb, 'không khóa => rỗng'; c := c + 1;
  assert public.rehire_check('854000001', '', '', r1) -> 'matches' = '[]'::jsonb, 'bỏ qua chính hồ sơ gốc'; c := c + 1;
  assert public.rehire_for_record(r1) ->> 'status' = 'active', 'trạng thái trong hồ sơ'; c := c + 1;

  -- Admin đề xuất hồ sơ TA2 (CCCD) => hiệu lực ngay, vĩnh viễn
  perform set_config('request.jwt.claim.sub', a::text, true);
  j := public.rehire_propose(r2, 'Gian lận hồ sơ / giấy tờ', 'CCCD giả', true);
  assert j ->> 'status' = 'active' and j ->> 'expires_at' = '', 'Admin đề xuất => active vĩnh viễn: ' || j::text; c := c + 1;
  assert jsonb_array_length(public.rehire_check('', '', ' 079000000002 ', null) -> 'matches') = 1, 'khớp CCCD'; c := c + 1;

  -- Gỡ: bắt buộc lý do, gỡ xong thôi cảnh báo
  begin
    perform public.rehire_remove(e1, ' ');
    assert false, 'gỡ thiếu lý do';
  exception when others then assert sqlerrm = 'INVALID_FIELD', 'gỡ thiếu lý do: ' || sqlerrm; c := c + 1;
  end;
  j := public.rehire_remove(e1, 'Xác minh nhầm người');
  assert j ->> 'status' = 'removed', 'gỡ'; c := c + 1;
  assert jsonb_array_length(public.rehire_check('854000001', '', '', null) -> 'matches') = 0, 'gỡ xong hết cảnh báo'; c := c + 1;
  assert (public.rehire_admin_list('closed', '') -> 'counts' ->> 'closed')::int = 1, 'mục Đã gỡ / từ chối'; c := c + 1;
  -- sau khi gỡ, đề xuất lại được
  perform set_config('request.jwt.claim.sub', t1::text, true);
  j := public.rehire_propose(r1, 'Khác', 'Đề xuất lại');
  perform set_config('request.jwt.claim.sub', a::text, true);
  begin
    perform public.rehire_review((j ->> 'id')::bigint, false, '');
    assert false, 'từ chối thiếu lý do';
  exception when others then assert sqlerrm = 'INVALID_FIELD', 'từ chối thiếu lý do: ' || sqlerrm; c := c + 1;
  end;
  j := public.rehire_review((j ->> 'id')::bigint, false, 'Chưa đủ căn cứ');
  assert j ->> 'status' = 'rejected', 'từ chối'; c := c + 1;
  -- hết hạn: thôi cảnh báo
  execute 'reset role';
  update public.do_not_rehire set expires_at = public.rr_today() - 1 where record_id = r2;
  assert jsonb_array_length(public.rehire_check('', '', '079000000002', null) -> 'matches') = 0, 'hết hạn'; c := c + 1;

  -- hộp thư ứng tuyển có cờ rehire
  update public.do_not_rehire set expires_at = null where record_id = r2;
  insert into public.applications (pic, full_name, phone, consent_at) values ('NR-P1', 'Nộp lại', '854000002', now());
  assert (select app.app_json(x) ->> 'rehire' from public.applications x where x.full_name = 'Nộp lại') = 'Gian lận hồ sơ / giấy tờ', 'cờ hộp thư'; c := c + 1;

  -- quyền: anon không gọi được, authenticated không gọi rehire_scan
  assert not has_function_privilege('anon', 'public.rehire_check(text, text, text, bigint)', 'execute'), 'anon check'; c := c + 1;
  assert not has_function_privilege('authenticated', 'public.rehire_scan(jsonb)', 'execute'), 'authenticated scan'; c := c + 1;
  j := public.rehire_scan('[{"key": 5, "phone": "0854000002"}, {"key": 6, "phone": "999999999"}]');
  assert jsonb_array_length(j) = 1 and (j -> 0 ->> 'key')::int = 5, 'rehire_scan: ' || j::text; c := c + 1;

  select count(*) into n from public.audit_logs where action = 'REHIRE';
  assert n >= 6, 'nhật ký REHIRE: ' || n; c := c + 1;
  raise notice 'DO_NOT_REHIRE_TEST_PASSED: % check đạt', c;
end $$;
rollback;
