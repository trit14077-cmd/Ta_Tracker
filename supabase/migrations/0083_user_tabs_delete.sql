-- 0083_user_tabs_delete: Admin gắn tab được xem cho từng tài khoản + xóa (mềm) tài khoản.
-- 1) profiles.allowed_tabs: NULL = mặc định theo loại (TA thấy hết, Intern bộ tab cơ bản); mảng = chỉ các tab trong mảng.
--    Chỉ ẩn trên giao diện; dữ liệu vẫn do RLS theo role/PIC bảo vệ.
-- 2) profiles.deleted_at: khác NULL = tài khoản đã xóa. Dòng profiles được giữ lại để hồ sơ, công việc, nhật ký
--    không mất người tạo/người sửa. Edge admin-users đặt kèm active=false, khóa auth.users và đổi tên đăng nhập.
alter table public.profiles add column if not exists allowed_tabs text[];
alter table public.profiles drop constraint if exists profiles_allowed_tabs_chk;
alter table public.profiles add constraint profiles_allowed_tabs_chk
  check (allowed_tabs is null or (cardinality(allowed_tabs) <= 60 and array_to_string(allowed_tabs, ',') ~ '^[a-z_,]*$'));

alter table public.profiles add column if not exists deleted_at timestamptz;
alter table public.profiles drop constraint if exists profiles_deleted_inactive_chk;
alter table public.profiles add constraint profiles_deleted_inactive_chk
  check (deleted_at is null or not active);
