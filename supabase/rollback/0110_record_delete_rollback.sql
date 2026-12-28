-- Hoàn tác 0110: gỡ chức năng xóa hẳn. Hồ sơ đã xóa không khôi phục được bằng file này (dùng bản sao lưu).
drop function if exists public.record_delete(bigint, text);
