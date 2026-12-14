-- 0077_ffm_weekly_dc: số theo tuần của Cool Chain và Head Office. Hai khối này không có trong tab FFM, chỉ gõ tay ở tab FFM_summary.
--  - Bảng ffm_weekly_dc: AP, request, actual, OB, churn theo tuần × dept × vùng × DC.
--  - Nhập: ffm_weekly_dc_import (chỉ admin), gọi khi dán tab FFM_summary.
--  - Quyền: mọi tài khoản đăng nhập đều đọc được, chỉ admin ghi.
create table public.ffm_weekly_dc (
  year    int not null,
  week    int not null check (week between 1 and 53),
  dept    text not null,
  region  text not null default '',
  dc      text not null check (length(btrim(dc)) > 0),
  ord     int not null default 0,
  ap      numeric,
  request numeric,
  actual  numeric,
  ob      numeric,
  churn   numeric,
  primary key (year, week, dept, region, dc)
);

alter table public.ffm_weekly_dc enable row level security;
create policy ffm_weekly_dc_read on public.ffm_weekly_dc for select to authenticated using (true);
revoke all on public.ffm_weekly_dc from anon, authenticated;
grant select on public.ffm_weekly_dc to authenticated;
grant all on public.ffm_weekly_dc to service_role;

-- p_rows: [{week, dept, region, dc, ord, ap, request, actual, ob, churn}]. p_replace = true: xóa số của năm đó trong bảng này rồi nạp lại.
create or replace function public.ffm_weekly_dc_import(p_year int, p_rows jsonb, p_replace boolean)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_n int := 0;
begin
  if p_year is null or p_year < 2000 or p_year > 2100 then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'year'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'rows'; end if;

  if coalesce(p_replace, false) then
    delete from public.ffm_weekly_dc where year = p_year;
  end if;

  insert into public.ffm_weekly_dc as w (year, week, dept, region, dc, ord, ap, request, actual, ob, churn)
  select p_year, x.week, x.dept, coalesce(x.region, ''), x.dc, coalesce(x.ord, 0), x.ap, x.request, x.actual, x.ob, x.churn
    from jsonb_to_recordset(p_rows) as x(week int, dept text, region text, dc text, ord int, ap numeric, request numeric, actual numeric, ob numeric, churn numeric)
  on conflict (year, week, dept, region, dc) do update
    set ord = excluded.ord, ap = excluded.ap, request = excluded.request, actual = excluded.actual, ob = excluded.ob, churn = excluded.churn;
  get diagnostics v_n = row_count;

  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'FFM_IMPORT', null, '',
          jsonb_build_object('year', p_year, 'weekly_dc', v_n, 'replace', coalesce(p_replace, false)));
  return v_n;
end $$;

revoke all on function public.ffm_weekly_dc_import(int, jsonb, boolean) from public, anon;
grant execute on function public.ffm_weekly_dc_import(int, jsonb, boolean) to authenticated, service_role;
