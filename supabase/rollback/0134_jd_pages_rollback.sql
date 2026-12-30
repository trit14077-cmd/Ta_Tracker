-- Hoàn tác 0134: xóa mọi trang tuyển dụng theo JD. Đơn ứng tuyển đã nhận không bị ảnh hưởng.
drop function if exists public.jd_public(text);
drop function if exists public.jd_page_delete(bigint);
drop function if exists public.jd_page_set_status(bigint, text);
drop function if exists public.jd_page_save(bigint, jsonb);
drop function if exists public.jd_page_get(bigint);
drop function if exists public.jd_pages_list();
drop function if exists app.jd_page_audit(public.profiles, public.jd_pages, text, text);
drop function if exists app.jd_page_own(bigint, public.profiles);
drop function if exists app.jd_position_ok(text);
drop function if exists app.require_jd_pages();
drop table if exists public.jd_pages;
