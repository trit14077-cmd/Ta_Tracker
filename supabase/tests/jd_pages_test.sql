-- 0134: trang tuyển dụng theo JD. Chạy trong 1 giao dịch, rollback ở cuối.
begin;
do $$
declare
  c int := 0;
  a  uuid := '00000000-0000-4000-8000-0000000134a0';
  t1 uuid := '00000000-0000-4000-8000-0000000134b1';
  t2 uuid := '00000000-0000-4000-8000-0000000134b2';
  t3 uuid := '00000000-0000-4000-8000-0000000134b3';
  j bigint; k bigint; v_code text; v jsonb;
  d jsonb := '{"title":"TEST JD","position":"JD-TEST-POS","place":"Kho TEST","pay":"","descr":"Việc A\nViệc B","req":"","ben":"","cover":"data:image/jpeg;base64,/9j/AA==","photo":""}';
begin
  insert into auth.users (id) values (a), (t1), (t2), (t3);
  insert into public.pics (code, name) values ('JDT-P1', 'JDT-P1'), ('JDT-P2', 'JDT-P2'), ('JDT-P3', 'JDT-P3');
  insert into public.profiles (id, username, role, pic_code, active, allowed_tabs) values
    (a, 'jdt_admin', 'admin', null, true, null), (t1, 'jdt_t1', 'pic', 'JDT-P1', true, '{candidates,jd_pages}'),
    (t2, 'jdt_t2', 'pic', 'JDT-P2', true, '{jd_pages}'), (t3, 'jdt_t3', 'pic', 'JDT-P3', true, null);
  insert into public.dropdown_options (list_key, value, active) values ('position', 'JD-TEST-POS', true);
  execute 'set local role authenticated';

  -- chưa được cấp quyền: chặn mọi hàm
  perform set_config('request.jwt.claim.sub', t3::text, true);
  begin perform public.jd_pages_list(); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'FORBIDDEN', 'list không quyền: ' || sqlerrm; end; c := c + 1;
  begin perform public.jd_page_save(null, d); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'FORBIDDEN', 'save không quyền: ' || sqlerrm; end; c := c + 1;
  begin perform 1 from public.jd_pages; raise exception 'EXPECTED_DENY';
  exception when insufficient_privilege then null; end; c := c + 1;
  begin perform public.jd_public('x'); raise exception 'EXPECTED_DENY';
  exception when insufficient_privilege then null; end; c := c + 1;

  -- TA có quyền: tạo nháp, TA khác chưa thấy, thiếu vị trí thì không đăng được
  perform set_config('request.jwt.claim.sub', t1::text, true);
  j := public.jd_page_save(null, d);
  v := public.jd_page_get(j);
  assert v ->> 'pic' = 'JDT-P1' and v ->> 'status' = 'draft', 'nháp của mình'; c := c + 1;
  v_code := v ->> 'code';
  k := public.jd_page_save(null, d || '{"title":"TEST 2","position":"KHONG-CO"}');
  begin perform public.jd_page_set_status(k, 'published'); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'VALIDATION_FAILED', 'vị trí lạ: ' || sqlerrm; end; c := c + 1;
  begin perform public.jd_page_save(k, d || '{"cover":"data:image/svg+xml;base64,AA=="}'); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'VALIDATION_FAILED', 'ảnh lạ: ' || sqlerrm; end; c := c + 1;
  perform public.jd_page_delete(k);
  perform set_config('request.jwt.claim.sub', t2::text, true);
  assert not exists (select 1 from jsonb_array_elements(public.jd_pages_list()) x where (x ->> 'id')::bigint = j), 'nháp của TA khác'; c := c + 1;

  -- đăng: TA khác xem được, không sửa / gỡ / xóa được
  perform set_config('request.jwt.claim.sub', t1::text, true);
  perform public.jd_page_set_status(j, 'published');
  begin perform public.jd_page_save(j, d || '{"descr":""}'); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'VALIDATION_FAILED', 'xóa trắng trang đang đăng: ' || sqlerrm; end; c := c + 1;
  begin perform public.jd_page_delete(j); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'VALIDATION_FAILED', 'xóa trang đang đăng: ' || sqlerrm; end; c := c + 1;
  perform set_config('request.jwt.claim.sub', t2::text, true);
  assert (select (x ->> 'can_edit')::boolean from jsonb_array_elements(public.jd_pages_list()) x where (x ->> 'id')::bigint = j) = false, 'TA khác chỉ xem'; c := c + 1;
  begin perform public.jd_page_save(j, d); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'FORBIDDEN', 'sửa của TA khác: ' || sqlerrm; end; c := c + 1;
  begin perform public.jd_page_set_status(j, 'draft'); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'FORBIDDEN', 'ngừng của TA khác: ' || sqlerrm; end; c := c + 1;

  -- ứng viên đọc được, không lộ TA / trạng thái
  execute 'reset role';
  v := public.jd_public(v_code);
  assert v ->> 'title' = 'TEST JD' and not (v ?| array['pic', 'status', 'id', 'created_by']), 'trang công khai'; c := c + 1;

  -- Admin gỡ: ứng viên hết xem, TA không đăng lại được, Admin mở lại được
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform public.jd_page_set_status(j, 'removed');
  perform set_config('request.jwt.claim.sub', t1::text, true);
  begin perform public.jd_page_set_status(j, 'published'); raise exception 'EXPECTED_DENY';
  exception when others then assert sqlerrm = 'FORBIDDEN', 'TA đăng lại trang bị gỡ: ' || sqlerrm; end; c := c + 1;
  execute 'reset role';
  assert public.jd_public(v_code) is null, 'gỡ rồi: ứng viên không xem được'; c := c + 1;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform public.jd_page_set_status(j, 'published');
  execute 'reset role';
  assert public.jd_public(v_code) is not null, 'Admin mở lại'; c := c + 1;
  assert (select count(*) from public.audit_logs where action = 'JD_PAGE' and actor_id in (a, t1)) = 6, 'nhật ký'; c := c + 1;
  raise notice 'JD_PAGES_TEST_PASSED: % checks đạt', c;
end $$;
rollback;
