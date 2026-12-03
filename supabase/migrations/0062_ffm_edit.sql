-- 0062_ffm_edit (tab FFM): admin sửa trực tiếp số liệu trên app.
--  - ffm_position_save(id, patch): sửa thông tin vị trí (site, position, pic, rank, ap) và số liệu theo tuần.
--    patch.weeks = {"<tuần>": {"<trường>": giá trị | null}}; chỉ ghi các trường có trong patch (gộp theo từng tuần).
--  - ffm_monthly_save(year, month, dept, region, patch): sửa AP và FFM/RQ theo tháng (tab RPV2).
--  - Quyền: chỉ admin (app.require_admin). Không sửa dept/region (là khóa nhóm tổng hợp).
--  - Import lại từ sheet (ffm_import, chế độ xóa cũ) sẽ ghi đè các số đã sửa trên app.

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

create or replace function public.ffm_monthly_save(p_year int, p_month int, p_dept text, p_region text, p jsonb)
returns public.ffm_monthly
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_row public.ffm_monthly;
  v_region text := coalesce(p_region, '');
begin
  if p_year is null or p_year < 2000 or p_year > 2100 then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'year'; end if;
  if p_month is null or p_month < 1 or p_month > 12 then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'month'; end if;
  if btrim(coalesce(p_dept, '')) = '' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'dept'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'patch'; end if;
  if (p ? 'ap' and jsonb_typeof(p->'ap') not in ('number', 'null'))
     or (p ? 'ffm_rq' and jsonb_typeof(p->'ffm_rq') not in ('number', 'null')) then
    raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'value';
  end if;

  insert into public.ffm_monthly as m (year, month, dept, region, ap, ffm_rq)
  values (p_year, p_month, p_dept, v_region,
          case when p ? 'ap' then (p->>'ap')::numeric end,
          case when p ? 'ffm_rq' then (p->>'ffm_rq')::numeric end)
  on conflict (year, month, dept, region) do update
     set ap = case when p ? 'ap' then (p->>'ap')::numeric else m.ap end,
         ffm_rq = case when p ? 'ffm_rq' then (p->>'ffm_rq')::numeric else m.ffm_rq end
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.ffm_position_save(bigint, jsonb) from public, anon;
grant execute on function public.ffm_position_save(bigint, jsonb) to authenticated;
revoke all on function public.ffm_monthly_save(int, int, text, text, jsonb) from public, anon;
grant execute on function public.ffm_monthly_save(int, int, text, text, jsonb) to authenticated;
