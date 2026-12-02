-- 0060_ffm_tab (tab FFM): dữ liệu lấy từ sheet "Recruitment The Supra" (tab FFM, FFM_summary, rpv2).
--  - ffm_positions: một dòng cho mỗi vị trí trong năm (dept, region, site, position, PIC, rank, AP).
--    weeks là JSON theo tuần: {"15": {"request":..., "actual_end":..., ...}, ...} để đọc một lần, không cần join.
--  - ffm_monthly: so theo tháng (tab rpv2): AP, request, actual, FFM/RQ theo dept × region.
--  - Nhập: admin dán từ Google Sheets qua ffm_import (một giao dịch). Năm sau admin làm lại như vậy.
--  - Quyền: mọi tài khoản đăng nhập đều đọc được; chỉ admin ghi (qua ffm_import).
--  - Dữ liệu ban đầu năm 2026 nạp bằng file seed supabase/seed/ffm_2026_*.sql (chạy trong SQL Editor, bỏ qua RLS).

create table public.ffm_positions (
  id         bigint generated always as identity primary key,
  year       int not null check (year between 2000 and 2100),
  dept       text not null check (length(btrim(dept)) > 0),
  region     text not null default '',
  site       text not null default '',
  "position" text not null check (length(btrim("position")) > 0),
  pic        text not null default '',
  "rank"     text not null default '',
  ap         int not null default 0 check (ap >= 0),
  weeks      jsonb not null default '{}'::jsonb check (jsonb_typeof(weeks) = 'object'),
  updated_at timestamptz not null default now(),
  unique (year, dept, region, site, "position")
);
create index ffm_positions_year on public.ffm_positions (year, dept, region);

create table public.ffm_monthly (
  year    int not null,
  month   int not null check (month between 1 and 12),
  dept    text not null,
  region  text not null default '',
  ap      numeric,
  request numeric,
  actual  numeric,
  ffm_rq  numeric,
  primary key (year, month, dept, region)
);

alter table public.ffm_positions enable row level security;
alter table public.ffm_monthly enable row level security;
create policy ffm_positions_read on public.ffm_positions for select to authenticated using (true);
create policy ffm_monthly_read on public.ffm_monthly for select to authenticated using (true);
revoke all on public.ffm_positions, public.ffm_monthly from anon, authenticated;
grant select on public.ffm_positions, public.ffm_monthly to authenticated;
grant all on public.ffm_positions, public.ffm_monthly to service_role;

-- p_positions: [{dept, region, site, position, pic, rank, ap, weeks}], p_monthly: [{month, dept, region, ap, request, actual, ffm_rq}]
-- p_replace = true: xóa dữ liệu của năm đó rồi nạp lại. false: cập nhật / thêm, tuần đã có bị ghi đè theo khóa tuần.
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

  insert into public.ffm_positions as f (year, dept, region, site, "position", pic, "rank", ap, weeks, updated_at)
  select p_year, x.dept, coalesce(x.region, ''), coalesce(x.site, ''), x."position", coalesce(x.pic, ''), coalesce(x."rank", ''),
         coalesce(x.ap, 0), coalesce(x.weeks, '{}'::jsonb), now()
    from jsonb_to_recordset(p_positions) as x(dept text, region text, site text, "position" text, pic text, "rank" text, ap int, weeks jsonb)
  on conflict (year, dept, region, site, "position") do update
    set pic = excluded.pic, "rank" = excluded.rank, ap = excluded.ap,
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
