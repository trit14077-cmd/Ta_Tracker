-- 0076_ffm_monthly_dc: RPV2 theo từng DC (kho). Nửa dưới tab rpv2 có số theo tháng của từng DC, nhóm theo Dept và vùng.
--  - Bảng ffm_monthly_dc: AP, request, actual, FFM/RQ theo tháng × dept × vùng × DC.
--  - Nhập: ffm_monthly_dc_import (chỉ admin), gọi ngay sau ffm_import khi dán tab rpv2.
--  - Quyền: mọi tài khoản đăng nhập đều đọc được, chỉ admin ghi.
create table public.ffm_monthly_dc (
  year    int not null,
  month   int not null check (month between 1 and 12),
  dept    text not null,
  region  text not null default '',
  dc      text not null check (length(btrim(dc)) > 0),
  ap      numeric,
  request numeric,
  actual  numeric,
  ffm_rq  numeric,
  primary key (year, month, dept, region, dc)
);

alter table public.ffm_monthly_dc enable row level security;
create policy ffm_monthly_dc_read on public.ffm_monthly_dc for select to authenticated using (true);
revoke all on public.ffm_monthly_dc from anon, authenticated;
grant select on public.ffm_monthly_dc to authenticated;
grant all on public.ffm_monthly_dc to service_role;

-- p_rows: [{month, dept, region, dc, ap, request, actual, ffm_rq}]. p_replace = true: xóa số theo DC của năm đó rồi nạp lại.
create or replace function public.ffm_monthly_dc_import(p_year int, p_rows jsonb, p_replace boolean)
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
    delete from public.ffm_monthly_dc where year = p_year;
  end if;

  insert into public.ffm_monthly_dc as m (year, month, dept, region, dc, ap, request, actual, ffm_rq)
  select p_year, x.month, x.dept, coalesce(x.region, ''), x.dc, x.ap, x.request, x.actual, x.ffm_rq
    from jsonb_to_recordset(p_rows) as x(month int, dept text, region text, dc text, ap numeric, request numeric, actual numeric, ffm_rq numeric)
  on conflict (year, month, dept, region, dc) do update
    set ap = excluded.ap, request = excluded.request, actual = excluded.actual, ffm_rq = excluded.ffm_rq;
  get diagnostics v_n = row_count;

  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'FFM_IMPORT', null, '',
          jsonb_build_object('year', p_year, 'monthly_dc', v_n, 'replace', coalesce(p_replace, false)));
  return v_n;
end $$;

revoke all on function public.ffm_monthly_dc_import(int, jsonb, boolean) from public, anon;
grant execute on function public.ffm_monthly_dc_import(int, jsonb, boolean) to authenticated, service_role;
