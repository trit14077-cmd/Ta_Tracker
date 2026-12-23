-- Hoàn tác 0102: TA không tự đăng ký onsite được nữa. Ngày đã đăng ký vẫn giữ trong bonus_onsite_days.
drop function if exists public.bonus_onsite_register(text, date[]);
