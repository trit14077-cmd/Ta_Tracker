-- 0103_overview_roles.sql – Tổng quan theo vai trò (Admin / quản lý nhóm / TA, Intern) và "Nhắc việc" lên chuông.
-- Phạm vi: Admin thấy mọi PIC; quản lý nhóm thấy PIC của mình + pic_delegations (0032); còn lại chỉ PIC của mình.
-- Hoàn tác: supabase/rollback/0103_overview_roles_rollback.sql.

-- ============ nhóm của TA3-Thang: thêm Intern miền Bắc (cấu hình chia target 0095), trừ Intern14-M.Tri ============
-- Cùng cơ chế với TA6, TA8, TA10 ở 0032: TA3 xem/sửa được hồ sơ của các Intern này.
insert into public.pic_delegations (manager_pic, managed_pic, can_create_interns)
select 'TA3-Thang', p.code, true
  from public.ta_split_settings s
 cross join lateral jsonb_array_elements(case when jsonb_typeof(s.data -> 'interns') = 'array' then s.data -> 'interns' else '[]'::jsonb end) x
  join public.pics p on p.code = btrim(x ->> 'pic')
 where s.id = 1 and btrim(x ->> 'region') = 'Miền Bắc' and p.code ~ '^Intern[0-9]+-' and p.code !~ '^Intern14-'
   and exists (select 1 from public.pics m where m.code = 'TA3-Thang')
on conflict do nothing;

-- ============ lượt nhắc ============
create table if not exists public.team_nudges (
  id         bigint generated always as identity primary key,
  from_id    uuid not null references public.profiles(id) on delete cascade,
  to_pic     text not null references public.pics(code) on update cascade on delete cascade,
  day        date not null,
  overdue    int not null default 0,
  stuck      int not null default 0,
  created_at timestamptz not null default now(),
  seen_at    timestamptz,
  unique (from_id, to_pic, day)
);
create index if not exists team_nudges_to_idx on public.team_nudges (to_pic, day) where seen_at is null;
alter table public.team_nudges enable row level security; -- không policy: chỉ đọc/ghi qua các hàm dưới
revoke all on public.team_nudges from public, anon, authenticated;
grant all on public.team_nudges to service_role;

-- ============ hàm phụ (chỉ gọi từ các hàm dưới) ============
-- p_pics = null: mọi PIC.
create or replace function app.overview_stuck(p_pics text[], p_today date)
returns table (id bigint, candidate_code text, full_name text, pic text, "position" text, state text, days int, lim int)
language plpgsql stable security invoker set search_path = ''
as $$
begin
  return query execute format($q$
    select r.id::bigint, r.candidate_code::text, r.full_name::text, coalesce(r.pic, '')::text, r.position::text,
           stk.stuck_state::text, stk.stuck_days::int, stk.stuck_limit::int
      from public.recruitment_records r %s
     where not r.is_archived and stk.stuck_level = 'stuck' and ($1 is null or r.pic = any ($1))
  $q$, public.rr_stuck_lateral_sql('r', p_today)) using p_pics;
end $$;

-- Việc chưa xong có hạn, tính cho người phụ trách việc; việc chưa giao ai thì tính cho PIC của hồ sơ.
create or replace function app.overview_tasks(p_pics text[])
returns table (id bigint, pic text)
language sql stable security invoker set search_path = ''
as $$
  select k.id, coalesce(case when k.owner_id is null then r.pic else o.pic_code end, '')
    from public.tasks k
    left join public.profiles o on o.id = k.owner_id
    left join public.recruitment_records r on r.id = k.record_id
   where k.status <> 'done' and k.due is not null
     and (p_pics is null or k.owner_id = (select auth.uid())
          or coalesce(case when k.owner_id is null then r.pic else o.pic_code end, '') = any (p_pics))
$$;
revoke all on function app.overview_stuck(text[], date), app.overview_tasks(text[]) from public, anon, authenticated;

-- ============ số liệu Tổng quan ============
create or replace function public.overview_team(p_today date default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me    public.profiles;
  v_admin boolean := coalesce(app.is_admin(), false);
  v_mine  text[]  := app.my_pics();
  v_pics  text[];
  td      date    := coalesce(p_today, public.rr_today());
begin
  select * into v_me from public.profiles p where p.id = (select auth.uid()) and p.active;
  if v_me.id is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  v_pics := case when v_admin then null else v_mine end;

  return (
    with tk as (
      select k.id, t.pic as owner_pic, k.title, k.due, coalesce(k.due_time, '') as due_time, app.username(k.owner_id) as owner,
             coalesce(k.record_id, 0) as candidate_id, coalesce(r.candidate_code, '') as candidate_code, coalesce(r.full_name, '') as full_name,
             -- khớp tk_update (0034): quản lý chỉ sửa được việc gắn với hồ sơ của nhóm
             (v_admin or k.owner_id = v_me.id or k.created_by = v_me.id or (r.pic is not null and r.pic = any (v_mine))) as can_edit
        from app.overview_tasks(v_pics) t
        join public.tasks k on k.id = t.id
        left join public.recruitment_records r on r.id = k.record_id
    ), stk as materialized (
      select * from app.overview_stuck(v_pics, td)
    ), miss as (
      select r.id, r.candidate_code, r.full_name, r.pic, btrim(coalesce(r.cv_link, '')) = '' as cv, btrim(coalesce(r.source, '')) = '' as src, r.created_at
        from public.recruitment_records r
       where not r.is_archived and r.created_at >= (td - 30)::timestamp at time zone 'Asia/Ho_Chi_Minh'
         and coalesce(r.pic, '') <> '' and (v_pics is null or r.pic = any (v_pics))
         and (btrim(coalesce(r.cv_link, '')) = '' or btrim(coalesce(r.source, '')) = '')
    )
    select jsonb_build_object(
      'today', td,
      'members', coalesce((select jsonb_agg(jsonb_build_object('pic', m.pic, 'name', m.name) order by m.pic) from (
          select p.pic_code as pic, min(p.full_name) as name from public.profiles p
           where p.active and p.role = 'pic' and coalesce(p.pic_code, '') <> '' and (v_pics is null or p.pic_code = any (v_pics))
           group by p.pic_code) m), '[]'::jsonb),
      'task_counts', coalesce((select jsonb_agg(jsonb_build_object('pic', c.owner_pic, 'open', c.n, 'overdue', c.late)) from (
          select owner_pic, count(*) as n, count(*) filter (where due < td) as late from tk group by owner_pic) c), '[]'::jsonb),
      'tasks', coalesce((select jsonb_agg(to_jsonb(x) order by x.due, x.due_time, x.id) from (
          select * from tk order by due, due_time, id limit 300) x), '[]'::jsonb),
      'stuck_counts', coalesce((select jsonb_agg(jsonb_build_object('pic', c.pic, 'state', c.state, 'n', c.n)) from (
          select pic, state, count(*) as n from stk group by pic, state) c), '[]'::jsonb),
      'stuck', coalesce((select jsonb_agg(jsonb_build_object('candidate_id', x.id, 'candidate_code', x.candidate_code, 'full_name', x.full_name,
              'pic', x.pic, 'position', x."position", 'state', x.state, 'days', x.days, 'limit', x.lim) order by x.days desc, x.id) from (
          select s.*, row_number() over (partition by s.pic order by s.days desc, s.id) as rn from stk s) x where x.rn <= 10), '[]'::jsonb),
      'missing_counts', coalesce((select jsonb_agg(jsonb_build_object('pic', c.pic, 'n', c.n)) from (
          select pic, count(*) as n from miss group by pic) c), '[]'::jsonb),
      'missing', coalesce((select jsonb_agg(jsonb_build_object('candidate_id', x.id, 'candidate_code', x.candidate_code, 'full_name', x.full_name,
              'pic', x.pic, 'cv', x.cv, 'source', x.src) order by x.created_at desc, x.id) from (
          select m.*, row_number() over (partition by m.pic order by m.created_at desc, m.id) as rn from miss m) x where x.rn <= 10), '[]'::jsonb),
      'nudged', coalesce((select jsonb_agg(n.to_pic) from public.team_nudges n where n.from_id = v_me.id and n.day = td), '[]'::jsonb)
    )
  );
end $$;

-- ============ Nhắc việc ============
-- Trả về true nếu vừa gửi, false nếu hôm nay đã nhắc người này rồi.
create or replace function public.nudge_send(p_pic text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me  public.profiles;
  v_pic text := btrim(coalesce(p_pic, ''));
  td    date := public.rr_today();
  n     int;
begin
  select * into v_me from public.profiles p where p.id = (select auth.uid()) and p.active;
  if v_me.id is null or v_pic = '' or v_pic = coalesce(v_me.pic_code, '')
     or not (coalesce(app.is_admin(), false) or v_pic = any (app.my_pics())) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.pic_code = v_pic and p.active) then
    raise exception 'NUDGE_NO_ACCOUNT' using errcode = 'PT422';
  end if;
  insert into public.team_nudges (from_id, to_pic, day, overdue, stuck)
  values (v_me.id, v_pic, td,
    (select count(*) from app.overview_tasks(array[v_pic]) t join public.tasks k on k.id = t.id where t.pic = v_pic and k.due < td),
    (select count(*) from app.overview_stuck(array[v_pic], td)))
  on conflict (from_id, to_pic, day) do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- Lượt nhắc chưa xem của tôi trong 7 ngày.
create or replace function public.nudge_mine() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'from', coalesce(nullif(p.full_name, ''), p.username),
           'overdue', n.overdue, 'stuck', n.stuck, 'created_at', n.created_at) order by n.id desc), '[]'::jsonb)
    from public.team_nudges n join public.profiles p on p.id = n.from_id
   where n.to_pic = app.my_pic() and n.seen_at is null and n.day > public.rr_today() - 7
$$;

create or replace function public.nudge_seen(p_ids bigint[]) returns void
language sql volatile security definer set search_path = ''
as $$
  update public.team_nudges n set seen_at = now() where n.id = any (p_ids) and n.to_pic = app.my_pic() and n.seen_at is null
$$;

revoke all on function public.overview_team(date), public.nudge_send(text), public.nudge_mine(), public.nudge_seen(bigint[]) from public, anon;
grant execute on function public.overview_team(date), public.nudge_send(text), public.nudge_mine(), public.nudge_seen(bigint[]) to authenticated, service_role;
