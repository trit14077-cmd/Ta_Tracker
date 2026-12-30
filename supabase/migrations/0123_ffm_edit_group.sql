-- 0123_ffm_edit_group: admin sửa được Region, Location, Unit (dept), Dept (sub_dept) của một dòng FFM ngay trên bảng (yêu cầu 29/12/2026).
-- Thay ffm_position_save của 0062, các trường cũ giữ nguyên cách ghi. Không đổi dữ liệu khi áp.
-- Hoàn tác: supabase/rollback/0123_ffm_edit_group_rollback.sql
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
  v_old public.ffm_positions;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'patch'; end if;
  select * into v_row from public.ffm_positions where id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;

  v_old := v_row;

  if p ? 'region' then
    if btrim(coalesce(p->>'region', '')) not in ('Miền Bắc', 'Miền Nam', 'Miền Trung') then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'region'; end if;
    v_row.region := btrim(p->>'region');
  end if;
  if p ? 'dept' then
    if btrim(coalesce(p->>'dept', '')) = '' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'dept'; end if;
    v_row.dept := btrim(p->>'dept');
  end if;
  if p ? 'location' then v_row.location := btrim(coalesce(p->>'location', '')); end if;
  if p ? 'sub_dept' then v_row.sub_dept := btrim(coalesce(p->>'sub_dept', '')); end if;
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

  if (v_row.dept, v_row.region) is distinct from (v_old.dept, v_old.region) then
    -- Ca thuyên chuyển ghi theo khối, vùng, kho, vị trí: dòng cuối cùng của khóa đó thì không cho đổi, tránh ca mồ côi.
    if exists (select 1 from public.ffm_transfers t where t.year = v_old.year
         and ((t.from_dept = v_old.dept and t.from_region = v_old.region and t.from_site = v_old.site and t.from_position = v_old."position")
           or (t.to_dept = v_old.dept and t.to_region = v_old.region and t.to_site = v_old.site and t.to_position = v_old."position")))
       and not exists (select 1 from public.ffm_positions o where o.id <> p_id and o.year = v_old.year
         and o.dept = v_old.dept and o.region = v_old.region and o.site = v_old.site and o."position" = v_old."position") then
      raise exception 'IN_USE' using errcode = 'PT409', detail = 'has_transfers';
    end if;
    -- Nơi mới đã có dòng cùng kho, vị trí nhưng khác Rank hoặc Dept: lấy số line kế tiếp. Giống hẳn thì báo trùng.
    if exists (select 1 from public.ffm_positions o where o.id <> p_id and o.year = v_row.year and o.dept = v_row.dept and o.region = v_row.region
         and o.site = v_row.site and o."position" = v_row."position" and o."rank" = v_row."rank" and o.sub_dept = v_row.sub_dept) then
      raise exception 'DUPLICATE' using errcode = 'PT409', detail = 'position_exists';
    end if;
    select coalesce(max(o.line) + 1, 0) into v_row.line from public.ffm_positions o where o.id <> p_id and o.year = v_row.year
       and o.dept = v_row.dept and o.region = v_row.region and o.site = v_row.site and o."position" = v_row."position";
  end if;

  update public.ffm_positions
     set region = v_row.region, location = v_row.location, dept = v_row.dept, sub_dept = v_row.sub_dept, line = v_row.line,
         site = v_row.site, "position" = v_row."position", pic = v_row.pic, "rank" = v_row."rank",
         ap = v_row.ap, weeks = v_row.weeks, updated_at = now()
   where id = p_id
  returning * into v_row;
  if (v_row.region, v_row.location, v_row.dept, v_row.sub_dept) is distinct from (v_old.region, v_old.location, v_old.dept, v_old.sub_dept) then
    insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
    values (v_actor.id, v_actor.username, v_actor.role, 'FFM_EDIT', null, '', jsonb_build_object('position_group', p_id, 'year', v_row.year,
      'truoc', jsonb_build_array(v_old.region, v_old.location, v_old.dept, v_old.sub_dept),
      'sau', jsonb_build_array(v_row.region, v_row.location, v_row.dept, v_row.sub_dept)));
  end if;
  return v_row;
exception
  when unique_violation then
    raise exception 'DUPLICATE' using errcode = 'PT409', detail = 'position_exists';
end;
$$;
revoke all on function public.ffm_position_save(bigint, jsonb) from public, anon;
grant execute on function public.ffm_position_save(bigint, jsonb) to authenticated;
