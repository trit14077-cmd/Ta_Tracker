-- Task 38 (0069): yêu cầu tuyển dụng – quyền (admin sửa, TA chỉ gắn hồ sơ mình xem được), số đếm hiring_request_stats,
-- dán từ Google Sheets.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/hiring_requests_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  c int := 0;
  a  uuid := '00000000-0000-4000-8000-0000000069a0';
  t1 uuid := '00000000-0000-4000-8000-0000000069b1';
  t2 uuid := '00000000-0000-4000-8000-0000000069b2';
  q1 bigint; q2 bigint;
  h1 bigint; h2 bigint; h3 bigint; h4 bigint; h5 bigint; o1 bigint;
  s record;
  n int;
  ok boolean;
begin
  insert into auth.users (id) values (a), (t1), (t2);
  insert into public.pics (code, name) values ('HR-P1', 'HR-P1'), ('HR-P2', 'HR-P2') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (a, 'hr_admin', 'admin', null, true), (t1, 'hr_t1', 'pic', 'HR-P1', true), (t2, 'hr_t2', 'pic', 'HR-P2', true);

  insert into public.recruitment_records (candidate_code, pic, r1_status, r1_date) values ('HRQ1', 'HR-P1', 'Failed', '2026-07-02') returning id into h1;
  insert into public.recruitment_records (candidate_code, pic, r1_status, r2_status, ob_status, ob_date)
    values ('HRQ2', 'HR-P1', 'Passed', 'Passed', 'Joined', '2026-07-20') returning id into h2;
  insert into public.recruitment_records (candidate_code, pic, r1_status, r2_status, ob_status)
    values ('HRQ3', 'HR-P1', 'Passed', 'Passed', 'Canceled') returning id into h3;
  insert into public.recruitment_records (candidate_code, pic, r1_status, r2_status, ob_status)
    values ('HRQ4', 'HR-P1', 'Passed', 'Passed', 'Pending') returning id into h4;
  insert into public.recruitment_records (candidate_code, pic) values ('HRQ5', 'HR-P1') returning id into h5;
  insert into public.recruitment_records (candidate_code, pic, r1_status, r2_status, ob_status, ob_date)
    values ('HRQ6', 'HR-P2', 'Passed', 'Passed', 'Joined', '2026-07-10') returning id into o1;

  execute 'set local role authenticated';

  -- TA thêm được yêu cầu (0070), và sửa được yêu cầu của mình
  perform set_config('request.jwt.claim.sub', t1::text, true);
  insert into public.hiring_requests (position, request_date) values ('X', '2026-07-01');
  assert (select count(*) from public.hiring_requests where position = 'X') = 1, 'TA thêm được yêu cầu'; c := c + 1;
  delete from public.hiring_requests where position = 'X';
  assert (select count(*) from public.hiring_requests where position = 'X') = 0, 'TA xóa được yêu cầu'; c := c + 1;

  -- người không phải admin / TA (không có pic) không ghi được: đăng nhập bằng user không có hồ sơ profile
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  ok := false;
  begin
    insert into public.hiring_requests (position, request_date) values ('Y', '2026-07-01');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'người lạ không được thêm yêu cầu'; c := c + 1;

  -- admin thêm 2 yêu cầu
  perform set_config('request.jwt.claim.sub', a::text, true);
  insert into public.hiring_requests (dept, position, rank, hc, request_date, need_by)
    values ('Legal', 'Legal Manager', '3C', 2, '2026-07-01', '2026-07-31') returning id into q1;
  insert into public.hiring_requests (dept, position, request_date) values ('IT', 'DBA', '2026-07-01') returning id into q2;
  assert (select count(*) from public.hiring_requests where id in (q1, q2)) = 2, 'admin thêm được'; c := c + 1;

  -- TA thấy yêu cầu, gắn hồ sơ của mình
  perform set_config('request.jwt.claim.sub', t1::text, true);
  assert (select count(*) from public.hiring_requests where id in (q1, q2)) = 2, 'TA xem được yêu cầu'; c := c + 1;
  n := public.hiring_request_link(q1, array[h1, h2, h3, h4, h5]);
  assert n = 5, 'gắn 5 hồ sơ: ' || n; c := c + 1;
  n := public.hiring_request_link(q1, array[h1, h2]);
  assert n = 0, 'gắn lại cùng yêu cầu không đổi gì: ' || n; c := c + 1;

  -- không gắn được hồ sơ của TA khác
  ok := false;
  begin
    perform public.hiring_request_link(q1, array[o1]);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'không gắn hồ sơ TA khác'; c := c + 1;

  -- số đếm
  select * into s from public.hiring_request_stats() where request_id = q1;
  assert s.cvs = 5 and s.r1 = 4 and s.r2 = 3 and s.offer = 3 and s.joined = 1 and s.waiting_ob = 1 and s.offer_rejected = 1,
    'số đếm q1: ' || row(s.*)::text; c := c + 1;
  assert s.joined_dates = array['2026-07-20'::date], 'ngày OB'; c := c + 1;

  -- chuyển 1 hồ sơ sang yêu cầu khác, gỡ 1 hồ sơ
  n := public.hiring_request_link(q2, array[h5]);
  assert n = 1, 'chuyển yêu cầu'; c := c + 1;
  n := public.hiring_request_link(q1, array[h1], false);
  assert n = 1, 'gỡ hồ sơ'; c := c + 1;
  assert (select cvs from public.hiring_request_stats() where request_id = q1) = 3, 'q1 còn 3'; c := c + 1;

  -- TA2: chỉ thấy liên kết hồ sơ của mình (không có), nhưng vẫn thấy số đếm
  perform set_config('request.jwt.claim.sub', t2::text, true);
  assert (select count(*) from public.hiring_request_links) = 0, 'TA2 không thấy liên kết của TA1'; c := c + 1;
  assert (select cvs from public.hiring_request_stats() where request_id = q1) = 3, 'TA2 xem được số đếm'; c := c + 1;

  -- dán từ Sheets: TA bị chặn, admin nạp lại
  ok := false;
  begin
    perform public.hiring_request_import('[{"position":"A","request_date":"2026-07-01"}]'::jsonb, false);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'TA không dán được'; c := c + 1;
  perform set_config('request.jwt.claim.sub', a::text, true);
  n := public.hiring_request_import(
    '[{"dept":"HR","position":"HRBP","rank":"4C","hc":"2","request_date":"2026-08-01","need_by":"2026-09-01","state":"hold","remarks":"x"},
      {"position":"Bỏ qua vì thiếu ngày"},
      {"position":"Hạn sai","request_date":"2026-08-01","need_by":"2026-07-01","state":"lạ"}]'::jsonb, true);
  assert n = 2, 'nạp 2 dòng: ' || n; c := c + 1;
  assert (select count(*) from public.hiring_requests) = 2, 'replace xóa yêu cầu cũ'; c := c + 1;
  assert (select count(*) from public.hiring_request_links) = 0, 'replace xóa liên kết cũ'; c := c + 1;
  assert (select state || '|' || hc || '|' || need_by from public.hiring_requests where position = 'HRBP') = 'hold|2|2026-09-01', 'cột HRBP'; c := c + 1;
  assert (select state || '|' || coalesce(need_by::text, '-') from public.hiring_requests where position = 'Hạn sai') = 'open|-', 'hạn sai → bỏ, trạng thái lạ → open'; c := c + 1;

  execute 'reset role';
  raise notice 'HIRING_REQUESTS_TEST_PASSED (% kiểm tra)', c;
end $$;
rollback;
