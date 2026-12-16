-- 0084_dc_lock_credentials: tài khoản DC không tự đổi được mật khẩu / email / SĐT đăng nhập.
--  - GoTrue cho mọi người dùng tự sửa tài khoản của mình (PUT /auth/v1/user). Tài khoản DC thường dùng chung cả kho,
--    nên một người đổi là cả kho mất đăng nhập.
--  - GoTrue ghi auth.users giống nhau dù người dùng tự đổi hay Admin đặt lại, nên chặn bằng trigger và chỉ mở khi
--    Edge admin-users (service_role) đặt dc_accounts.pw_unlock_until ngay trước lúc đặt lại mật khẩu.
--  - TA / Intern / Admin không có dòng trong dc_accounts: không bị ảnh hưởng.
-- Hoàn tác: supabase/rollback/0084_dc_lock_credentials_rollback.sql (phải chạy TRƯỚC rollback 0081).
alter table public.dc_accounts add column if not exists pw_unlock_until timestamptz;

create or replace function app.dc_guard_credentials() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  k text;
begin
  foreach k in array array['encrypted_password', 'email', 'phone', 'email_change', 'phone_change'] loop
    -- GoTrue có thể ghi '' vào cột đang null: coi là không đổi.
    if coalesce(o->>k, '') is distinct from coalesce(n->>k, '') then
      if exists (select 1 from public.dc_accounts a
                  where a.user_id = old.id and coalesce(a.pw_unlock_until, '-infinity') < now()) then
        raise exception 'DC_CREDENTIALS_LOCKED' using errcode = 'PT403',
          detail = 'Tài khoản DC chỉ Admin được đổi mật khẩu.';
      end if;
      exit;
    end if;
  end loop;
  return new;
end $$;
revoke all on function app.dc_guard_credentials() from public, anon, authenticated;

drop trigger if exists dc_guard_credentials on auth.users;
create trigger dc_guard_credentials before update on auth.users
  for each row execute function app.dc_guard_credentials();
