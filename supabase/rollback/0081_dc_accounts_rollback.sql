-- Hoàn tác 0081. Xóa luôn user đăng nhập của các tài khoản DC (không có hồ sơ TA nào gắn với họ).
delete from auth.users where id in (select user_id from public.dc_accounts);
drop function if exists public.dc_hub_view();
drop table if exists public.dc_accounts;
revoke usage on schema public from dc_viewer;
drop role if exists dc_viewer;
