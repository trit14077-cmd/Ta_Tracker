-- Hoàn tác 0071_record_views.sql: xóa lịch sử lượt mở hồ sơ. Hồ sơ ứng viên không đổi.
drop function if exists public.record_view_list(bigint, int);
drop function if exists public.record_view_log(bigint);
drop table if exists public.record_views;
