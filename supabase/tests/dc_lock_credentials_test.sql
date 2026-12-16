-- Test 0084: tài khoản DC không đổi được mật khẩu / email / SĐT trừ khi Admin mở khóa; tài khoản khác không bị chặn. Tự rollback.
\set ON_ERROR_STOP on
begin;
-- auth.users trong CI chỉ có cột id: thêm các cột GoTrue mà trigger quan tâm.
alter table auth.users
  add column if not exists encrypted_password text,
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists email_change text,
  add column if not exists phone_change text,
  add column if not exists last_sign_in_at timestamptz,
  add column if not exists banned_until timestamptz;
do $$
declare
  dc uuid := '00000000-0000-0000-0000-0000000000f4';
  ta uuid := '00000000-0000-0000-0000-0000000000f5';
  h bigint; stmt text;
begin
  insert into auth.users (id, encrypted_password, email) values (dc, 'hash-dc', 'dc@test.local'), (ta, 'hash-ta', 'ta@test.local');
  insert into public.dc_hubs (code, name, subdomain, ffm_site, enabled) values ('QL', 'Kho Test L', 'qa-l', '', true) returning id into h;
  insert into public.dc_accounts (user_id, hub_id, username) values (dc, h, 'test.qal');

  foreach stmt in array array[
    'encrypted_password = ''x''', 'email = ''x@test.local''', 'phone = ''0900000009''',
    'email_change = ''x@test.local''', 'phone_change = ''0900000009'''] loop
    begin
      execute format('update auth.users set %s where id = %L', stmt, dc);
      raise exception 'DC đổi được: %', stmt;
    exception when sqlstate 'PT403' then null;
    end;
  end loop;

  -- Đăng nhập, khóa tài khoản, ghi '' vào cột null: vẫn chạy
  update auth.users set last_sign_in_at = now() where id = dc;
  update auth.users set banned_until = now() + interval '1 day' where id = dc;
  update auth.users set phone = '', email_change = '', phone_change = '' where id = dc;

  -- Admin mở khóa: đặt lại được
  update public.dc_accounts set pw_unlock_until = now() + interval '1 minute' where user_id = dc;
  update auth.users set encrypted_password = 'hash-moi' where id = dc;

  -- Hết hạn: chặn lại
  update public.dc_accounts set pw_unlock_until = now() - interval '1 second' where user_id = dc;
  begin
    update auth.users set encrypted_password = 'hash-moi-2' where id = dc;
    raise exception 'hết hạn mở khóa mà vẫn đổi được';
  exception when sqlstate 'PT403' then null;
  end;

  -- TA tự đổi bình thường
  update auth.users set encrypted_password = 'hash-ta-moi', email = 'ta2@test.local' where id = ta;
end $$;
select 'DC_LOCK_CREDENTIALS_TEST_PASSED';
rollback;
