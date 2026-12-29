-- Gỡ chức năng thêm dòng FFM. Các dòng đã thêm vẫn giữ nguyên.
drop function if exists public.ffm_position_add(int, jsonb);
