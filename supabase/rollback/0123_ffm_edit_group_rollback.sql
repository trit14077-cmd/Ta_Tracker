-- Hoàn tác 0123: trả ffm_position_save về bản 0062 (không đổi lại các dòng đã sửa).
create or replace function public.ffm_position_save(p_id bigint, p jsonb)
returns public.ffm_positions
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_row public.ffm_positions;
  v_weeks jsonb;
  v_wk text;
  v_ap numeric;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'patch'; end if;
  select * into v_row from public.ffm_positions where id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;

  if p ? 'site' then v_row.site := btrim(coalesce(p->>'site', '')); end if;
  if p ? 'position' then
    if btrim(coalesce(p->>'position', '')) = '' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'position'; end if;
    v_row."position" := btrim(p->>'position');
  end if;
  if p ? 'pic' then v_row.pic := btrim(coalesce(p->>'pic', '')); end if;
  if p ? 'rank' then v_row."rank" := btrim(coalesce(p->>'rank', '')); end if;
  if p ? 'ap' then
    if jsonb_typeof(p->'ap') <> 'number' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'ap'; end if;
    v_ap := (p->>'ap')::numeric;
    if v_ap < 0 or v_ap <> trunc(v_ap) then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'ap'; end if;
    v_row.ap := v_ap::int;
  end if;

  if p ? 'weeks' then
    if jsonb_typeof(p->'weeks') <> 'object' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'weeks'; end if;
    v_weeks := v_row.weeks;
    for v_wk in select jsonb_object_keys(p->'weeks') loop
      if jsonb_typeof(p->'weeks'->v_wk) <> 'object' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'weeks'; end if;
      v_weeks := jsonb_set(v_weeks, array[v_wk], coalesce(v_weeks->v_wk, '{}'::jsonb) || (p->'weeks'->v_wk), true);
    end loop;
    v_row.weeks := v_weeks;
  end if;

  update public.ffm_positions
     set site = v_row.site, "position" = v_row."position", pic = v_row.pic, "rank" = v_row."rank",
         ap = v_row.ap, weeks = v_row.weeks, updated_at = now()
   where id = p_id
  returning * into v_row;
  return v_row;
exception
  when unique_violation then
    raise exception 'DUPLICATE' using errcode = 'PT409', detail = 'position_exists';
end;
$$;
revoke all on function public.ffm_position_save(bigint, jsonb) from public, anon;
grant execute on function public.ffm_position_save(bigint, jsonb) to authenticated;
