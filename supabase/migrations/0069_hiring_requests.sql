-- 0069_hiring_requests.sql – Task 38: theo dõi yêu cầu tuyển dụng theo phòng ban (khối văn phòng / quản lý, cấp 3–5).
-- Nguồn mẫu: file "BO_recruitment" (Function, Region, Unit, Position, Rank, Status, Hiring request, Request Time,
-- Requested Filled Time, CVs … OB, Waiting OB, GAP, Remarks). Chốt 04/12/2026:
--   * Số phễu KHÔNG nhập tay: đếm từ hồ sơ ứng viên được gắn vào yêu cầu (hiring_request_links, 1 hồ sơ ↔ tối đa 1 yêu cầu).
--   * Chỉ số (tính ở shared/hiringRequests.ts): On time rate, Time to fill, Accept offer rate.
-- 1) hiring_requests: mọi tài khoản đăng nhập xem; chỉ admin thêm / sửa / xóa / dán từ Google Sheets (hiring_request_import).
-- 2) hiring_request_links: gắn / gỡ qua hiring_request_link – chỉ với hồ sơ người gọi xem được (như rr_read).
--    Đọc trực tiếp bảng nối: chỉ dòng của hồ sơ mình xem được.
-- 3) hiring_request_stats(): số đếm theo yêu cầu, KHÔNG trả tên / mã ứng viên, nên ai đăng nhập cũng gọi được.
--    Offer = R2 Passed; Nhận việc = OB Joined; Từ chối offer = R2 Passed + OB Canceled / Noshow; Chờ OB = R2 Passed, OB chưa có kết quả.
-- Không đổi dữ liệu cũ. Hoàn tác: supabase/rollback/0069_hiring_requests_rollback.sql.

-- ============ 1) yêu cầu tuyển ============
create table public.hiring_requests (
  id bigint generated always as identity primary key,
  dept text not null default '',          -- Function / phòng ban
  region text not null default '',
  site text not null default '',          -- Unit: Head Office, DC Khánh Hòa…
  position text not null check (length(btrim(position)) > 0),
  rank text not null default '',
  hc int not null default 1 check (hc between 1 and 500),   -- Hiring request: số người cần tuyển
  request_date date not null,
  need_by date,                           -- Requested Filled Time: hạn cần có người
  state text not null default 'open' check (state in ('open', 'hold', 'canceled')),
  remarks text not null default '',
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (need_by is null or need_by >= request_date)
);
create index hiring_requests_dept_idx on public.hiring_requests (dept);

alter table public.hiring_requests enable row level security;
create policy hreq_read on public.hiring_requests for select to authenticated using (true);
create policy hreq_admin on public.hiring_requests for all to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));
grant select, insert, update, delete on public.hiring_requests to authenticated;
grant all on public.hiring_requests to service_role;

create or replace function public.hiring_requests_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.hiring_requests_touch() from public, anon, authenticated;
create trigger hiring_requests_touch before update on public.hiring_requests
  for each row execute function public.hiring_requests_touch();

-- ============ 2) hồ sơ gắn vào yêu cầu ============
create table public.hiring_request_links (
  record_id bigint primary key references public.recruitment_records(id) on delete cascade,
  request_id bigint not null references public.hiring_requests(id) on delete cascade,
  linked_by uuid references public.profiles(id) on delete set null default auth.uid(),
  linked_at timestamptz not null default now()
);
create index hiring_request_links_req_idx on public.hiring_request_links (request_id);

alter table public.hiring_request_links enable row level security;
create policy hrl_read on public.hiring_request_links for select to authenticated
  using (exists (select 1 from public.recruitment_records r where r.id = record_id));   -- rr_read của người gọi
grant select on public.hiring_request_links to authenticated;
grant all on public.hiring_request_links to service_role;

-- Gắn (p_on = true) hoặc gỡ các hồ sơ khỏi một yêu cầu. Chỉ hồ sơ người gọi xem được; hồ sơ đang gắn yêu cầu khác
-- thì chuyển sang yêu cầu này. Trả về số hồ sơ đã đổi.
create or replace function public.hiring_request_link(p_request_id bigint, p_record_ids bigint[], p_on boolean default true)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare
  n int;
  bad int;
begin
  if auth.uid() is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not exists (select 1 from public.hiring_requests where id = p_request_id) then
    raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Không tìm thấy yêu cầu tuyển.';
  end if;
  if coalesce(array_length(p_record_ids, 1), 0) = 0 then return 0; end if;
  if array_length(p_record_ids, 1) > 500 then
    raise exception 'TOO_MANY' using errcode = 'PT400', detail = 'Mỗi lần gắn tối đa 500 hồ sơ.';
  end if;
  select count(*) into bad
  from unnest(p_record_ids) x(id)
  where not exists (
    select 1 from public.recruitment_records r
    where r.id = x.id and not r.is_archived and app.can_see_record(r.pic)
  );
  if bad > 0 then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'Có hồ sơ bạn không được xem.';
  end if;
  if p_on then
    insert into public.hiring_request_links (record_id, request_id)
    select distinct x.id, p_request_id from unnest(p_record_ids) x(id)
    on conflict (record_id) do update
      set request_id = excluded.request_id, linked_by = auth.uid(), linked_at = now()
      where public.hiring_request_links.request_id is distinct from excluded.request_id;
  else
    delete from public.hiring_request_links where request_id = p_request_id and record_id = any (p_record_ids);
  end if;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.hiring_request_link(bigint, bigint[], boolean) from public, anon;
grant execute on function public.hiring_request_link(bigint, bigint[], boolean) to authenticated, service_role;

-- ============ 3) số đếm theo yêu cầu ============
create or replace function public.hiring_request_stats()
returns table (
  request_id bigint,
  cvs int,            -- hồ sơ đã gắn
  r1 int,             -- đã vào vòng 1 (có ngày / kết quả R1)
  r2 int,             -- đã vào vòng 2
  offer int,          -- R2 Passed
  joined int,         -- OB Joined
  waiting_ob int,     -- R2 Passed, OB chưa có kết quả
  offer_rejected int, -- R2 Passed, OB Canceled / Noshow
  joined_dates date[] -- ngày OB của người đã nhận việc, tăng dần (tính ngày đủ người)
)
language sql stable security definer set search_path = '' as $$
  select l.request_id,
         count(*)::int,
         count(*) filter (where r.r1_date is not null or r.r1_status <> '')::int,
         count(*) filter (where r.r2_date is not null or r.r2_status <> '')::int,
         count(*) filter (where r.r2_status = 'Passed')::int,
         count(*) filter (where r.ob_status = 'Joined')::int,
         count(*) filter (where r.r2_status = 'Passed' and r.ob_status not in ('Joined', 'Canceled', 'Noshow'))::int,
         count(*) filter (where r.r2_status = 'Passed' and r.ob_status in ('Canceled', 'Noshow'))::int,
         coalesce(array_agg(r.ob_date order by r.ob_date) filter (where r.ob_status = 'Joined' and r.ob_date is not null), '{}')
  from public.hiring_request_links l
  join public.recruitment_records r on r.id = l.record_id and not r.is_archived
  where auth.uid() is not null
  group by l.request_id
$$;
revoke all on function public.hiring_request_stats() from public, anon;
grant execute on function public.hiring_request_stats() to authenticated, service_role;

-- ============ 4) dán từ Google Sheets (admin) ============
-- p_rows: [{dept, region, site, position, rank, hc, request_date, need_by, state, remarks}], ngày dạng YYYY-MM-DD
-- (màn hình đã đổi từ M/D/YYYY). p_replace = true: xóa hết yêu cầu (và các liên kết) rồi nạp lại. Trả về số dòng đã nạp.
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
    delete from public.hiring_requests where true;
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
revoke all on function public.hiring_request_import(jsonb, boolean) from public, anon;
grant execute on function public.hiring_request_import(jsonb, boolean) to authenticated, service_role;
