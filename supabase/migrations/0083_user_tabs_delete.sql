-- 0083_user_tabs_delete: Admin gắn tab được xem cho từng tài khoản + xóa được tài khoản.
-- 1) profiles.allowed_tabs: NULL = thấy mọi tab như trước; mảng = chỉ các tab trong mảng (Admin luôn thấy hết).
--    Chỉ ẩn trên giao diện; dữ liệu vẫn do RLS theo role/PIC bảo vệ.
-- 2) Xóa tài khoản: nhiều bảng có cột "ai tạo/ai sửa" trỏ về profiles(id) không có ON DELETE nên chặn xóa.
--    Các cột cho phép NULL được đổi sang ON DELETE SET NULL (tên người đã nằm ở cột *_username / audit_logs.actor_username).
--    Cột NOT NULL (ví dụ chủ yêu cầu ghế) vẫn chặn xóa: Edge admin-users báo "hãy Khóa thay vì xóa".
alter table public.profiles add column if not exists allowed_tabs text[];
alter table public.profiles drop constraint if exists profiles_allowed_tabs_chk;
alter table public.profiles add constraint profiles_allowed_tabs_chk
  check (allowed_tabs is null or (cardinality(allowed_tabs) <= 60 and array_to_string(allowed_tabs, ',') ~ '^[a-z_,]*$'));

do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname, a.attname as col, c.confupdtype
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'public.profiles'::regclass
       and array_length(c.conkey, 1) = 1 and c.confdeltype = 'a' and not a.attnotnull
       and c.conrelid <> 'public.profiles'::regclass
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format('alter table %s add constraint %I foreign key (%I) references public.profiles(id) on delete set null', r.tbl, r.conname, r.col);
  end loop;
end $$;
