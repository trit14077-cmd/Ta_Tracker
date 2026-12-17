-- 0095_ta_split.sql – Chia target tuần theo kho · vị trí (thay tab TA_Split / TA_Chia / TA_Intern của Sheet).
-- Chia tự động tính ở client (shared/taSplit.ts) từ ffm_positions + ta_split_settings; DB chỉ lưu cấu hình và dòng giao tay.
-- Hoàn tác: supabase/rollback/0095_ta_split_rollback.sql.
create table if not exists public.ta_split_settings (
  id         int primary key default 1 check (id = 1),
  data       jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now()
);
create table if not exists public.ta_split_manual (
  id         bigint generated always as identity primary key,
  year       int not null check (year between 2000 and 2100),
  week       int not null check (week between 1 and 53),
  site       text not null check (length(btrim(site)) > 0),
  "position" text not null check (length(btrim("position")) > 0),
  pic        text not null check (length(btrim(pic)) > 0),
  value      int not null check (value between 0 and 10000),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  unique (year, week, site, "position", pic)
);

alter table public.ta_split_settings enable row level security;
alter table public.ta_split_manual enable row level security;
revoke all on public.ta_split_settings, public.ta_split_manual from public, anon, authenticated;
grant select, insert, update on public.ta_split_settings to authenticated;
grant select on public.ta_split_manual to authenticated;
grant all on public.ta_split_settings, public.ta_split_manual to service_role;

drop policy if exists tss_read on public.ta_split_settings;
create policy tss_read on public.ta_split_settings for select to authenticated using (true);
drop policy if exists tss_admin_insert on public.ta_split_settings;
create policy tss_admin_insert on public.ta_split_settings for insert to authenticated with check ((select app.is_admin()));
drop policy if exists tss_admin_update on public.ta_split_settings;
create policy tss_admin_update on public.ta_split_settings for update to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));
drop policy if exists tsm_read on public.ta_split_manual;
create policy tsm_read on public.ta_split_manual for select to authenticated using (true);

-- Thay toàn bộ dòng giao tay của một kho · vị trí trong một tuần. p_rows = [] là trả về chia tự động.
-- Admin làm được mọi dòng; quản lý nhóm phải được sửa target của mọi PIC bị ảnh hưởng, kể cả TA phụ trách trên FFM.
create or replace function public.ta_split_set(p_year int, p_week int, p_site text, p_position text, p_rows jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'ta_split_set: p_rows must be an array' using errcode = '22023';
  end if;
  if exists (
    select 1 from (
      select m.pic from public.ta_split_manual m
       where m.year = p_year and m.week = p_week and m.site = btrim(p_site) and m."position" = btrim(p_position)
      union select btrim(x ->> 'pic') from jsonb_array_elements(p_rows) x
      union select f.pic from public.ffm_positions f
       where f.year = p_year and btrim(f.site) = btrim(p_site) and btrim(f."position") = btrim(p_position) and btrim(f.pic) <> ''
      union select '' where jsonb_array_length(p_rows) = 0
    ) who
    where not coalesce(public.can_edit_target(who.pic), false) and who.pic <> ''
  ) or not (app.is_admin() or exists (select 1 from public.pic_delegations d where d.manager_pic = app.my_pic())) then
    raise exception 'ta_split_set: forbidden' using errcode = '42501';
  end if;

  delete from public.ta_split_manual m
   where m.year = p_year and m.week = p_week and m.site = btrim(p_site) and m."position" = btrim(p_position);
  insert into public.ta_split_manual (year, week, site, "position", pic, value, updated_by)
    select p_year, p_week, btrim(p_site), btrim(p_position), btrim(x ->> 'pic'), (x ->> 'value')::int, auth.uid()
      from jsonb_array_elements(p_rows) x;
end $$;

-- Số thực tế của phễu theo PIC × kho × vị trí trong khoảng ngày. Chỉ trả số đếm, không trả hồ sơ.
create or replace function public.ta_split_actuals(p_from date, p_to date)
returns table (pic text, site text, "position" text, leads int, r1 int, lu int, su int, r2 int, ob int)
language sql stable security definer set search_path = ''
as $$
  select coalesce(c.pic, ''), btrim(c.site), btrim(c.position),
    count(*) filter (where (c.created_at at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to)::int,
    count(*) filter (where c.r1_date between p_from and p_to and c.r1_status = 'Passed')::int,
    count(*) filter (where c.r2_date between p_from and p_to)::int,
    count(*) filter (where c.r2_date between p_from and p_to and c.r2_status in ('Passed', 'Failed'))::int,
    count(*) filter (where c.r2_date between p_from and p_to and c.r2_status = 'Passed')::int,
    count(*) filter (where c.ob_date between p_from and p_to and c.ob_status = 'Joined')::int
  from public.recruitment_records c
  where auth.uid() is not null and not c.is_archived
    and ((c.created_at at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to
      or c.r1_date between p_from and p_to or c.r2_date between p_from and p_to or c.ob_date between p_from and p_to)
  group by 1, 2, 3
$$;

revoke all on function public.ta_split_set(int, int, text, text, jsonb), public.ta_split_actuals(date, date) from public, anon;
grant execute on function public.ta_split_set(int, int, text, text, jsonb), public.ta_split_actuals(date, date) to authenticated, service_role;
