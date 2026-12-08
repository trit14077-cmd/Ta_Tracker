-- Hoàn tác 0074_feedback.sql: xóa toàn bộ phản hồi / góp ý đã gửi. Hồ sơ ứng viên không đổi.
drop function if exists public.feedback_update(bigint, text, text);
drop function if exists public.feedback_list_all();
drop function if exists public.feedback_list_mine();
drop function if exists public.feedback_submit(text, text, text, text, text);
drop table if exists public.feedback_reports;
