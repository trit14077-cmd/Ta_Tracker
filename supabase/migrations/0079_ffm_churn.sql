-- 0079_ffm_churn: tab Attrition – số theo tháng của từng DC (đầu kỳ, cuối kỳ, OB, Churn), dán từ tab "Rpv2(1)".
--  - Nhập: ffm_churn_import (chỉ admin), thay toàn bộ số của năm đó vì Sheet là nguồn.
--  - Quyền: mọi tài khoản đăng nhập đều đọc được, chỉ admin ghi.
create table public.ffm_churn (
  year         int not null,
  month        int not null check (month between 1 and 12),
  dept         text not null,
  region       text not null default '',
  dc           text not null,
  ord          int not null default 0,
  actual_begin numeric not null default 0,
  actual_end   numeric not null default 0,
  ob           numeric not null default 0,
  churn        numeric not null default 0,
  primary key (year, month, dept, region, dc)
);

alter table public.ffm_churn enable row level security;
create policy ffm_churn_read on public.ffm_churn for select to authenticated using (true);
revoke all on public.ffm_churn from anon, authenticated;
grant select on public.ffm_churn to authenticated;
grant all on public.ffm_churn to service_role;

-- p_rows: [{month, dept, region, dc, ord, actual_begin, actual_end, ob, churn}]
create or replace function public.ffm_churn_import(p_year int, p_rows jsonb)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_n int := 0;
begin
  if p_year is null or p_year < 2000 or p_year > 2100 then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'year'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'rows';
  end if;

  delete from public.ffm_churn where year = p_year;
  insert into public.ffm_churn (year, month, dept, region, dc, ord, actual_begin, actual_end, ob, churn)
  select p_year, x.month, x.dept, coalesce(x.region, ''), x.dc, coalesce(x.ord, 0),
         coalesce(x.actual_begin, 0), coalesce(x.actual_end, 0), coalesce(x.ob, 0), coalesce(x.churn, 0)
    from jsonb_to_recordset(p_rows) as x(month int, dept text, region text, dc text, ord int,
         actual_begin numeric, actual_end numeric, ob numeric, churn numeric);
  get diagnostics v_n = row_count;

  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'FFM_IMPORT', null, '', jsonb_build_object('year', p_year, 'churn', v_n));
  return v_n;
end $$;

revoke all on function public.ffm_churn_import(int, jsonb) from public, anon;
grant execute on function public.ffm_churn_import(int, jsonb) to authenticated, service_role;
