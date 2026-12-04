-- Hoàn tác 0072_hr_profiles.sql: chỉ xóa hàm đọc, không đổi dữ liệu.
drop function if exists public.hr_profile_list(text[]);
