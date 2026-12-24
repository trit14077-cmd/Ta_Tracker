-- Hoàn tác 0107. Thông tin ứng viên đã gửi vẫn còn trong hr_info; chỉ mất các link đang chờ.
drop function if exists public.hr_link_submit(text, jsonb, text);
drop function if exists public.hr_link_open(text);
drop function if exists public.hr_link_create(uuid, bigint, text, int);
drop table if exists public.hr_form_links;
