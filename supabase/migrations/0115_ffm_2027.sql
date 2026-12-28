-- 0115_ffm_2027: bố cục sheet FFM_2027.
--  - dept giữ nghĩa cũ (khối), trên sheet 2027 là cột "Unit". Thêm location (cột "Location") và sub_dept (cột "Dept" mới, ví dụ FMCG-Ops).
--  - Sheet 2027 có nhiều dòng trùng khối, vùng, kho, vị trí (tách theo Rank): line = 0, 1, 2... phân biệt các dòng đó, thêm vào khóa.
--  - ffm_import nhận thêm 3 trường trên; dữ liệu 2026 và các màn đang dùng dept không đổi.
alter table public.ffm_positions
  add column location text not null default '',
  add column sub_dept text not null default '',
  add column line     int  not null default 0 check (line >= 0);

alter table public.ffm_positions drop constraint ffm_positions_year_dept_region_site_position_key;
alter table public.ffm_positions add constraint ffm_positions_key unique (year, dept, region, site, "position", line);

create or replace function public.ffm_import(p_year int, p_positions jsonb, p_monthly jsonb, p_replace boolean)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_n int := 0;
begin
  if p_year is null or p_year < 2000 or p_year > 2100 then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'year'; end if;
  if p_positions is null or jsonb_typeof(p_positions) <> 'array' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'positions'; end if;
  if p_monthly is null or jsonb_typeof(p_monthly) <> 'array' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'monthly'; end if;

  if coalesce(p_replace, false) then
    delete from public.ffm_positions where year = p_year;
    delete from public.ffm_monthly where year = p_year;
  end if;

  insert into public.ffm_positions as f (year, dept, region, site, "position", line, location, sub_dept, pic, "rank", ap, weeks, updated_at)
  select p_year, x.dept, coalesce(x.region, ''), coalesce(x.site, ''), x."position", coalesce(x.line, 0),
         coalesce(x.location, ''), coalesce(x.sub_dept, ''), coalesce(x.pic, ''), coalesce(x."rank", ''),
         coalesce(x.ap, 0), coalesce(x.weeks, '{}'::jsonb), now()
    from jsonb_to_recordset(p_positions) as x(dept text, region text, site text, "position" text, line int, location text, sub_dept text,
                                              pic text, "rank" text, ap int, weeks jsonb)
  on conflict (year, dept, region, site, "position", line) do update
    set location = excluded.location, sub_dept = excluded.sub_dept, pic = excluded.pic, "rank" = excluded.rank, ap = excluded.ap,
        weeks = f.weeks || excluded.weeks, updated_at = now();
  get diagnostics v_n = row_count;

  insert into public.ffm_monthly as m (year, month, dept, region, ap, request, actual, ffm_rq)
  select p_year, x.month, x.dept, coalesce(x.region, ''), x.ap, x.request, x.actual, x.ffm_rq
    from jsonb_to_recordset(p_monthly) as x(month int, dept text, region text, ap numeric, request numeric, actual numeric, ffm_rq numeric)
  on conflict (year, month, dept, region) do update
    set ap = excluded.ap, request = excluded.request, actual = excluded.actual, ffm_rq = excluded.ffm_rq;

  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'FFM_IMPORT', null, '',
          jsonb_build_object('year', p_year, 'positions', v_n, 'replace', coalesce(p_replace, false)));
  return v_n;
end $$;
revoke all on function public.ffm_import(int, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.ffm_import(int, jsonb, jsonb, boolean) to authenticated, service_role;
