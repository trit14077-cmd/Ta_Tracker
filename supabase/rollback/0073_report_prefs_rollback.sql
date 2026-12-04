-- Hoàn tác 0073_report_prefs.sql: bỏ cột report (mất lựa chọn chỉ số báo cáo của mọi người, các cột khác giữ nguyên).
alter table public.user_preferences drop constraint if exists user_preferences_report_chk;
alter table public.user_preferences drop column if exists report;
