alter table public.profiles drop constraint if exists profiles_deleted_inactive_chk;
alter table public.profiles drop column if exists deleted_at;
alter table public.profiles drop constraint if exists profiles_allowed_tabs_chk;
alter table public.profiles drop column if exists allowed_tabs;
