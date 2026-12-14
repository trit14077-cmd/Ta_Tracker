-- 0080_dc_hub: DC Hub giai đoạn 1 – khai báo hub từng DC và sổ nhân sự theo DC.
--  - dc_hubs: mỗi DC một dòng (mã, tên, tên miền con, kho FFM gắn, bật/tắt).
--  - dc_staff: mỗi dòng là MỘT GIAI ĐOẠN của một người ở một DC + vị trí. Nghỉ / chuyển / thăng tiến đóng dòng đang mở
--    (end_date, end_kind); chuyển và thăng tiến mở dòng mới nối bằng prev_id. Mỗi mã NV chỉ có một dòng đang mở.
--  - Ghi: chỉ qua RPC, chỉ admin. Đọc: chỉ admin (dữ liệu nhân viên). Quyền xem của DC làm ở giai đoạn sau.
-- Hoàn tác: supabase/rollback/0080_dc_hub_rollback.sql.
create table public.dc_hubs (
  id         bigint generated always as identity primary key,
  code       text not null unique check (code ~ '^[A-Z0-9]{2,8}$'),
  name       text not null check (length(btrim(name)) between 1 and 100),
  subdomain  text not null unique check (subdomain ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'),
  ffm_site   text not null default '' check (length(ffm_site) <= 100),
  enabled    boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.dc_staff (
  id         bigint generated always as identity primary key,
  hub_id     bigint not null references public.dc_hubs(id),
  emp_code   text not null check (length(emp_code) between 1 and 30),
  full_name  text not null check (length(full_name) between 1 and 100),
  "position" text not null check (length("position") between 1 and 100),
  rank       text not null default '' check (length(rank) <= 10),
  start_date date not null,
  start_kind text not null check (start_kind in ('hire', 'transfer', 'promotion')),
  end_date   date,
  end_kind   text check (end_kind in ('resign', 'transfer', 'promotion')),
  end_reason text not null default '' check (length(end_reason) <= 200),
  prev_id    bigint references public.dc_staff(id),
  created_by uuid,
  created_at timestamptz not null default now(),
  check ((end_date is null) = (end_kind is null)),
  check (end_date is null or end_date >= start_date)
);
create unique index dc_staff_open_code_key on public.dc_staff (emp_code) where end_date is null;
create index dc_staff_hub_idx on public.dc_staff (hub_id);
create index dc_staff_code_idx on public.dc_staff (emp_code, id);

alter table public.dc_hubs enable row level security;
alter table public.dc_staff enable row level security;
create policy dc_hubs_read on public.dc_hubs for select to authenticated using ((select app.is_admin()));
create policy dc_staff_read on public.dc_staff for select to authenticated using ((select app.is_admin()));
revoke all on public.dc_hubs, public.dc_staff from anon, authenticated;
grant select on public.dc_hubs, public.dc_staff to authenticated;
grant all on public.dc_hubs, public.dc_staff to service_role;

create or replace function app.dc_log(p_me public.profiles, p_changes jsonb) returns void
language sql volatile security definer set search_path = ''
as $$
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (p_me.id, p_me.username, p_me.role, 'DC_HUB_EDIT', null, '', p_changes);
$$;
revoke all on function app.dc_log(public.profiles, jsonb) from public, anon, authenticated;

create or replace function app.dc_invalid(p_detail text) returns void
language plpgsql immutable set search_path = ''
as $$ begin raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = p_detail; end $$;
revoke all on function app.dc_invalid(text) from public, anon, authenticated;

-- p: {id?, code, name, subdomain, ffm_site, enabled}. Không có id = tạo mới.
create or replace function public.dc_hub_save(p jsonb)
returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_id bigint := nullif(p->>'id', '')::bigint;
  v_code text := upper(btrim(coalesce(p->>'code', '')));
  v_name text := btrim(coalesce(p->>'name', ''));
  v_sub text := lower(btrim(coalesce(p->>'subdomain', '')));
  v_site text := btrim(coalesce(p->>'ffm_site', ''));
  v_on boolean := coalesce((p->>'enabled')::boolean, false);
begin
  if v_code !~ '^[A-Z0-9]{2,8}$' then perform app.dc_invalid('code'); end if;
  if length(v_name) not between 1 and 100 then perform app.dc_invalid('name'); end if;
  if v_sub !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$' then perform app.dc_invalid('subdomain'); end if;
  if length(v_site) > 100 then perform app.dc_invalid('ffm_site'); end if;
  begin
    if v_id is null then
      insert into public.dc_hubs (code, name, subdomain, ffm_site, enabled) values (v_code, v_name, v_sub, v_site, v_on) returning id into v_id;
    else
      update public.dc_hubs set code = v_code, name = v_name, subdomain = v_sub, ffm_site = v_site, enabled = v_on where id = v_id;
      if not found then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
    end if;
  exception when unique_violation then
    perform app.dc_invalid('duplicate_hub');
  end;
  perform app.dc_log(v_actor, jsonb_build_object('hub_save', v_id, 'code', v_code, 'subdomain', v_sub, 'enabled', v_on));
  return v_id;
end $$;

-- Thêm nhân sự (một người hoặc dán cả danh sách). p_rows: [{code, name, position, rank, start: 'YYYY-MM-DD'}].
-- Được tất cả hoặc không dòng nào.
create or replace function public.dc_staff_add(p_hub bigint, p_rows jsonb)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  r record;
  v_code text;
  v_name text;
  v_pos text;
  v_rank text;
  v_start date;
  v_count int := 0;
begin
  if not exists (select 1 from public.dc_hubs where id = p_hub) then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 2000 then perform app.dc_invalid('rows'); end if;
  for r in select value as v, ordinality as n from jsonb_array_elements(p_rows) with ordinality loop
    v_code := upper(btrim(coalesce(r.v->>'code', '')));
    v_name := btrim(coalesce(r.v->>'name', ''));
    v_pos := btrim(coalesce(r.v->>'position', ''));
    v_rank := upper(btrim(coalesce(r.v->>'rank', '')));
    begin v_start := (r.v->>'start')::date; exception when others then v_start := null; end;
    if length(v_code) not between 1 and 30 or length(v_name) not between 1 and 100 or length(v_pos) not between 1 and 100
       or length(v_rank) > 10 or v_start is null or v_start > v_today then
      perform app.dc_invalid('row:' || r.n);
    end if;
    -- Người đã nghỉ có thể vào lại, nhưng ngày vào mới không được chồng lên giai đoạn cũ.
    if exists (select 1 from public.dc_staff where emp_code = v_code and (end_date is null or end_date > v_start)) then
      perform app.dc_invalid('exists:' || v_code);
    end if;
    insert into public.dc_staff (hub_id, emp_code, full_name, "position", rank, start_date, start_kind, created_by)
    values (p_hub, v_code, v_name, v_pos, v_rank, v_start, 'hire', v_actor.id);
    v_count := v_count + 1;
  end loop;
  perform app.dc_log(v_actor, jsonb_build_object('staff_add', v_count, 'hub', p_hub));
  return v_count;
end $$;

-- p: {id, kind: 'resign'|'transfer'|'promotion', date, reason?, to_hub?, position?, rank?}. id = dòng đang mở.
create or replace function public.dc_staff_move(p jsonb)
returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_kind text := p->>'kind';
  v_row public.dc_staff;
  v_date date;
  v_hub bigint;
  v_pos text;
  v_rank text;
  v_reason text := btrim(coalesce(p->>'reason', ''));
  v_new bigint;
begin
  if v_kind is null or v_kind not in ('resign', 'transfer', 'promotion') then perform app.dc_invalid('kind'); end if;
  select * into v_row from public.dc_staff where id = nullif(p->>'id', '')::bigint and end_date is null for update;
  if v_row.id is null then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
  begin v_date := (p->>'date')::date; exception when others then v_date := null; end;
  if v_date is null or v_date > v_today or v_date < v_row.start_date then perform app.dc_invalid('date'); end if;

  v_hub := v_row.hub_id; v_pos := v_row."position"; v_rank := v_row.rank;
  if v_kind = 'resign' then
    if length(v_reason) not between 1 and 200 then perform app.dc_invalid('reason'); end if;
  elsif v_kind = 'transfer' then
    v_hub := nullif(p->>'to_hub', '')::bigint;
    if v_hub is null or v_hub = v_row.hub_id or not exists (select 1 from public.dc_hubs where id = v_hub) then perform app.dc_invalid('to_hub'); end if;
  else
    v_pos := btrim(coalesce(p->>'position', ''));
    v_rank := upper(btrim(coalesce(p->>'rank', '')));
    if length(v_pos) not between 1 and 100 or length(v_rank) > 10 or (v_pos = v_row."position" and v_rank = v_row.rank) then
      perform app.dc_invalid('position');
    end if;
  end if;

  update public.dc_staff set end_date = v_date, end_kind = v_kind, end_reason = case when v_kind = 'resign' then v_reason else '' end
   where id = v_row.id;
  v_new := v_row.id;
  if v_kind <> 'resign' then
    insert into public.dc_staff (hub_id, emp_code, full_name, "position", rank, start_date, start_kind, prev_id, created_by)
    values (v_hub, v_row.emp_code, v_row.full_name, v_pos, v_rank, v_date, v_kind, v_row.id, v_actor.id)
    returning id into v_new;
  end if;
  perform app.dc_log(v_actor, jsonb_build_object('staff_' || v_kind, v_row.emp_code, 'date', v_date, 'from_hub', v_row.hub_id, 'to_hub', v_hub));
  return v_new;
end $$;

-- Hoàn tác thao tác GẦN NHẤT của một người (ghi nhầm): mở lại dòng đã nghỉ, hoặc bỏ dòng chuyển/thăng tiến và mở lại dòng trước,
-- hoặc xóa dòng mới thêm. p_id = dòng mới nhất của người đó.
create or replace function public.dc_staff_undo(p_id bigint)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_row public.dc_staff;
  v_what text;
begin
  select * into v_row from public.dc_staff where id = p_id for update;
  if v_row.id is null then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
  if exists (select 1 from public.dc_staff where emp_code = v_row.emp_code and id > v_row.id) then perform app.dc_invalid('not_latest'); end if;
  if v_row.end_kind = 'resign' then
    update public.dc_staff set end_date = null, end_kind = null, end_reason = '' where id = v_row.id;
    v_what := 'resign';
  else
    delete from public.dc_staff where id = v_row.id;
    if v_row.prev_id is not null then
      update public.dc_staff set end_date = null, end_kind = null, end_reason = '' where id = v_row.prev_id;
    end if;
    v_what := v_row.start_kind;
  end if;
  perform app.dc_log(v_actor, jsonb_build_object('staff_undo', v_row.emp_code, 'what', v_what));
end $$;

revoke all on function public.dc_hub_save(jsonb) from public, anon;
revoke all on function public.dc_staff_add(bigint, jsonb) from public, anon;
revoke all on function public.dc_staff_move(jsonb) from public, anon;
revoke all on function public.dc_staff_undo(bigint) from public, anon;
grant execute on function public.dc_hub_save(jsonb) to authenticated, service_role;
grant execute on function public.dc_staff_add(bigint, jsonb) to authenticated, service_role;
grant execute on function public.dc_staff_move(jsonb) to authenticated, service_role;
grant execute on function public.dc_staff_undo(bigint) to authenticated, service_role;
