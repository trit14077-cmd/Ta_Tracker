-- 0081_dc_accounts: DC Hub giai đoạn 2 – tài khoản riêng cho DC, chỉ xem hub của mình.
--  - Tài khoản DC là user GoTrue có auth.users.role = 'dc_viewer' và KHÔNG có dòng trong public.profiles.
--    PostgREST chuyển sang vai trò database dc_viewer: không có quyền trên bảng nào, chỉ gọi được dc_hub_view().
--    Mọi policy "to authenticated" không áp cho nó; mọi hàm khác đã thu quyền PUBLIC (security_audit mục 4).
--  - dc_accounts: tài khoản nào thuộc DC nào. Ghi: chỉ Edge admin-users (service_role). Đọc: chỉ admin.
-- Hoàn tác: supabase/rollback/0081_dc_accounts_rollback.sql.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'dc_viewer') then create role dc_viewer nologin noinherit; end if;
  -- PostgREST đăng nhập bằng authenticator nên cần được chuyển sang dc_viewer (CI không có role này).
  if exists (select 1 from pg_roles where rolname = 'authenticator') then grant dc_viewer to authenticator; end if;
end $$;
grant usage on schema public to dc_viewer;

create table public.dc_accounts (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  hub_id     bigint not null references public.dc_hubs(id),
  username   text not null unique check (username ~ '^[a-z0-9._-]{3,40}$'),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create index dc_accounts_hub_idx on public.dc_accounts (hub_id);
alter table public.dc_accounts enable row level security;
create policy dc_accounts_read on public.dc_accounts for select to authenticated using ((select app.is_admin()));
revoke all on public.dc_accounts from anon, authenticated;
grant select on public.dc_accounts to authenticated;
grant all on public.dc_accounts to service_role;

-- Dữ liệu trang hub của người đang đăng nhập. Không nhận tham số: DC nào là do tài khoản quyết định.
-- staff: các giai đoạn tại DC này, kèm giai đoạn liền trước / liền sau ở DC khác (để biết chuyển từ đâu, đi đâu).
-- Dòng của DC khác không kèm thông tin kết thúc.
create or replace function public.dc_hub_view()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_hub public.dc_hubs;
begin
  select h.* into v_hub from public.dc_accounts a join public.dc_hubs h on h.id = a.hub_id
   where a.user_id = auth.uid() and a.active and h.enabled;
  if v_hub.id is null then raise exception 'FORBIDDEN' using errcode = 'PT403'; end if;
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
      'hub', jsonb_build_object('id', v_hub.id, 'code', v_hub.code, 'name', v_hub.name),
      'hubs', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name)), '[]'::jsonb)
                 from public.dc_hubs h where h.id = v_hub.id or h.id in (select hub_id from near)),
      'staff', (select coalesce(jsonb_agg(to_jsonb(v) order by v.id), '[]'::jsonb) from visible v))
  );
end $$;
revoke all on function public.dc_hub_view() from public, anon, authenticated;
grant execute on function public.dc_hub_view() to dc_viewer;
