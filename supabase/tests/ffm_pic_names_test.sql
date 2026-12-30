-- 0125: ffm_pic_names – admin và TA thấy mọi PIC chưa xóa; Intern chỉ thấy mình; tài khoản khóa không thấy gì; profiles vẫn kín.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/ffm_pic_names_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  a  uuid := '00000000-0000-4000-8000-0000000125a0';
  t1 uuid := '00000000-0000-4000-8000-0000000125b1';
  t2 uuid := '00000000-0000-4000-8000-0000000125b2';
  i1 uuid := '00000000-0000-4000-8000-0000000125c1';
  x  uuid := '00000000-0000-4000-8000-0000000125d1';
  k  uuid := '00000000-0000-4000-8000-0000000125e1';
  seen text;
begin
  insert into auth.users (id) values (a), (t1), (t2), (i1), (x), (k);
  insert into public.pics (code, name) values ('PN-1', 'PN-1'), ('PN-2', 'PN-2'), ('Intern99-PN', 'Intern99-PN') on conflict do nothing;
  insert into public.profiles (id, username, full_name, role, pic_code, active, deleted_at) values
    (a,  'pn_admin',  'Admin Test', 'admin', null, true, null),
    (t1, 'pn_t1',     'TA Một', 'pic', 'PN-1', true, null),
    (t2, 'pn_t2',     'TA Hai', 'pic', 'PN-2', true, null),
    (i1, 'pn_intern', 'Intern Test', 'pic', 'Intern99-PN', true, null),
    (x,  'pn_xoa',    'Đã xóa', 'pic', 'PN-2', false, now()),
    (k,  'pn_khoa',   'Đã khóa', 'pic', 'PN-2', false, null);
  execute 'set local role authenticated';

  perform set_config('request.jwt.claim.sub', t1::text, true);
  select string_agg(username, ',' order by username) into seen from public.ffm_pic_names() where username like 'pn\_%';
  assert seen = 'pn_intern,pn_khoa,pn_t1,pn_t2', 'TA thấy mọi PIC chưa xóa: ' || coalesce(seen, '-');
  select string_agg(username, ',') into seen from public.profiles where username like 'pn\_%';
  assert seen = 'pn_t1', 'bảng profiles vẫn chỉ cho TA đọc dòng của mình: ' || coalesce(seen, '-');

  perform set_config('request.jwt.claim.sub', a::text, true);
  select string_agg(username, ',' order by username) into seen from public.ffm_pic_names() where username like 'pn\_%';
  assert seen = 'pn_intern,pn_khoa,pn_t1,pn_t2', 'admin: ' || coalesce(seen, '-');

  perform set_config('request.jwt.claim.sub', i1::text, true);
  select string_agg(username, ',') into seen from public.ffm_pic_names();
  assert seen = 'pn_intern', 'Intern chỉ thấy mình: ' || coalesce(seen, '-');

  perform set_config('request.jwt.claim.sub', k::text, true);
  assert not exists (select 1 from public.ffm_pic_names()), 'tài khoản khóa không thấy gì';
  execute 'reset role';
  assert not has_function_privilege('anon', 'public.ffm_pic_names()', 'execute'), 'anon không gọi được';
  raise notice 'FFM_PIC_NAMES_TEST_PASSED';
end $$;
rollback;
