-- Gỡ chức năng xóa dòng FFM. Dòng đã xóa vẫn nằm trong audit_logs (changes->'row').
drop function if exists public.ffm_position_delete(bigint, text, text);
