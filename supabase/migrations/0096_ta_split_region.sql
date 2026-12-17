-- 0096_ta_split_region.sql – Quyền chia target theo miền: ta_split_settings.data.splitters = [{username, region}].
-- Người có tên trong danh sách chia tay được mọi kho · vị trí thuộc miền đó trên FFM. Danh sách do admin sửa (RLS 0095).
-- Hoàn tác: supabase/rollback/0096_ta_split_region_rollback.sql.
create or replace function app.ta_split_in_region(p_year int, p_site text, p_position text) returns boolean
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select btrim(x ->> 'region') as region
      from public.ta_split_settings s, jsonb_array_elements(coalesce(s.data -> 'splitters', '[]')) x
     where lower(btrim(x ->> 'username')) = lower(app.username(auth.uid())) and app.username(auth.uid()) <> ''
  ), rows_of as (
    select btrim(f.region) as region, btrim(f."position") = btrim(p_position) as exact
      from public.ffm_positions f
     where f.year = p_year and btrim(f.site) = btrim(p_site)
  ), target as (
    -- kho · vị trí chưa có trên FFM thì xét theo miền của kho
    select distinct region from rows_of
     where exact or not exists (select 1 from rows_of where exact)
  )
  select exists (select 1 from target) and not exists (select 1 from target where region not in (select region from mine))
$$;
revoke all on function app.ta_split_in_region(int, text, text) from public, anon, authenticated;

create or replace function public.ta_split_set(p_year int, p_week int, p_site text, p_position text, p_rows jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'ta_split_set: p_rows must be an array' using errcode = '22023';
  end if;
  if not app.ta_split_in_region(p_year, p_site, p_position) and (exists (
    select 1 from (
      select m.pic from public.ta_split_manual m
       where m.year = p_year and m.week = p_week and m.site = btrim(p_site) and m."position" = btrim(p_position)
      union select btrim(x ->> 'pic') from jsonb_array_elements(p_rows) x
      union select f.pic from public.ffm_positions f
       where f.year = p_year and btrim(f.site) = btrim(p_site) and btrim(f."position") = btrim(p_position) and btrim(f.pic) <> ''
    ) who
    where not coalesce(public.can_edit_target(who.pic), false) and who.pic <> ''
  ) or not (app.is_admin() or exists (select 1 from public.pic_delegations d where d.manager_pic = app.my_pic()))) then
    raise exception 'ta_split_set: forbidden' using errcode = '42501';
  end if;

  delete from public.ta_split_manual m
   where m.year = p_year and m.week = p_week and m.site = btrim(p_site) and m."position" = btrim(p_position);
  insert into public.ta_split_manual (year, week, site, "position", pic, value, updated_by)
    select p_year, p_week, btrim(p_site), btrim(p_position), btrim(x ->> 'pic'), (x ->> 'value')::int, auth.uid()
      from jsonb_array_elements(p_rows) x;
end $$;

-- Miền Bắc: thangnq. Chỉ thêm khi cấu hình chưa có danh sách này.
update public.ta_split_settings
   set data = data || '{"splitters": [{"username": "thangnq", "region": "Miền Bắc"}]}'::jsonb, updated_at = now()
 where id = 1 and not data ? 'splitters';
