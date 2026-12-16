-- Test 0083: tab được xem + xóa mềm tài khoản. Tự rollback.
\set ON_ERROR_STOP on
begin;
do $$
declare
  u uuid := '00000000-0000-0000-0000-0000000000f1';
  n int;
begin
  insert into auth.users (id) values (u);
  insert into public.pics (code, name) values ('UT-1', 'UT-1') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active, allowed_tabs) values (u, 'ut_user', 'pic', 'UT-1', true, array['overview','candidates']);

  -- allowed_tabs chỉ nhận chữ thường và gạch dưới
  begin
    update public.profiles set allowed_tabs = array['Overview;drop'] where id = u;
    raise exception 'phải chặn tên tab sai';
  exception when check_violation then null; end;

  -- tài khoản đã xóa thì không thể còn hoạt động
  begin
    update public.profiles set deleted_at = now() where id = u;
    raise exception 'phải chặn deleted_at khi còn active';
  exception when check_violation then null; end;

  -- xóa mềm: dòng profiles và người tạo của hồ sơ giữ nguyên
  insert into public.recruitment_records (candidate_code, pic, full_name, phone, created_by)
    values ('UT1', 'UT-1', 'Ung Vien Test', '0900000099', u);
  update public.profiles set active = false, deleted_at = now(), username = 'ut_user.xoa-00000000' where id = u;
  select count(*) into n from public.recruitment_records where candidate_code = 'UT1' and created_by = u;
  if n <> 1 then raise exception 'hồ sơ phải giữ nguyên created_by (có %)', n; end if;
  raise notice 'USER_TABS_DELETE_TEST_PASSED';
end $$;
rollback;
