-- 0078_ffm_transfers: thuyên chuyển nội bộ trên tab FFM. App là nguồn gốc của số này (Sheet không ghi).
--  - Bảng ffm_transfers: mỗi dòng một ca, từ một vị trí sang một vị trí (một đầu có thể nằm ngoài bảng FFM).
--    Lưu khóa vị trí bằng chữ (dept, region, site, position) vì dán lại Sheet sẽ xóa và tạo lại ffm_positions.
--  - Nhập/xóa: ffm_transfer_add, ffm_transfer_delete (chỉ admin). Đổi tên vị trí trên app thì ca chuyển đi theo.
--  - Quyền: mọi tài khoản đăng nhập đều đọc được, chỉ admin ghi.
create table public.ffm_transfers (
  id             bigint generated always as identity primary key,
  year           int not null,
  week           int not null check (week between 1 and 53),
  effective_date date not null,
  from_dept      text,
  from_region    text not null default '',
  from_site      text not null default '',
  from_position  text not null default '',
  to_dept        text,
  to_region      text not null default '',
  to_site        text not null default '',
  to_position    text not null default '',
  qty            int not null check (qty between 1 and 999),
  note           text not null default '' check (length(note) <= 200),
  created_by     uuid,
  created_at     timestamptz not null default now(),
  check (from_dept is not null or to_dept is not null)
);
create index ffm_transfers_year_idx on public.ffm_transfers (year, week);

alter table public.ffm_transfers enable row level security;
create policy ffm_transfers_read on public.ffm_transfers for select to authenticated using (true);
revoke all on public.ffm_transfers from anon, authenticated;
grant select on public.ffm_transfers to authenticated;
grant all on public.ffm_transfers to service_role;

-- p: {from: id vị trí | null, to: id vị trí | null, qty, date: 'YYYY-MM-DD', note}. null = ngoài bảng FFM.
create or replace function public.ffm_transfer_add(p jsonb)
returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_from public.ffm_positions;
  v_to public.ffm_positions;
  v_from_id bigint;
  v_to_id bigint;
  v_date date;
  v_qty int;
  v_year int;
  v_id bigint;
begin
  begin
    v_from_id := (p->>'from')::bigint;
    v_to_id := (p->>'to')::bigint;
    v_date := (p->>'date')::date;
    v_qty := (p->>'qty')::int;
  exception when others then
    raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'patch';
  end;
  if v_qty is null or v_qty < 1 or v_qty > 999 then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'qty'; end if;
  -- Chỉ ghi khi đã nhận việc: không nhận ngày hiệu lực ở tương lai.
  if v_date is null or v_date > (now() at time zone 'Asia/Ho_Chi_Minh')::date then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'date'; end if;
  if (v_from_id is null and v_to_id is null) or v_from_id = v_to_id then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'positions'; end if;
  v_year := extract(isoyear from v_date)::int;

  if v_from_id is not null then
    select * into v_from from public.ffm_positions where id = v_from_id;
    if not found then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
    if v_from.year <> v_year then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'year'; end if;
  end if;
  if v_to_id is not null then
    select * into v_to from public.ffm_positions where id = v_to_id;
    if not found then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
    if v_to.year <> v_year then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'year'; end if;
  end if;

  insert into public.ffm_transfers (year, week, effective_date,
      from_dept, from_region, from_site, from_position, to_dept, to_region, to_site, to_position, qty, note, created_by)
  values (v_year, extract(week from v_date)::int, v_date,
      v_from.dept, coalesce(v_from.region, ''), coalesce(v_from.site, ''), coalesce(v_from."position", ''),
      v_to.dept, coalesce(v_to.region, ''), coalesce(v_to.site, ''), coalesce(v_to."position", ''),
      v_qty, btrim(coalesce(p->>'note', '')), v_actor.id)
  returning id into v_id;

  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'FFM_EDIT', null, '',
          jsonb_build_object('transfer_add', v_id, 'year', v_year, 'qty', v_qty, 'date', v_date));
  return v_id;
end $$;

create or replace function public.ffm_transfer_delete(p_id bigint)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_row public.ffm_transfers;
begin
  delete from public.ffm_transfers where id = p_id returning * into v_row;
  if v_row.id is null then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'FFM_EDIT', null, '',
          jsonb_build_object('transfer_delete', p_id, 'year', v_row.year, 'qty', v_row.qty, 'date', v_row.effective_date));
end $$;

revoke all on function public.ffm_transfer_add(jsonb) from public, anon;
revoke all on function public.ffm_transfer_delete(bigint) from public, anon;
grant execute on function public.ffm_transfer_add(jsonb) to authenticated, service_role;
grant execute on function public.ffm_transfer_delete(bigint) to authenticated, service_role;

-- Đổi site / tên vị trí trên app: các ca chuyển của vị trí đó đổi theo.
create or replace function app.ffm_transfers_follow_rename()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.ffm_transfers set from_dept = new.dept, from_region = new.region, from_site = new.site, from_position = new."position"
   where year = old.year and from_dept = old.dept and from_region = old.region and from_site = old.site and from_position = old."position";
  update public.ffm_transfers set to_dept = new.dept, to_region = new.region, to_site = new.site, to_position = new."position"
   where year = old.year and to_dept = old.dept and to_region = old.region and to_site = old.site and to_position = old."position";
  return new;
end $$;
-- Hàm trigger, không ai cần gọi trực tiếp.
revoke all on function app.ffm_transfers_follow_rename() from public, anon, authenticated;

create trigger ffm_positions_rename_transfers
after update of dept, region, site, "position" on public.ffm_positions
for each row when ((old.dept, old.region, old.site, old."position") is distinct from (new.dept, new.region, new.site, new."position"))
execute function app.ffm_transfers_follow_rename();
