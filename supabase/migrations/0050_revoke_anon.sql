-- 0050_revoke_anon.sql – sửa lỗi security_audit mục 4: role anon còn quyền trên bảng/sequence public.
-- Nguyên nhân: quyền mặc định của Supabase cấp cho anon trên mọi bảng/sequence mới (kể cả pic_delegations, 0032).
-- Form công khai đi qua Edge Function (service_role), không cần anon có quyền nào trên dữ liệu.
-- Quyền của authenticated không đổi (RLS vẫn kiểm soát truy cập).

-- Thu hồi quyền của anon trên mọi bảng và view hiện có trong schema public.
revoke all on all tables in schema public from anon;

-- Thu hồi quyền của anon trên mọi sequence hiện có trong schema public.
revoke all on all sequences in schema public from anon;

-- Bảng/sequence tạo sau này (role postgres chạy migration) không tự cấp lại cho anon.
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
