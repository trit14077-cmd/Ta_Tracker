-- Rollback 0088: trả dc_hub_view về bản 0082, bỏ cấu hình mục được xem.
drop trigger if exists dc_requests_tab_guard on public.dc_requests;
drop function if exists app.dc_requests_tab_guard();
drop function if exists public.dc_hub_set_tabs(bigint, text[]);
drop function public.dc_hub_view();
alter function app.dc_hub_view_all() set schema public;
alter function public.dc_hub_view_all() rename to dc_hub_view;
grant execute on function public.dc_hub_view() to dc_viewer;
alter table public.dc_hubs drop column hidden_tabs;
notify pgrst, 'reload schema';
