-- Rollback 0068_brief_ai.sql: bỏ bảng brief_ai_logs (MẤT nhật ký gọi AI) và cài đặt 'brief_ai'.
-- Chạy trong SQL Editor (1 lần). Nhớ tắt / xóa Edge Function brief-ai trước.

begin;
drop table if exists public.brief_ai_logs;
delete from public.app_settings where key = 'brief_ai';
commit;
