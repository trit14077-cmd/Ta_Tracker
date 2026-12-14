-- Hoàn tác 0080_dc_hub. XÓA toàn bộ hub và sổ nhân sự đã nhập.
drop function if exists public.dc_staff_undo(bigint);
drop function if exists public.dc_staff_move(jsonb);
drop function if exists public.dc_staff_add(bigint, jsonb);
drop function if exists public.dc_hub_save(jsonb);
drop function if exists app.dc_log(public.profiles, jsonb);
drop function if exists app.dc_invalid(text);
drop table if exists public.dc_staff;
drop table if exists public.dc_hubs;
