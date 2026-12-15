-- Hoàn tác 0083: bỏ cột allowed_tabs. Các khóa ngoại ON DELETE SET NULL giữ nguyên (vô hại).
alter table public.profiles drop constraint if exists profiles_allowed_tabs_chk;
alter table public.profiles drop column if exists allowed_tabs;
