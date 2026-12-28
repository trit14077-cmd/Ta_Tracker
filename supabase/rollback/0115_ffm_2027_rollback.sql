-- Hoàn tác 0115. Dừng nếu còn dòng trùng (line > 0, số 2027): phải xóa hoặc gộp các dòng đó trước.
-- Sau đó chạy lại khối "create or replace function public.ffm_import" trong 0060_ffm_tab.sql.
do $$ begin
  if exists (select 1 from public.ffm_positions where line > 0) then raise exception 'Còn dòng ffm_positions có line > 0, chưa hoàn tác được'; end if;
end $$;
alter table public.ffm_positions drop constraint ffm_positions_key;
alter table public.ffm_positions add constraint ffm_positions_year_dept_region_site_position_key unique (year, dept, region, site, "position");
alter table public.ffm_positions drop column location, drop column sub_dept, drop column line;
