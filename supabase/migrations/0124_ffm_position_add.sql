-- 0124_ffm_position_add: admin thêm một dòng vị trí ngay trên bảng FFM (yêu cầu 29/12/2026).
-- ffm_position_add(năm, dòng): dòng mới có sẵn mọi tuần đang có của năm với số 0, để nhập một tuần thì các tuần sau tự tính theo.
-- Giống hẳn một dòng đang có (Unit, Dept, Region, Site, Position, Rank; không phân biệt hoa thường) thì báo trùng. Không đổi dữ liệu khi áp.
-- Hoàn tác: supabase/rollback/0124_ffm_position_add_rollback.sql
create or replace function public.ffm_position_add(p_year int, p jsonb)
returns public.ffm_positions
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_row public.ffm_positions;
  v_dept text := btrim(coalesce(p->>'dept', ''));
  v_sub text := btrim(coalesce(p->>'sub_dept', ''));
  v_region text := btrim(coalesce(p->>'region', ''));
  v_site text := btrim(coalesce(p->>'site', ''));
  v_pos text := btrim(coalesce(p->>'position', ''));
  v_rank text := btrim(coalesce(p->>'rank', ''));
  v_ap numeric := 0;
  v_line int;
  v_weeks jsonb;
begin
  if p_year is null or p_year < 2027 or p_year > 2100 then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'year'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'row'; end if;
  if v_dept = '' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'dept'; end if;
  if v_region not in ('Miền Bắc', 'Miền Nam', 'Miền Trung') then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'region'; end if;
  if v_site = '' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'site'; end if;
  if v_pos = '' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'position'; end if;
  if p ? 'ap' then
    if jsonb_typeof(p->'ap') <> 'number' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'ap'; end if;
    v_ap := (p->>'ap')::numeric;
    if v_ap < 0 or v_ap <> trunc(v_ap) or v_ap > 100000 then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'ap'; end if;
  end if;

  if exists (select 1 from public.ffm_positions o where o.year = p_year and lower(o.dept) = lower(v_dept) and lower(o.sub_dept) = lower(v_sub)
       and o.region = v_region and lower(o.site) = lower(v_site) and lower(o."position") = lower(v_pos) and lower(o."rank") = lower(v_rank)) then
    raise exception 'DUPLICATE' using errcode = 'PT409', detail = 'position_exists';
  end if;
  select coalesce(max(o.line) + 1, 0) into v_line from public.ffm_positions o
   where o.year = p_year and o.dept = v_dept and o.region = v_region and o.site = v_site and o."position" = v_pos;
  -- Tuần "0" là tuần 53 của năm trước: không so với AP năm nay.
  select coalesce(jsonb_object_agg(w, jsonb_build_object('actual_begin', 0, 'actual_end', 0, 'gap', 0, 'ffm_rq', 1, 'gap_needs', 0)
           || case when w = '0' then '{}'::jsonb else jsonb_build_object('ffm_ap', case when v_ap = 0 then 1 else 0 end) end), '{}'::jsonb)
    into v_weeks from (select distinct jsonb_object_keys(o.weeks) as w from public.ffm_positions o where o.year = p_year) k;

  insert into public.ffm_positions (year, dept, region, site, "position", line, location, sub_dept, pic, "rank", ap, weeks)
  values (p_year, v_dept, v_region, v_site, v_pos, v_line, btrim(coalesce(p->>'location', '')), v_sub, btrim(coalesce(p->>'pic', '')), v_rank, v_ap::int, v_weeks)
  returning * into v_row;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'FFM_EDIT', null, '',
          jsonb_build_object('position_add', v_row.id, 'year', p_year, 'row', to_jsonb(v_row) - 'weeks'));
  return v_row;
exception
  when unique_violation then
    raise exception 'DUPLICATE' using errcode = 'PT409', detail = 'position_exists';
end $$;
revoke all on function public.ffm_position_add(int, jsonb) from public, anon;
grant execute on function public.ffm_position_add(int, jsonb) to authenticated, service_role;
