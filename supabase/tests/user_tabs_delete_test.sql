-- Test 0083: tab được xem + xóa tài khoản có dữ liệu "người tạo". Tự rollback.
\set ON_ERROR_STOP on
begin;
do $$
declare
  u uuid := '00000000-0000-0000-0000-0000000000f1';
  n int; bad text;
begin
  insert into auth.users (id) values (u);
  insert into public.pics (code, name) values ('UT-1', 'UT-1') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active, allowed_tabs) values (u, 'ut_user', 'pic', 'UT-1', true, array['overview','candidates']);

  -- allowed_tabs chỉ nhận chữ thường và gạch dưới
  begin
    update public.profiles set allowed_tabs = array['Overview;drop'] where id = u;
    raise exception 'phải chặn tên tab sai';
  exception when check_violation then null; end;

  -- tài khoản có dữ liệu do mình tạo (recruitment_records.created_by) vẫn xóa được, dòng dữ liệu còn nguyên
  insert into public.recruitment_records (candidate_code, pic, full_name, phone, created_by)
    values ('UT1', 'UT-1', 'Ung Vien Test', '0900000099', u);
  delete from auth.users where id = u;
  select count(*) into n from public.profiles where id = u;
  if n <> 0 then raise exception 'profile phải bị xóa theo auth.users'; end if;
  select count(*) into n from public.recruitment_records where candidate_code = 'UT1' and created_by is null;
  if n <> 1 then raise exception 'hồ sơ phải còn và created_by về NULL (có %)', n; end if;

  -- không còn khóa ngoại nào tới profiles(id) chặn xóa trên cột cho phép NULL
  select count(*) into n
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
   where c.contype = 'f' and c.confrelid = 'public.profiles'::regclass and array_length(c.conkey, 1) = 1
     and c.confdeltype = 'a' and not a.attnotnull and c.conrelid <> 'public.profiles'::regclass;
  if n <> 0 then raise exception 'còn % khóa ngoại NO ACTION trên cột nullable', n; end if;
  raise notice 'USER_TABS_DELETE_TEST_PASSED';
end $$;
rollback;
