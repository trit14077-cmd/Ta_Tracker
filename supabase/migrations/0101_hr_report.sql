-- Báo cáo HR (port tab "Báo cáo HR" của Dashboard Apps Script) – chỉ admin.
--  * hr_attrition_counts: số người nghỉ đã ĐẾM SẴN theo kho × tháng × loại (tự nguyện / công ty cho nghỉ, khối).
--    Admin dán tab Attrition, trình duyệt đếm rồi chỉ gửi số đếm: không lưu tên, mã, lý do của từng người.
--  * hr_costs: chi phí tuyển theo tháng (tab Cost): channel cost, số OB của chi phí đó, ngân sách đề xuất.
--  * hr_report_notes: Root cause / Action plan / Support needed theo tuần × khối.
-- %TOR tính từ ffm_churn (0079); tách loại dùng hr_attrition_counts.

create table public.hr_attrition_counts (
  year    int not null check (year between 2000 and 2100),
  month   int not null check (month between 1 and 12),
  site    text not null default '',       -- cột "Nhóm" của tab Attrition (tên kho / DC)
  invol   boolean not null,               -- true = công ty cho nghỉ
  blue    boolean not null,               -- true = khối lao động trực tiếp (Rank 6)
  n       int not null check (n > 0),
  primary key (year, month, site, invol, blue)
);

create table public.hr_costs (
  year    int not null check (year between 2000 and 2100),
  month   int not null check (month between 1 and 12),
  cost    numeric not null default 0,
  ob      numeric not null default 0,
  budget  numeric,
  primary key (year, month)
);

create table public.hr_report_notes (
  key         text primary key check (key ~ '^\d{4}-W\d{1,2}\|.+$'),   -- "2026-W51|Ambient FMCG"
  root_cause  text not null default '' check (length(root_cause) <= 4000),
  action_plan text not null default '' check (length(action_plan) <= 4000),
  support     text not null default '' check (length(support) <= 4000),
  updated_by  uuid references public.profiles(id) on delete set null,
  updated_at  timestamptz not null default now()
);

alter table public.hr_attrition_counts enable row level security;
alter table public.hr_costs enable row level security;
alter table public.hr_report_notes enable row level security;
create policy hr_attrition_counts_read on public.hr_attrition_counts for select to authenticated using (app.is_admin());
create policy hr_costs_read on public.hr_costs for select to authenticated using (app.is_admin());
create policy hr_report_notes_read on public.hr_report_notes for select to authenticated using (app.is_admin());
revoke all on public.hr_attrition_counts, public.hr_costs, public.hr_report_notes from anon, authenticated;
grant select on public.hr_attrition_counts, public.hr_costs, public.hr_report_notes to authenticated;
grant all on public.hr_attrition_counts, public.hr_costs, public.hr_report_notes to service_role;

-- p_rows: [{month, site, invol, blue, n}] – thay toàn bộ số của năm p_year.
create or replace function public.hr_attrition_import(p_year int, p_rows jsonb)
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
  delete from public.hr_attrition_counts where year = p_year;
  insert into public.hr_attrition_counts (year, month, site, invol, blue, n)
  select p_year, x.month, coalesce(btrim(x.site), ''), coalesce(x.invol, false), coalesce(x.blue, false), sum(x.n)::int
    from jsonb_to_recordset(p_rows) as x(month int, site text, invol boolean, blue boolean, n int)
   where x.n > 0
   group by 2, 3, 4, 5;
  get diagnostics v_n = row_count;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'HR_REPORT_IMPORT', null, '', jsonb_build_object('year', p_year, 'attrition', v_n));
  return v_n;
end $$;

-- p_rows: [{month, cost, ob, budget}] – thay toàn bộ số của năm p_year.
create or replace function public.hr_cost_import(p_year int, p_rows jsonb)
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
  delete from public.hr_costs where year = p_year;
  insert into public.hr_costs (year, month, cost, ob, budget)
  select p_year, x.month, coalesce(x.cost, 0), coalesce(x.ob, 0), x.budget
    from jsonb_to_recordset(p_rows) as x(month int, cost numeric, ob numeric, budget numeric);
  get diagnostics v_n = row_count;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'HR_REPORT_IMPORT', null, '', jsonb_build_object('year', p_year, 'cost', v_n));
  return v_n;
end $$;

create or replace function public.hr_report_note_save(p_key text, p_root_cause text, p_action_plan text, p_support text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
begin
  if p_key is null or p_key !~ '^\d{4}-W\d{1,2}\|.+$' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'key'; end if;
  insert into public.hr_report_notes (key, root_cause, action_plan, support, updated_by, updated_at)
  values (p_key, coalesce(p_root_cause, ''), coalesce(p_action_plan, ''), coalesce(p_support, ''), v_actor.id, now())
  on conflict (key) do update set root_cause = excluded.root_cause, action_plan = excluded.action_plan,
    support = excluded.support, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
end $$;

revoke all on function public.hr_attrition_import(int, jsonb) from public, anon;
revoke all on function public.hr_cost_import(int, jsonb) from public, anon;
revoke all on function public.hr_report_note_save(text, text, text, text) from public, anon;
grant execute on function public.hr_attrition_import(int, jsonb) to authenticated, service_role;
grant execute on function public.hr_cost_import(int, jsonb) to authenticated, service_role;
grant execute on function public.hr_report_note_save(text, text, text, text) to authenticated, service_role;
