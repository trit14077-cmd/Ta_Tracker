-- 0118_dup_candidate_view.sql – TA xem được đầy đủ hồ sơ TRÙNG của TA khác (kể cả TA đã nghỉ), chỉ xem.
-- Trước đây hồ sơ của PIC khác bị ẩn hoàn toàn khi báo trùng, nên TA không biết hỏi ai và ứng viên đang ở vòng nào.
-- 1) check_phone / check_email / check_cccd: trả mã, tên, PIC thật của hồ sơ trùng, thêm `mine` (người gọi quản lý hồ sơ)
--    và `ta_off` (không còn tài khoản TA nào đang hoạt động mang PIC đó).
--    check_emp_id giữ nguyên phần ẩn: mã nhân viên là số chạy, có thể dò lần lượt.
-- 2) dup_of_record(id): các hồ sơ trùng SĐT / email / CCCD với một hồ sơ mà người gọi xem được.
-- 3) dup_open(id, phone, email, via): mở một hồ sơ trùng. Phải nêu đúng SĐT / email của hồ sơ đó, hoặc `via` là hồ sơ
--    người gọi xem được và trùng với nó. Ghi lượt xem vào record_views và cấp quyền tải file 1 giờ (dup_view_grants).
-- 4) file_open: cho tải CV và giấy tờ khi còn quyền ở (3). KHÔNG gồm Salary Proposal, Payslips.
-- Không đổi RLS, không cho sửa. Hoàn tác: supabase/rollback/0118_dup_candidate_view_rollback.sql.

create table public.dup_view_grants (
  user_id    uuid   not null references public.profiles(id) on delete cascade,
  record_id  bigint not null references public.recruitment_records(id) on delete cascade,
  expires_at timestamptz not null,
  primary key (user_id, record_id)
);
alter table public.dup_view_grants enable row level security;
revoke all on public.dup_view_grants from anon, authenticated;
grant all on public.dup_view_grants to service_role;

create or replace function app.is_active_user() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.active and p.role in ('admin', 'pic')) $$;

create or replace function app.dup_row(r public.recruitment_records) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'candidate_code', r.candidate_code, 'full_name', r.full_name, 'pic', coalesce(r.pic, ''),
    'position', r.position, 'created_at', r.created_at,
    'mine', app.can_see_record(r.pic),
    'ta_off', coalesce(r.pic, '') <> '' and not exists (
      select 1 from public.profiles p where p.pic_code = r.pic and p.role = 'pic' and p.active))
$$;

create or replace function app.dup_granted(p_user uuid, p_record_id bigint, p_kind text, p_file_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_file_id is null and p_kind not in ('salary_proposal', 'payslip')
     and exists (select 1 from public.dup_view_grants g join public.recruitment_records r on r.id = g.record_id
                  where g.user_id = p_user and g.record_id = p_record_id and g.expires_at > now() and not r.is_archived)
$$;
revoke all on function app.is_active_user(), app.dup_row(public.recruitment_records),
  app.dup_granted(uuid, bigint, text, bigint) from public, anon, authenticated;

create or replace function public.check_phone(p_phone text, p_exclude_id bigint default null) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('duplicates', coalesce(jsonb_agg(item order by rid desc), '[]'::jsonb))
  from (
    select r.id as rid, app.dup_row(r) as item
      from public.recruitment_records r
     where app.is_active_user() and btrim(coalesce(p_phone, '')) <> '' and r.phone = btrim(p_phone)
       and (p_exclude_id is null or r.id <> p_exclude_id) and not r.is_archived
     order by r.id desc
     limit 10
  ) x
$$;

create or replace function public.check_email(p_email text, p_exclude_id bigint default null) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('duplicates', coalesce(jsonb_agg(item order by rid desc), '[]'::jsonb))
  from (
    select r.id as rid, app.dup_row(r) as item
      from public.recruitment_records r
     where app.is_active_user() and btrim(coalesce(p_email, '')) <> '' and lower(btrim(r.email)) = lower(btrim(p_email))
       and (p_exclude_id is null or r.id <> p_exclude_id) and not r.is_archived
     order by r.id desc
     limit 10
  ) x
$$;

create or replace function public.check_cccd(p_id_number text, p_exclude_id bigint default null) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('duplicates', coalesce(jsonb_agg(item order by rid desc), '[]'::jsonb))
  from (
    select r.id as rid, app.dup_row(r) as item
      from public.hr_info h join public.recruitment_records r on r.id = h.record_id
     where app.is_active_user() and btrim(coalesce(p_id_number, '')) <> '' and h.id_number = btrim(p_id_number)
       and (p_exclude_id is null or r.id <> p_exclude_id) and not r.is_archived
     order by r.id desc
     limit 10
  ) x
$$;

create or replace function public.dup_of_record(p_record_id bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  s public.recruitment_records;
  v_idn text;
  res jsonb;
begin
  select * into s from public.recruitment_records where id = p_record_id and not is_archived;
  if s.id is null or not app.can_see_record(s.pic) then
    return jsonb_build_object('duplicates', '[]'::jsonb);
  end if;
  select nullif(btrim(h.id_number), '') into v_idn from public.hr_info h where h.record_id = s.id;
  select jsonb_build_object('duplicates', coalesce(jsonb_agg(x.item order by x.rid desc), '[]'::jsonb)) into res
  from (
    select r.id as rid, app.dup_row(r) as item
      from public.recruitment_records r
     where r.id in (
             select a.id from public.recruitment_records a where s.phone <> '' and a.phone = s.phone
             union
             select b.id from public.recruitment_records b
              where btrim(s.email) <> '' and lower(btrim(b.email)) = lower(btrim(s.email))
             union
             select h.record_id from public.hr_info h where h.id_number <> '' and h.id_number = v_idn)
       and r.id <> s.id and not r.is_archived
     order by r.id desc
     limit 20
  ) x;
  return res;
end $$;

create or replace function public.dup_open(p_id bigint, p_phone text default null, p_email text default null, p_via bigint default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r public.recruitment_records;
  v_ok boolean;
begin
  if not app.is_active_user() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into r from public.recruitment_records where id = p_id and not is_archived;
  v_ok := r.id is not null and (
    app.can_see_record(r.pic)
    or (btrim(coalesce(p_phone, '')) <> '' and r.phone = btrim(p_phone))
    or (btrim(coalesce(p_email, '')) <> '' and lower(btrim(r.email)) = lower(btrim(p_email)))
    or (p_via is not null and public.dup_of_record(p_via) -> 'duplicates' @> jsonb_build_array(jsonb_build_object('id', p_id))));
  if v_ok is not true then
    raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Không tìm thấy hồ sơ ứng viên.';
  end if;

  insert into public.dup_view_grants (user_id, record_id, expires_at) values (auth.uid(), r.id, now() + interval '1 hour')
  on conflict (user_id, record_id) do update set expires_at = excluded.expires_at;
  -- Như record_view_log (0071): cùng người, cùng hồ sơ trong 10 phút chỉ ghi một lần.
  insert into public.record_views (record_id, user_id)
  select r.id, auth.uid()
   where not exists (select 1 from public.record_views v
                      where v.record_id = r.id and v.user_id = auth.uid() and v.viewed_at > now() - interval '10 minutes');

  return jsonb_build_object(
    'record', (select to_jsonb(v) from public.v_records v where v.id = r.id),
    'ta_off', app.dup_row(r) -> 'ta_off',
    'history', public.stage_history(r.id),
    'comments', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'author', c.author_username, 'body', c.body, 'at', c.created_at)
                                           order by c.created_at desc, c.id desc)
                            from public.comments c where c.record_id = r.id), '[]'::jsonb));
end $$;

revoke all on function public.check_phone(text, bigint), public.check_email(text, bigint), public.check_cccd(text, bigint),
  public.dup_of_record(bigint), public.dup_open(bigint, text, text, bigint) from public, anon;
grant execute on function public.check_phone(text, bigint), public.check_email(text, bigint), public.check_cccd(text, bigint),
  public.dup_of_record(bigint), public.dup_open(bigint, text, text, bigint) to authenticated, service_role;

-- file_open: thêm điều kiện quyền tạm; sai chuỗi thì dừng (không áp một nửa).
do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('public.file_open(uuid,bigint,text,bigint)'::regprocedure);
  n := replace(d, 'app.manages(v_actor.pic_code, v_rec.pic)',
                  '(app.manages(v_actor.pic_code, v_rec.pic) or app.dup_granted(v_actor.id, v_rec.id, p_kind, p_file_id))');
  if n = d then raise exception '0118: pattern not found in public.file_open'; end if;
  execute n;
end $mig$;
