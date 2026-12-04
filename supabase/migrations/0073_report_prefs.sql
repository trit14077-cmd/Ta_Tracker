-- 0073_report_prefs.sql – Task "Cho mỗi người tự chọn những chỉ số muốn xem trong báo cáo".
-- user_preferences.report = {"hidden": ["att", "loss", ...]}: danh sách thẻ / khối BỊ ẨN trên màn Báo cáo, theo tài khoản
-- (đổi máy vẫn còn). Lưu mục bị ẩn để chỉ số thêm sau này mặc định vẫn hiện. Danh sách id hợp lệ ở shared/reportPrefs.ts.
-- Ghi qua PostgREST như cột hiển thị / bộ lọc riêng (RLS up_own của 0005: chỉ dòng của mình). Không đổi dữ liệu cũ.
-- Hoàn tác: supabase/rollback/0073_report_prefs_rollback.sql.

alter table public.user_preferences
  add column if not exists report jsonb not null default '{"hidden":[]}'::jsonb;

alter table public.user_preferences drop constraint if exists user_preferences_report_chk;
alter table public.user_preferences add constraint user_preferences_report_chk check (
  jsonb_typeof(report) = 'object'
  and jsonb_typeof(coalesce(report -> 'hidden', '[]'::jsonb)) = 'array'
  and jsonb_array_length(coalesce(report -> 'hidden', '[]'::jsonb)) <= 50
  and pg_column_size(report) <= 4096
);
