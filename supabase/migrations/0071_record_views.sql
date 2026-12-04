-- 0071_record_views.sql – Ghi lại ai đã mở xem hồ sơ ứng viên nào, lúc nào (yêu cầu cải tiến, chốt 04/12/2026).
-- 1) record_views: một dòng mỗi lần mở. Không ai đọc / ghi trực tiếp bảng; chỉ qua RPC bên dưới.
-- 2) record_view_log(p_record_id): ghi lượt xem của người gọi nếu họ xem được hồ sơ (như rr_read).
--    Chống ghi lặp: cùng người, cùng hồ sơ, trong 10 phút thì bỏ qua.
-- 3) record_view_list(p_record_id, p_limit): CHỈ admin. Trả tổng số lượt và các lượt gần nhất (tên người xem, lúc xem).
-- Không đổi dữ liệu cũ. Hoàn tác: supabase/rollback/0071_record_views_rollback.sql.

create table public.record_views (
  id          bigint generated always as identity primary key,
  record_id   bigint not null references public.recruitment_records(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  viewed_at   timestamptz not null default now()
);
create index record_views_rec_idx on public.record_views (record_id, viewed_at desc);

alter table public.record_views enable row level security;
-- Không tạo policy cho authenticated: mọi truy cập qua RPC security definer bên dưới.
grant all on public.record_views to service_role;

create or replace function public.record_view_log(p_record_id bigint)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  -- Không xem được thì im lặng bỏ qua (không lộ việc hồ sơ có tồn tại hay không).
  if not exists (
    select 1 from public.recruitment_records r
    where r.id = p_record_id and not r.is_archived and app.can_see_record(r.pic)
  ) then
    return;
  end if;
  if exists (
    select 1 from public.record_views v
    where v.record_id = p_record_id and v.user_id = auth.uid() and v.viewed_at > now() - interval '10 minutes'
  ) then
    return;
  end if;
  insert into public.record_views (record_id, user_id) values (p_record_id, auth.uid());
end $$;

create or replace function public.record_view_list(p_record_id bigint, p_limit int default 10)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  res jsonb;
begin
  if not (select app.is_admin()) then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'Chỉ admin xem được lịch sử mở hồ sơ.';
  end if;
  select jsonb_build_object(
    'total', (select count(*) from public.record_views v where v.record_id = p_record_id),
    'last', coalesce((
      select jsonb_agg(jsonb_build_object('name', s.name, 'viewed_at', s.viewed_at) order by s.viewed_at desc)
      from (
        select coalesce(nullif(p.full_name, ''), p.username) as name, v.viewed_at
        from public.record_views v
        join public.profiles p on p.id = v.user_id
        where v.record_id = p_record_id
        order by v.viewed_at desc
        limit greatest(1, least(coalesce(p_limit, 10), 50))
      ) s
    ), '[]'::jsonb)
  ) into res;
  return res;
end $$;

revoke all on function public.record_view_log(bigint) from public, anon;
revoke all on function public.record_view_list(bigint, int) from public, anon;
grant execute on function public.record_view_log(bigint) to authenticated, service_role;
grant execute on function public.record_view_list(bigint, int) to authenticated, service_role;
