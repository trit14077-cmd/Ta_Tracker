-- Hoàn tác 0084. Chạy TRƯỚC rollback 0081 (trigger đọc public.dc_accounts).
drop trigger if exists dc_guard_credentials on auth.users;
drop function if exists app.dc_guard_credentials();
alter table public.dc_accounts drop column if exists pw_unlock_until;
