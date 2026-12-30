-- Gỡ 0130. LƯU Ý: xóa bảng attrition_cases là mất toàn bộ danh sách đã upload.
drop function if exists public.attrition_month_counts(int);
drop function if exists public.attrition_set(bigint, text, text);
drop function if exists public.attrition_merge(jsonb, jsonb);
drop table if exists public.attrition_cases;
drop function if exists app.can_view_attrition();
