-- Gỡ 0095. Xóa luôn cấu hình chia và các dòng giao tay đã nhập.
drop function if exists public.ta_split_set(int, int, text, text, jsonb);
drop function if exists public.ta_split_actuals(date, date);
drop table if exists public.ta_split_manual;
drop table if exists public.ta_split_settings;
