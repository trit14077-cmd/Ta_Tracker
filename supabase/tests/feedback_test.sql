-- 0074: Help / Góp ý – feedback_submit (kiểm dữ liệu, giới hạn 20/ngày), feedback_list_mine (chỉ của mình),
-- feedback_list_all + feedback_update (chỉ admin), bảng không đọc / ghi trực tiếp. 0106: feedback_delete (chỉ admin, xóa mềm).
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/feedback_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  c int := 0;
  a  uuid := '00000000-0000-4000-8000-0000000074a0';
  t1 uuid := '00000000-0000-4000-8000-0000000074b1';
  t2 uuid := '00000000-0000-4000-8000-0000000074b2';
  off uuid := '00000000-0000-4000-8000-0000000074b3';
  f1 bigint; f2 bigint;
  n int;
  ok boolean;
  js jsonb;
begin
  insert into auth.users (id) values (a), (t1), (t2), (off);
  insert into public.pics (code, name) values ('FB-P1', 'FB-P1'), ('FB-P2', 'FB-P2') on conflict do nothing;
  insert into public.profiles (id, username, full_name, role, pic_code, active) values
    (a, 'fb_admin', 'Admin Test', 'admin', null, true),
    (t1, 'fb_t1', 'TA Một', 'pic', 'FB-P1', true),
    (t2, 'fb_t2', 'TA Hai', 'pic', 'FB-P2', true),
    (off, 'fb_off', 'TA Nghỉ', 'pic', 'FB-P2', false);

  execute 'set local role authenticated';

  -- TA gửi phản hồi hợp lệ
  perform set_config('request.jwt.claim.sub', t1::text, true);
  f1 := public.feedback_submit('bug', 'high', '  Lỗi không lưu được  ', 'Bấm Lưu nhưng không thấy gì', 'candidates');
  assert f1 is not null, 'TA gửi được phản hồi'; c := c + 1;
  perform set_config('request.jwt.claim.sub', t2::text, true);
  f2 := public.feedback_submit('suggestion', 'low', 'Thêm nút xuất Excel', 'Mong có nút xuất', '');
  assert f2 is not null, 'TA khác gửi được phản hồi'; c := c + 1;

  -- dữ liệu sai bị chặn
  ok := false;
  begin perform public.feedback_submit('khac', 'low', 'x', 'y', ''); exception when sqlstate 'PT400' then ok := true; end;
  assert ok, 'loại sai bị chặn'; c := c + 1;
  ok := false;
  begin perform public.feedback_submit('bug', 'cao', 'x', 'y', ''); exception when sqlstate 'PT400' then ok := true; end;
  assert ok, 'mức độ sai bị chặn'; c := c + 1;
  ok := false;
  begin perform public.feedback_submit('bug', 'low', '   ', 'y', ''); exception when sqlstate 'PT400' then ok := true; end;
  assert ok, 'tiêu đề trống bị chặn'; c := c + 1;
  ok := false;
  begin perform public.feedback_submit('bug', 'low', repeat('a', 121), 'y', ''); exception when sqlstate 'PT400' then ok := true; end;
  assert ok, 'tiêu đề quá dài bị chặn'; c := c + 1;
  ok := false;
  begin perform public.feedback_submit('bug', 'low', 'x', repeat('b', 4001), ''); exception when sqlstate 'PT400' then ok := true; end;
  assert ok, 'nội dung quá dài bị chặn'; c := c + 1;

  -- mỗi người tối đa 20 / ngày (đã gửi 1, gửi thêm 19 thì đủ, lần thứ 21 bị chặn)
  perform set_config('request.jwt.claim.sub', t1::text, true);
  for n in 1..19 loop perform public.feedback_submit('question', 'low', 'Hỏi ' || n, 'Nội dung', ''); end loop;
  ok := false;
  begin perform public.feedback_submit('question', 'low', 'Hỏi thêm', 'Nội dung', ''); exception when sqlstate 'PT400' then ok := true; end;
  assert ok, 'quá 20 phản hồi / ngày bị chặn'; c := c + 1;

  -- tài khoản nghỉ: bị chặn
  perform set_config('request.jwt.claim.sub', off::text, true);
  ok := false;
  begin perform public.feedback_submit('bug', 'low', 'x', 'y', ''); exception when insufficient_privilege then ok := true; end;
  assert ok, 'tài khoản không hoạt động bị chặn'; c := c + 1;

  -- chỉ thấy của mình
  perform set_config('request.jwt.claim.sub', t2::text, true);
  js := public.feedback_list_mine();
  assert jsonb_array_length(js) = 1, 'TA chỉ thấy phản hồi của mình'; c := c + 1;
  assert js->0->>'title' = 'Thêm nút xuất Excel', 'đúng phản hồi của TA'; c := c + 1;
  assert not (js->0 ? 'author'), 'danh sách của mình không lộ tên người khác'; c := c + 1;

  -- bảng không đọc / ghi trực tiếp, TA không gọi được hàm admin
  -- trực tiếp vào bảng: hoặc báo lỗi quyền, hoặc RLS cho 0 dòng (tùy cấu hình quyền mặc định của môi trường)
  ok := false;
  begin select count(*) into n from public.feedback_reports; ok := (n = 0); exception when insufficient_privilege then ok := true; end;
  assert ok, 'TA không đọc trực tiếp bảng'; c := c + 1;
  ok := false;
  begin
    insert into public.feedback_reports (user_id, kind, title, body) values (t2, 'bug', 'ghi thẳng', 'ghi thẳng');
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'TA không ghi trực tiếp vào bảng'; c := c + 1;
  ok := false;
  begin perform public.feedback_list_all(); exception when insufficient_privilege then ok := true; end;
  assert ok, 'TA không xem toàn bộ phản hồi'; c := c + 1;
  ok := false;
  begin perform public.feedback_update(f1, 'done', 'xong'); exception when insufficient_privilege then ok := true; end;
  assert ok, 'TA không đổi trạng thái'; c := c + 1;

  -- admin xem và xử lý
  perform set_config('request.jwt.claim.sub', a::text, true);
  js := public.feedback_list_all();
  assert (js->>'total')::int = 21, 'admin thấy đủ 21 phản hồi'; c := c + 1;
  assert (select count(*) from jsonb_array_elements(js->'items') e where e->>'author' = 'TA Hai') = 1, 'admin thấy tên người gửi'; c := c + 1;
  perform public.feedback_update(f1, 'in_progress', '  Đang xem  ');
  ok := false;
  begin perform public.feedback_update(f1, 'xong', ''); exception when sqlstate 'PT400' then ok := true; end;
  assert ok, 'trạng thái sai bị chặn'; c := c + 1;
  ok := false;
  begin perform public.feedback_update(-1, 'done', ''); exception when sqlstate 'PT404' then ok := true; end;
  assert ok, 'không có phản hồi thì báo không tìm thấy'; c := c + 1;

  -- TA thấy trạng thái và ghi chú trả lời
  perform set_config('request.jwt.claim.sub', t1::text, true);
  js := public.feedback_list_mine();
  assert (select e->>'status' from jsonb_array_elements(js) e where (e->>'id')::bigint = f1) = 'in_progress', 'TA thấy trạng thái mới'; c := c + 1;
  assert (select e->>'admin_note' from jsonb_array_elements(js) e where (e->>'id')::bigint = f1) = 'Đang xem', 'TA thấy ghi chú, đã cắt khoảng trắng'; c := c + 1;
  assert (select e->>'title' from jsonb_array_elements(js) e where (e->>'id')::bigint = f1) = 'Lỗi không lưu được', 'tiêu đề đã cắt khoảng trắng'; c := c + 1;

  -- 0106: TA không xóa được (kể cả phản hồi của mình); admin xóa thì mất khỏi danh sách nhưng bản ghi còn
  ok := false;
  begin perform public.feedback_delete(f1); exception when insufficient_privilege then ok := true; end;
  assert ok, 'TA không xóa được phản hồi'; c := c + 1;
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform public.feedback_delete(f1);
  js := public.feedback_list_all();
  assert (js->>'total')::int = 20 and jsonb_array_length(js->'items') = 20, 'admin không còn thấy phản hồi đã xóa'; c := c + 1;
  ok := false;
  begin perform public.feedback_delete(f1); exception when sqlstate 'PT404' then ok := true; end;
  assert ok, 'xóa lần hai báo không tìm thấy'; c := c + 1;
  ok := false;
  begin perform public.feedback_update(f1, 'done', ''); exception when sqlstate 'PT404' then ok := true; end;
  assert ok, 'không sửa được phản hồi đã xóa'; c := c + 1;
  perform set_config('request.jwt.claim.sub', t1::text, true);
  assert jsonb_array_length(public.feedback_list_mine()) = 19, 'người gửi không còn thấy phản hồi đã xóa'; c := c + 1;
  execute 'reset role';
  assert (select deleted_by = a and title = 'Lỗi không lưu được' from public.feedback_reports where id = f1), 'bản ghi vẫn còn, có người xóa'; c := c + 1;
  execute 'set local role authenticated';

  -- người chưa đăng nhập: bị chặn
  perform set_config('request.jwt.claim.sub', '', true);
  ok := false;
  begin perform public.feedback_submit('bug', 'low', 'x', 'y', ''); exception when insufficient_privilege then ok := true; end;
  assert ok, 'chưa đăng nhập không được gửi'; c := c + 1;
  ok := false;
  begin perform public.feedback_list_mine(); exception when insufficient_privilege then ok := true; end;
  assert ok, 'chưa đăng nhập không xem được'; c := c + 1;

  execute 'reset role';
  raise notice 'FEEDBACK_TEST_PASSED (% kiểm tra)', c;
end $$;
rollback;
