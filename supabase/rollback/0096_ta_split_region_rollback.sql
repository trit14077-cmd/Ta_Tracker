-- Gỡ 0096: trả ta_split_set về bản 0095, bỏ danh sách người chia theo miền.
create or replace function public.ta_split_set(p_year int, p_week int, p_site text, p_position text, p_rows jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'ta_split_set: p_rows must be an array' using errcode = '22023';
  end if;
  if exists (
    select 1 from (
      select m.pic from public.ta_split_manual m
       where m.year = p_year and m.week = p_week and m.site = btrim(p_site) and m."position" = btrim(p_position)
      union select btrim(x ->> 'pic') from jsonb_array_elements(p_rows) x
      union select f.pic from public.ffm_positions f
       where f.year = p_year and btrim(f.site) = btrim(p_site) and btrim(f."position") = btrim(p_position) and btrim(f.pic) <> ''
      union select '' where jsonb_array_length(p_rows) = 0
    ) who
    where not coalesce(public.can_edit_target(who.pic), false) and who.pic <> ''
  ) or not (app.is_admin() or exists (select 1 from public.pic_delegations d where d.manager_pic = app.my_pic())) then
    raise exception 'ta_split_set: forbidden' using errcode = '42501';
  end if;

  delete from public.ta_split_manual m
   where m.year = p_year and m.week = p_week and m.site = btrim(p_site) and m."position" = btrim(p_position);
  insert into public.ta_split_manual (year, week, site, "position", pic, value, updated_by)
    select p_year, p_week, btrim(p_site), btrim(p_position), btrim(x ->> 'pic'), (x ->> 'value')::int, auth.uid()
      from jsonb_array_elements(p_rows) x;
end $$;
drop function if exists app.ta_split_in_region(int, text, text);
update public.ta_split_settings set data = data - 'splitters' where id = 1;
