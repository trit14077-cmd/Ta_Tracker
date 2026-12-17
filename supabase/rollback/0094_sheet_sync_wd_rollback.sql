-- Gỡ 0094. Không xóa dữ liệu đã điền (mỗi lần ghi có dòng audit_logs actor system / IMPORT).
drop function if exists public.sheet_sync_wd(jsonb, boolean);
drop table if exists public.sheet_sync_wd;
