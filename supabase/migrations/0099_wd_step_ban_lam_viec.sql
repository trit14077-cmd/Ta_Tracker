-- Bước WD có trong drop-list tab Follow WD của Sheet mà web còn thiếu.
insert into public.dropdown_options (list_key, value, active, sort_order)
select 'wd_step', 'Nhiệm vụ cần làm: Chuẩn bị bàn làm việc và tủ cá nhân', true,
       coalesce((select max(sort_order) + 1 from public.dropdown_options where list_key = 'wd_step'), 0)
 where not exists (select 1 from public.dropdown_options
                    where list_key = 'wd_step' and value = 'Nhiệm vụ cần làm: Chuẩn bị bàn làm việc và tủ cá nhân');
