-- 0082_dc_requests: DC Hub giai đoạn 3 – DC gửi yêu cầu tuyển (TA duyệt); trang hub thêm FFM, yêu cầu tuyển, phỏng vấn.
--  - dc_requests: yêu cầu DC gửi. Duyệt = tạo một dòng hiring_requests (tab Yêu cầu tuyển dụng), TA gắn hồ sơ vào đó như thường.
--  - Vai trò dc_viewer vẫn không có quyền trên bảng nào; chỉ gọi được dc_hub_view(), dc_request_add, dc_request_withdraw.
--  - DC chỉ thấy ứng viên TA đã gắn vào yêu cầu của chính kho đó: họ tên, nguồn, ngày giờ / kết quả phỏng vấn, OB.
--    Không có SĐT, email, lương, ghi chú. FFM chỉ của kho đã gắn, không kèm PIC và Remark.
-- Hoàn tác: supabase/rollback/0082_dc_requests_rollback.sql.

create table public.dc_requests (
  id            bigint generated always as identity primary key,
  hub_id        bigint not null references public.dc_hubs(id),
  "position"    text not null check (length(btrim("position")) between 1 and 100),
  rank          text not null default '' check (length(rank) <= 10),
  hc            int not null check (hc between 1 and 500),
  need_by       date,
  note          text not null default '' check (length(note) <= 500),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  created_by    uuid not null,
  created_at    timestamptz not null default now(),
  decided_by    uuid references public.profiles(id) on delete set null,
  decided_at    timestamptz,
  decision_note text not null default '' check (length(decision_note) <= 500),
  request_id    bigint references public.hiring_requests(id) on delete set null
);
create index dc_requests_hub_idx on public.dc_requests (hub_id);
create unique index dc_requests_request_key on public.dc_requests (request_id) where request_id is not null;

alter table public.dc_requests enable row level security;
create policy dc_requests_read on public.dc_requests for select to authenticated using ((select app.is_admin()));
revoke all on public.dc_requests from anon, authenticated;
grant select on public.dc_requests to authenticated;
grant all on public.dc_requests to service_role;

-- Hub của tài khoản DC đang đăng nhập; không có (chưa gán, bị khóa, hub tắt) thì từ chối.
create or replace function app.dc_my_hub()
returns public.dc_hubs
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_hub public.dc_hubs;
begin
  select h.* into v_hub from public.dc_accounts a join public.dc_hubs h on h.id = a.hub_id
   where a.user_id = auth.uid() and a.active and h.enabled;
  if v_hub.id is null then raise exception 'FORBIDDEN' using errcode = 'PT403'; end if;
  return v_hub;
end $$;
revoke all on function app.dc_my_hub() from public, anon, authenticated;

-- p: {position, rank, hc, need_by?, note?}
create or replace function public.dc_request_add(p jsonb)
returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_hub    public.dc_hubs := app.dc_my_hub();
  v_today  date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_pos    text := btrim(coalesce(p->>'position', ''));
  v_rank   text := upper(btrim(coalesce(p->>'rank', '')));
  v_note   text := btrim(coalesce(p->>'note', ''));
  v_hc     int;
  v_need   date;
  v_id     bigint;
begin
  if length(v_pos) not between 1 and 100 then perform app.dc_invalid('position'); end if;
  if length(v_rank) > 10 then perform app.dc_invalid('rank'); end if;
  if length(v_note) > 500 then perform app.dc_invalid('note'); end if;
  begin
    v_hc := (p->>'hc')::int;
  exception when others then v_hc := null;
  end;
  if v_hc is null or v_hc not between 1 and 500 then perform app.dc_invalid('hc'); end if;
  begin
    v_need := nullif(p->>'need_by', '')::date;
  exception when others then perform app.dc_invalid('need_by');
  end;
  if v_need < v_today then perform app.dc_invalid('need_by'); end if;

  perform 1 from public.dc_hubs where id = v_hub.id for update;
  if (select count(*) from public.dc_requests d where d.hub_id = v_hub.id and d.status = 'pending') >= 30 then
    perform app.dc_invalid('too_many');
  end if;

  insert into public.dc_requests (hub_id, "position", rank, hc, need_by, note, created_by)
  values (v_hub.id, v_pos, v_rank, v_hc, v_need, v_note, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- DC rút yêu cầu của mình khi TA chưa xử lý.
create or replace function public.dc_request_withdraw(p_id bigint)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_hub public.dc_hubs := app.dc_my_hub();
begin
  update public.dc_requests set status = 'withdrawn'
   where id = p_id and hub_id = v_hub.id and status = 'pending';
  if not found then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
end $$;

create or replace function public.dc_request_decide(p_id bigint, p_approve boolean, p_note text default '')
returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor  public.profiles := app.require_admin();
  v_req    public.dc_requests;
  v_hub    public.dc_hubs;
  v_note   text := btrim(coalesce(p_note, ''));
  v_dept   text;
  v_region text;
  v_new    bigint;
begin
  select * into v_req from public.dc_requests where id = p_id for update;
  if v_req.id is null then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
  if v_req.status <> 'pending' then perform app.dc_invalid('not_pending'); end if;
  if p_approve is null or length(v_note) > 500 or (not p_approve and v_note = '') then perform app.dc_invalid('note'); end if;

  if p_approve then
    select * into v_hub from public.dc_hubs where id = v_req.hub_id;
    -- Function và vùng lấy theo vị trí trùng tên của kho bên tab FFM (nếu có).
    select f.dept, f.region into v_dept, v_region
      from public.ffm_positions f
     where lower(btrim(f.site)) = lower(btrim(v_hub.ffm_site)) and btrim(v_hub.ffm_site) <> ''
     order by (lower(btrim(f."position")) = lower(v_req."position")) desc, f.year desc, f.id
     limit 1;
    insert into public.hiring_requests (dept, region, site, "position", rank, hc, request_date, need_by, remarks)
    values (coalesce(v_dept, ''), coalesce(v_region, ''), v_hub.name, v_req."position", v_req.rank, v_req.hc,
            (v_req.created_at at time zone 'Asia/Ho_Chi_Minh')::date, v_req.need_by,
            btrim('DC gửi qua DC Hub. ' || v_req.note))
    returning id into v_new;
  end if;

  update public.dc_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = v_actor.id, decided_at = now(), decision_note = v_note, request_id = v_new
   where id = p_id;
  perform app.dc_log(v_actor, jsonb_build_object('dc_request', p_id, 'approved', p_approve));
  return v_new;
end $$;

revoke all on function public.dc_request_add(jsonb) from public, anon, authenticated;
revoke all on function public.dc_request_withdraw(bigint) from public, anon, authenticated;
revoke all on function public.dc_request_decide(bigint, boolean, text) from public, anon;
grant execute on function public.dc_request_add(jsonb), public.dc_request_withdraw(bigint) to dc_viewer;
grant execute on function public.dc_request_decide(bigint, boolean, text) to authenticated, service_role;

-- Trang hub: thêm ffm, requests, candidates vào dữ liệu của 0081.
create or replace function public.dc_hub_view()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_hub  public.dc_hubs := app.dc_my_hub();
  v_site text := lower(btrim(v_hub.ffm_site));
  v_year int;
begin
  select max(f.year) into v_year from public.ffm_positions f
   where v_site <> '' and lower(btrim(f.site)) = v_site
     and f.year <= extract(year from now() at time zone 'Asia/Ho_Chi_Minh')::int;
  return (
    with mine as (
      select * from public.dc_staff where hub_id = v_hub.id
    ),
    near as (
      select s.* from public.dc_staff s
       where s.hub_id <> v_hub.id
         and (s.prev_id in (select id from mine) or s.id in (select prev_id from mine where prev_id is not null))
    ),
    visible as (
      select id, hub_id, emp_code, full_name, "position", rank, start_date, start_kind, end_date, end_kind, end_reason, prev_id from mine
      union all
      select id, hub_id, emp_code, full_name, "position", rank, start_date, start_kind, null, null, '', prev_id from near
    )
    select jsonb_build_object(
      'hub', jsonb_build_object('id', v_hub.id, 'code', v_hub.code, 'name', v_hub.name, 'ffm_site', v_hub.ffm_site),
      'hubs', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name)), '[]'::jsonb)
                 from public.dc_hubs h where h.id = v_hub.id or h.id in (select hub_id from near)),
      'staff', (select coalesce(jsonb_agg(to_jsonb(v) order by v.id), '[]'::jsonb) from visible v),
      'ffm', jsonb_build_object(
        'year', v_year,
        'positions', (
          select coalesce(jsonb_agg(jsonb_build_object(
                   'id', f.id, 'dept', f.dept, 'region', f.region, 'site', f.site, 'position', f."position",
                   'pic', '', 'rank', f.rank, 'ap', f.ap,
                   'weeks', (select coalesce(jsonb_object_agg(w.key, w.value - 'remark'), '{}'::jsonb) from jsonb_each(f.weeks) w)
                 ) order by f.id), '[]'::jsonb)
            from public.ffm_positions f
           where f.year = v_year and lower(btrim(f.site)) = v_site),
        'transfers', (
          select coalesce(jsonb_agg(jsonb_build_object(
                   'id', t.id, 'year', t.year, 'week', t.week, 'effective_date', t.effective_date, 'qty', t.qty, 'note', '',
                   'from', case when t.from_dept is null then null else
                     jsonb_build_object('dept', t.from_dept, 'region', t.from_region, 'site', t.from_site, 'position', t.from_position) end,
                   'to', case when t.to_dept is null then null else
                     jsonb_build_object('dept', t.to_dept, 'region', t.to_region, 'site', t.to_site, 'position', t.to_position) end
                 ) order by t.id), '[]'::jsonb)
            from public.ffm_transfers t
           where t.year = v_year and (lower(btrim(t.from_site)) = v_site or lower(btrim(t.to_site)) = v_site))),
      'requests', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'id', d.id, 'position', d."position", 'rank', d.rank, 'hc', d.hc, 'need_by', d.need_by, 'note', d.note,
                 'status', d.status, 'decision_note', d.decision_note,
                 'created', (d.created_at at time zone 'Asia/Ho_Chi_Minh')::date,
                 -- TA xóa yêu cầu bên tab Yêu cầu tuyển dụng → coi như đã hủy.
                 'state', case when d.status = 'approved' then coalesce(h.state, 'canceled') end
               ) order by d.id desc), '[]'::jsonb)
          from public.dc_requests d left join public.hiring_requests h on h.id = d.request_id
         where d.hub_id = v_hub.id),
      'candidates', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'request', d.id, 'name', r.full_name, 'source', r.sub_source,
                 'r1_date', r.r1_date, 'r1_time', r.r1_time, 'r1_status', r.r1_status,
                 'r2_date', r.r2_date, 'r2_time', r.r2_time, 'r2_status', r.r2_status,
                 'ob_date', r.ob_date, 'ob_status', r.ob_status
               ) order by d.id, r.id), '[]'::jsonb)
          from public.dc_requests d
          join public.hiring_request_links l on l.request_id = d.request_id
          join public.recruitment_records r on r.id = l.record_id and not r.is_archived
         where d.hub_id = v_hub.id))
  );
end $$;
revoke all on function public.dc_hub_view() from public, anon, authenticated;
grant execute on function public.dc_hub_view() to dc_viewer;

-- Dán "thay toàn bộ" từ Sheet không được xóa yêu cầu sinh ra từ DC Hub (kèm hồ sơ đã gắn).
create or replace function public.hiring_request_import(p_rows jsonb, p_replace boolean default false)
returns int language plpgsql set search_path = '' as $$
declare n int;
begin
  if not (select app.is_admin()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'p_rows must be a JSON array' using errcode = 'P0001';
  end if;
  if p_replace then
    delete from public.hiring_requests h
     where not exists (select 1 from public.dc_requests d where d.request_id = h.id);
  end if;
  insert into public.hiring_requests (dept, region, site, position, rank, hc, request_date, need_by, state, remarks)
  select btrim(coalesce(x->>'dept', '')), btrim(coalesce(x->>'region', '')), btrim(coalesce(x->>'site', '')),
         btrim(x->>'position'), btrim(coalesce(x->>'rank', '')),
         greatest(1, least(500, coalesce(nullif(x->>'hc', '')::int, 1))),
         (x->>'request_date')::date,
         case when nullif(x->>'need_by', '')::date >= (x->>'request_date')::date then nullif(x->>'need_by', '')::date end,
         case when x->>'state' in ('open', 'hold', 'canceled') then x->>'state' else 'open' end,
         btrim(coalesce(x->>'remarks', ''))
  from jsonb_array_elements(p_rows) x
  where length(btrim(coalesce(x->>'position', ''))) > 0 and nullif(x->>'request_date', '') is not null;
  get diagnostics n = row_count;
  return n;
end $$;
