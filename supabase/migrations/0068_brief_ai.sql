-- 0068_brief_ai.sql – Task 31: AI (Gemini, gói miễn phí) viết brief ứng viên gửi Hiring Manager từ CV.
--
-- Edge Function `brief-ai` gọi Gemini bằng secret GEMINI_API_KEY (chỉ nằm trong Supabase secrets, không có trong code).
-- Chỉ gửi chữ CV ĐÃ CHE thông tin cá nhân + nhận xét TA + đoạn mẫu. Không lưu nội dung đã gửi / nhận.
--   app_settings 'brief_ai' : {enabled, daily_limit (mặc định 20 lượt / TA / ngày giờ VN), model, template}
--                             template trống = đoạn mẫu mặc định trong shared/briefAi.ts. Admin sửa ở trang Drop-list.
--   brief_ai_logs           : mỗi lần gọi Gemini 1 dòng (ai, lúc nào, hồ sơ nào, bao nhiêu ký tự, thành công / mã lỗi).
--                             Dùng để đếm lượt còn lại; chỉ Admin đọc; chỉ service role ghi.
-- Rollback: supabase/rollback/0068_brief_ai_rollback.sql

insert into public.app_settings (key, value, sensitive) values
  ('brief_ai', '{"enabled":true,"daily_limit":20,"model":"gemini-flash-latest"}'::jsonb, false)
on conflict (key) do nothing;

create table public.brief_ai_logs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  day date not null,                                   -- ngày theo giờ Việt Nam (UTC+7)
  actor_id uuid not null references public.profiles(id) on delete cascade,
  actor_username text not null default '',
  record_id bigint,
  model text not null default '',
  chars_sent int not null default 0,
  ok boolean,                                          -- null: đang gọi
  error_code text not null default ''
);
create index brief_ai_logs_actor_day_idx on public.brief_ai_logs (actor_id, day);
create index brief_ai_logs_at_idx on public.brief_ai_logs (at desc);

alter table public.brief_ai_logs enable row level security;
revoke all on public.brief_ai_logs from anon, authenticated;
grant select on public.brief_ai_logs to authenticated;
create policy brief_ai_logs_admin_read on public.brief_ai_logs for select to authenticated using ((select app.is_admin()));
grant select, insert, update, delete on public.brief_ai_logs to service_role;
grant usage, select on all sequences in schema public to service_role;
