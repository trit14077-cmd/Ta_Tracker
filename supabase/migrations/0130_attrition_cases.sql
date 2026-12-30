-- 0130_attrition_cases: tab Attrition > Data raw. Danh sách người nghỉ việc, admin upload từ tab "Attrition" trên Sheet.
--  - Xem từng người: admin, hoặc TA/Intern được admin tick quyền 'attrition_raw' (profiles.allowed_tabs). Mặc định không thấy.
--  - Ghi: chỉ admin, qua hàm. Upload chỉ thêm ca chưa có và điền ô còn trống, không ghi đè.
--  - Tab Chart chỉ dùng số đếm theo tháng và kho (attrition_month_counts), không có tên người.
create table public.attrition_cases (
  id           bigint generated always as identity primary key,
  emp_code     text not null check (emp_code <> ''),
  full_name    text not null default '',
  job_title    text not null default '',
  site         text not null default '',
  join_date    date,
  leave_date   date not null,
  leave_type   text not null default '',
  leave_reason text not null default '',
  division     text not null default '',
  unit         text not null default '',
  department   text not null default '',
  team         text not null default '',
  gender       text not null default '',
  birth_date   date,
  job_group    text not null default '',
  job_level    text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (emp_code, leave_date)
);
create index attrition_cases_leave_idx on public.attrition_cases (leave_date);

create or replace function app.can_view_attrition()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.active
                  and (p.role = 'admin' or (p.role = 'pic' and 'attrition_raw' = any (coalesce(p.allowed_tabs, '{}')))))
$$;
revoke all on function app.can_view_attrition() from public, anon;
grant execute on function app.can_view_attrition() to authenticated, service_role;

alter table public.attrition_cases enable row level security;
create policy attrition_cases_read on public.attrition_cases for select to authenticated using ((select app.can_view_attrition()));
revoke all on public.attrition_cases from anon, authenticated;
grant select on public.attrition_cases to authenticated;
grant all on public.attrition_cases to service_role;

-- p_inserts: [{emp_code, leave_date, ...}] ; p_fills: [{id, set: {cột: giá trị}}], chỉ điền ô đang trống.
create or replace function public.attrition_merge(p_inserts jsonb, p_fills jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_new int := 0;
  v_filled int := 0;
begin
  if jsonb_typeof(p_inserts) is distinct from 'array' or jsonb_typeof(p_fills) is distinct from 'array'
     or jsonb_array_length(p_inserts) > 20000 or jsonb_array_length(p_fills) > 20000 then
    raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'rows';
  end if;

  insert into public.attrition_cases (emp_code, full_name, job_title, site, join_date, leave_date, leave_type, leave_reason,
                                      division, unit, department, team, gender, birth_date, job_group, job_level)
  select x.emp_code, coalesce(x.full_name, ''), coalesce(x.job_title, ''), coalesce(x.site, ''), nullif(x.join_date, '')::date, x.leave_date::date,
         coalesce(x.leave_type, ''), coalesce(x.leave_reason, ''), coalesce(x.division, ''), coalesce(x.unit, ''), coalesce(x.department, ''),
         coalesce(x.team, ''), coalesce(x.gender, ''), nullif(x.birth_date, '')::date, coalesce(x.job_group, ''), coalesce(x.job_level, '')
    from jsonb_to_recordset(p_inserts) as x(emp_code text, full_name text, job_title text, site text, join_date text, leave_date text,
         leave_type text, leave_reason text, division text, unit text, department text, team text, gender text, birth_date text, job_group text, job_level text)
  on conflict (emp_code, leave_date) do nothing;
  get diagnostics v_new = row_count;

  update public.attrition_cases c set
    full_name    = case when c.full_name = ''    then coalesce(f.s->>'full_name', '')    else c.full_name end,
    job_title    = case when c.job_title = ''    then coalesce(f.s->>'job_title', '')    else c.job_title end,
    site         = case when c.site = ''         then coalesce(f.s->>'site', '')         else c.site end,
    join_date    = coalesce(c.join_date, nullif(f.s->>'join_date', '')::date),
    leave_type   = case when c.leave_type = ''   then coalesce(f.s->>'leave_type', '')   else c.leave_type end,
    leave_reason = case when c.leave_reason = '' then coalesce(f.s->>'leave_reason', '') else c.leave_reason end,
    division     = case when c.division = ''     then coalesce(f.s->>'division', '')     else c.division end,
    unit         = case when c.unit = ''         then coalesce(f.s->>'unit', '')         else c.unit end,
    department   = case when c.department = ''   then coalesce(f.s->>'department', '')   else c.department end,
    team         = case when c.team = ''         then coalesce(f.s->>'team', '')         else c.team end,
    gender       = case when c.gender = ''       then coalesce(f.s->>'gender', '')       else c.gender end,
    birth_date   = coalesce(c.birth_date, nullif(f.s->>'birth_date', '')::date),
    job_group    = case when c.job_group = ''    then coalesce(f.s->>'job_group', '')    else c.job_group end,
    job_level    = case when c.job_level = ''    then coalesce(f.s->>'job_level', '')    else c.job_level end,
    updated_at   = now()
  from (select (e->>'id')::bigint as id, e->'set' as s from jsonb_array_elements(p_fills) e) f
  where c.id = f.id;
  get diagnostics v_filled = row_count;

  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'ATTRITION_UPLOAD', null, '', jsonb_build_object('added', v_new, 'filled', v_filled));
  return jsonb_build_object('added', v_new, 'filled', v_filled);
end $$;
revoke all on function public.attrition_merge(jsonb, jsonb) from public, anon;
grant execute on function public.attrition_merge(jsonb, jsonb) to authenticated, service_role;

-- Lấy số trong file mới cho một ô đang khác nhau. Ghi cả số cũ và số mới vào nhật ký.
create or replace function public.attrition_set(p_id bigint, p_field text, p_value text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_old text;
  v_code text;
begin
  if p_field is null or p_field not in ('full_name','job_title','site','join_date','leave_date','leave_type','leave_reason','division','unit',
                                        'department','team','gender','birth_date','job_group','job_level') or coalesce(p_value, '') = '' then
    raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'field';
  end if;
  select to_jsonb(c)->>p_field, c.emp_code into v_old, v_code from public.attrition_cases c where c.id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
  execute format('update public.attrition_cases set %I = $1::%s, updated_at = now() where id = $2',
                 p_field, case when p_field in ('join_date','leave_date','birth_date') then 'date' else 'text' end) using p_value, p_id;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'ATTRITION_EDIT', null, '',
          jsonb_build_object('emp_code', v_code, 'field', p_field, 'old', v_old, 'new', p_value));
end $$;
revoke all on function public.attrition_set(bigint, text, text) from public, anon;
grant execute on function public.attrition_set(bigint, text, text) to authenticated, service_role;

-- Số người nghỉ theo tháng và kho cho %TOR, cùng luật TOR.gs: bỏ thực tập sinh, bỏ ca trống Chức danh; không tự nguyện = công ty cho nghỉ,
-- bắt buộc thôi việc, vi phạm quy định, sa thải, không đạt HĐ, xử lý kỷ luật.
create or replace function public.attrition_month_counts(p_year int)
returns table (month int, site text, leavers int, voluntary int, interns int, no_title int)
language sql stable security definer set search_path = ''
as $$
  with c as (
    select extract(month from a.leave_date)::int as month, a.site,
           a.job_title = '' as blank,
           lower(normalize(a.job_title, NFC)) like '%thực tập%' as intern,
           lower(normalize(a.leave_type, NFC)) ~ 'công ty cho nghỉ|bắt buộc thôi việc'
             or lower(normalize(a.leave_reason, NFC)) ~ 'vi phạm quy định|sa thải|không đạt hđ|xử lý kỷ luật' as forced
      from public.attrition_cases a
     where a.leave_date >= make_date(p_year, 1, 1) and a.leave_date < make_date(p_year + 1, 1, 1)
       and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.active and p.role in ('admin', 'pic'))
  )
  select c.month, c.site,
         (count(*) filter (where not blank and not intern))::int,
         (count(*) filter (where not blank and not intern and not forced))::int,
         (count(*) filter (where intern))::int,
         (count(*) filter (where blank))::int
    from c group by c.month, c.site
$$;
revoke all on function public.attrition_month_counts(int) from public, anon;
grant execute on function public.attrition_month_counts(int) to authenticated, service_role;
