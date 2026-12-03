-- 0064_do_not_rehire.sql – Task 21: danh sách ứng viên không nên tuyển lại (chốt 03/12/2026, tài liệu thiết kế task 21).
--   * TA đề xuất từ hồ sơ, Admin duyệt; Admin tự đề xuất thì có hiệu lực ngay. Từ chối / gỡ vẫn giữ dòng (không ai xóa).
--   * Khớp theo SĐT (chuẩn hóa 9 số), email (thường, bỏ khoảng trắng) hoặc CCCD (hr_info.id_number). Không dùng họ tên.
--   * Lúc duyệt, chụp lại SĐT / email / CCCD của hồ sơ gốc; sau đó hồ sơ gốc sửa / lưu trữ thì danh sách vẫn giữ.
--   * Thời hạn: 12 tháng (mặc định) hoặc vĩnh viễn, Admin chọn khi duyệt. Hết hạn thì thôi cảnh báo, vẫn giữ lịch sử.
--   * Cảnh báo: rehire_check (form + Edge records-save), rehire_scan (Edge records-import), rehire_flags (cờ trong danh sách),
--     cờ "rehire" trong hộp thư ứng tuyển (app.app_json). Mọi lần đề xuất / duyệt / từ chối / gỡ ghi audit_logs (REHIRE).
-- Không sửa dữ liệu hồ sơ đang có. Chạy lại an toàn (create or replace / if not exists).

-- ============ bảng ============
create table if not exists public.do_not_rehire (
  id bigint generated always as identity primary key,
  record_id bigint references public.recruitment_records(id) on delete set null,
  candidate_code text not null default '',
  pic text not null default '',
  full_name text not null default '',
  phone text not null default '',       -- 9 số đã chuẩn hóa (app.rehire_phone)
  email text not null default '',       -- chữ thường, bỏ khoảng trắng (app.rehire_email)
  id_number text not null default '',   -- CCCD, bỏ khoảng trắng
  reason_group text not null check (reason_group in (
    'Gian lận hồ sơ / giấy tờ', 'Bỏ việc không báo', 'Vi phạm nội quy, kỷ luật', 'Thái độ không phù hợp', 'Khác')),
  note text not null check (btrim(note) <> '' and length(note) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'removed')),
  expires_at date,                      -- null = vĩnh viễn; chỉ có nghĩa khi status = 'active'
  proposed_by uuid references public.profiles(id),
  proposed_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_note text not null default '',
  removed_by uuid references public.profiles(id),
  removed_at timestamptz,
  remove_note text not null default ''
);
-- mỗi hồ sơ tối đa 1 đề xuất đang chờ / đang áp dụng
create unique index if not exists do_not_rehire_open_uq on public.do_not_rehire (record_id)
  where status in ('pending', 'active') and record_id is not null;
create index if not exists do_not_rehire_phone_idx on public.do_not_rehire (phone) where status = 'active' and phone <> '';
create index if not exists do_not_rehire_email_idx on public.do_not_rehire (email) where status = 'active' and email <> '';
create index if not exists do_not_rehire_idn_idx on public.do_not_rehire (id_number) where status = 'active' and id_number <> '';
create index if not exists do_not_rehire_status_idx on public.do_not_rehire (status, proposed_at desc);

alter table public.do_not_rehire enable row level security;
drop policy if exists dnr_read on public.do_not_rehire;
-- TA chỉ đọc đề xuất của chính mình; Admin đọc tất cả. Ghi CHỈ qua các RPC bên dưới (security definer).
create policy dnr_read on public.do_not_rehire for select to authenticated
  using ((select app.is_admin()) or proposed_by = (select auth.uid()));
revoke all on public.do_not_rehire from anon, authenticated;
grant select on public.do_not_rehire to authenticated;
grant all on public.do_not_rehire to service_role;

-- ============ chuẩn hóa ============
-- = shared/validation.ts normalizeAndValidatePhone (bỏ ký tự không phải số, +84 / 84 (11 số) / số 0 ở đầu)
create or replace function app.rehire_phone(p text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when d ~ '^84\d{9}$' then substr(d, 3)
    else regexp_replace(d, '^0+', '') end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x
$$;
create or replace function app.rehire_email(p text) returns text
language sql immutable set search_path = ''
as $$ select lower(regexp_replace(coalesce(p, ''), '\s', '', 'g')) $$;
create or replace function app.rehire_idn(p text) returns text
language sql immutable set search_path = ''
as $$ select upper(regexp_replace(coalesce(p, ''), '\s', '', 'g')) $$;

-- Dòng đang có hiệu lực khớp 1 trong 3 khóa. matched_by: mảng 'phone' / 'email' / 'cccd'.
create or replace function app.rehire_find(p_phone text, p_email text, p_idn text, p_exclude_record bigint)
returns table (entry public.do_not_rehire, matched_by text[])
language sql stable security definer set search_path = ''
as $$
  with k as (select app.rehire_phone(p_phone) as ph, app.rehire_email(p_email) as em, app.rehire_idn(p_idn) as idn)
  select d, array_remove(array[
           case when k.ph <> '' and d.phone = k.ph then 'phone' end,
           case when k.em <> '' and d.email = k.em then 'email' end,
           case when k.idn <> '' and d.id_number = k.idn then 'cccd' end], null)
    from public.do_not_rehire d, k
   where d.status = 'active'
     and (d.expires_at is null or d.expires_at >= public.rr_today())
     and (p_exclude_record is null or d.record_id is distinct from p_exclude_record)
     and ((k.ph <> '' and d.phone = k.ph) or (k.em <> '' and d.email = k.em) or (k.idn <> '' and d.id_number = k.idn))
   order by d.reviewed_at desc nulls last, d.id desc
$$;
revoke all on function app.rehire_find(text, text, text, bigint) from public, anon, authenticated;

-- JSON 1 dòng danh sách. p_full: Admin / người đề xuất xem đủ (người duyệt, ghi chú duyệt...).
-- Mã hồ sơ gốc chỉ hiện khi người xem quản lý được PIC đó (giống check_phone).
create or replace function app.rehire_json(d public.do_not_rehire, p_full boolean) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', d.id, 'full_name', d.full_name, 'reason_group', d.reason_group, 'note', d.note, 'status',
    case when d.status = 'active' and d.expires_at is not null and d.expires_at < public.rr_today() then 'expired' else d.status end,
    'expires_at', coalesce(d.expires_at::text, ''),
    'approved_at', coalesce(d.reviewed_at::text, ''),
    'record_id', case when p_full or app.is_admin() or app.can_manage_pic(nullif(d.pic, '')) then d.record_id end,
    'candidate_code', case when p_full or app.is_admin() or app.can_manage_pic(nullif(d.pic, '')) then d.candidate_code else '' end)
  || case when p_full then jsonb_build_object(
    'pic', d.pic, 'phone', d.phone, 'email', d.email, 'id_number', d.id_number,
    'proposed_by', coalesce(app.username(d.proposed_by), ''), 'proposed_at', d.proposed_at,
    'reviewed_by', coalesce(app.username(d.reviewed_by), ''), 'review_note', d.review_note,
    'removed_by', coalesce(app.username(d.removed_by), ''), 'removed_at', coalesce(d.removed_at::text, ''), 'remove_note', d.remove_note)
  else '{}'::jsonb end
$$;
revoke all on function app.rehire_json(public.do_not_rehire, boolean) from public, anon, authenticated;

create or replace function app.rehire_audit(p_me public.profiles, p_record bigint, p_code text, p_text text) returns void
language sql volatile security definer set search_path = ''
as $$
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (p_me.id, p_me.username, p_me.role, 'REHIRE', p_record, coalesce(p_code, ''),
          jsonb_build_object('Không tuyển lại', jsonb_build_object('old', '', 'new', p_text)))
$$;
revoke all on function app.rehire_audit(public.profiles, bigint, text, text) from public, anon, authenticated;

create or replace function app.rehire_me() returns public.profiles
language plpgsql stable security definer set search_path = ''
as $$
declare me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid() and active;
  if me.id is null then
    raise exception 'FORBIDDEN' using errcode = 'PT403', detail = 'Tài khoản không tồn tại hoặc đã bị khóa.';
  end if;
  return me;
end $$;
revoke all on function app.rehire_me() from public, anon, authenticated;

-- ============ kiểm tra (form, Edge records-save) ============
-- Người đăng nhập (mọi TA) hoặc service_role. Trả dòng đang áp dụng: tên, nhóm lý do, ghi chú, ngày duyệt, khớp theo gì.
create or replace function public.rehire_check(p_phone text default '', p_email text default '', p_id_number text default '',
                                               p_exclude_id bigint default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is not null then perform app.rehire_me(); end if;
  return jsonb_build_object('matches', coalesce((
    select jsonb_agg(app.rehire_json(f.entry, false) || jsonb_build_object('matched_by', to_jsonb(f.matched_by)))
      from (select * from app.rehire_find(p_phone, p_email, p_id_number, p_exclude_id) limit 10) f), '[]'::jsonb));
end $$;

-- Nhập Excel: p_items [{key, phone, email, id_number}] -> [{key, reason_group, matched_by}]. Chỉ service_role.
create or replace function public.rehire_scan(p_items jsonb) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', i.value -> 'key', 'reason_group', f.reason_group, 'matched_by', to_jsonb(f.matched_by))
                            order by i.ord), '[]'::jsonb)
    from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) with ordinality i(value, ord)
    cross join lateral (
      select (x.entry).reason_group, x.matched_by
        from app.rehire_find(i.value ->> 'phone', i.value ->> 'email', i.value ->> 'id_number', null) x limit 1) f
$$;

-- Cờ đỏ trong danh sách hồ sơ: {"<id>": {reason_group, matched_by}} cho các hồ sơ người gọi xem được.
-- Bỏ qua dòng mà chính hồ sơ đó là hồ sơ gốc? KHÔNG: hồ sơ gốc cũng hiện cờ (đã vào danh sách).
create or replace function public.rehire_flags(p_ids bigint[]) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_object_agg(r.id::text, jsonb_build_object('reason_group', f.reason_group, 'matched_by', to_jsonb(f.matched_by))), '{}'::jsonb)
    from public.recruitment_records r
    left join public.hr_info h on h.record_id = r.id
    cross join lateral (
      select (x.entry).reason_group, x.matched_by
        from app.rehire_find(r.phone, r.email, h.id_number, null) x limit 1) f
   where r.id = any ((coalesce(p_ids, '{}'::bigint[]))[1:1000]) and app.can_see_record(r.pic)
$$;

-- ============ thao tác ============
create or replace function public.rehire_propose(p_record_id bigint, p_reason_group text, p_note text, p_permanent boolean default false)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me public.profiles := app.rehire_me();
  r public.recruitment_records;
  v_idn text;
  d public.do_not_rehire;
  v_admin boolean := me.role = 'admin';
begin
  select * into r from public.recruitment_records where id = p_record_id;
  if r.id is null or not app.can_see_record(r.pic) then
    raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Không tìm thấy hồ sơ ứng viên.';
  end if;
  if btrim(coalesce(p_note, '')) = '' then
    raise exception 'INVALID_FIELD' using errcode = 'PT422', detail = 'Cần ghi chú sự việc.';
  end if;
  if exists (select 1 from public.do_not_rehire x where x.record_id = r.id and x.status in ('pending', 'active')) then
    raise exception 'ALREADY_LISTED' using errcode = 'PT409', detail = 'Hồ sơ này đã có đề xuất đang chờ duyệt hoặc đang áp dụng.';
  end if;
  select h.id_number into v_idn from public.hr_info h where h.record_id = r.id;
  if app.rehire_phone(r.phone) = '' and app.rehire_email(r.email) = '' and app.rehire_idn(v_idn) = '' then
    raise exception 'NO_IDENTIFIER' using errcode = 'PT422', detail = 'Hồ sơ chưa có SĐT, email hoặc CCCD nên không thể nhận ra khi nhập lại.';
  end if;
  begin
    insert into public.do_not_rehire (record_id, candidate_code, pic, full_name, phone, email, id_number, reason_group, note,
                                      status, expires_at, proposed_by, reviewed_by, reviewed_at)
    values (r.id, r.candidate_code, coalesce(r.pic, ''), r.full_name, app.rehire_phone(r.phone), app.rehire_email(r.email),
            app.rehire_idn(v_idn), p_reason_group, btrim(p_note),
            case when v_admin then 'active' else 'pending' end,
            case when v_admin and not coalesce(p_permanent, false) then (public.rr_today() + interval '12 months')::date end,
            me.id, case when v_admin then me.id end, case when v_admin then now() end)
    returning * into d;
  exception when check_violation then
    raise exception 'INVALID_FIELD' using errcode = 'PT422', detail = 'Nhóm lý do hoặc ghi chú không hợp lệ.';
  end;
  perform app.rehire_audit(me, r.id, r.candidate_code,
    case when v_admin then 'Đưa vào danh sách (' || case when d.expires_at is null then 'vĩnh viễn' else 'đến ' || to_char(d.expires_at, 'DD/MM/YYYY') end || ')'
         else 'Đề xuất' end || ': ' || d.reason_group || ' – ' || d.note);
  return app.rehire_json(d, true);
end $$;

-- Admin duyệt (p_approve) hoặc từ chối (bắt buộc ghi lý do). Duyệt thì chụp lại SĐT / email / CCCD mới nhất của hồ sơ gốc.
create or replace function public.rehire_review(p_id bigint, p_approve boolean, p_note text default '', p_permanent boolean default false)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me public.profiles := app.require_admin();
  d public.do_not_rehire;
  r public.recruitment_records;
  v_idn text;
begin
  select * into d from public.do_not_rehire where id = p_id for update;
  if d.id is null then raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Không tìm thấy đề xuất.'; end if;
  if d.status <> 'pending' then
    raise exception 'NOT_PENDING' using errcode = 'PT409', detail = 'Đề xuất này đã được xử lý.';
  end if;
  if not p_approve and btrim(coalesce(p_note, '')) = '' then
    raise exception 'INVALID_FIELD' using errcode = 'PT422', detail = 'Cần ghi lý do từ chối.';
  end if;
  if p_approve then
    select * into r from public.recruitment_records where id = d.record_id;
    if r.id is not null then
      select h.id_number into v_idn from public.hr_info h where h.record_id = r.id;
      d.phone := coalesce(nullif(app.rehire_phone(r.phone), ''), d.phone);
      d.email := coalesce(nullif(app.rehire_email(r.email), ''), d.email);
      d.id_number := coalesce(nullif(app.rehire_idn(v_idn), ''), d.id_number);
      d.full_name := coalesce(nullif(r.full_name, ''), d.full_name);
    end if;
    update public.do_not_rehire set status = 'active', phone = d.phone, email = d.email, id_number = d.id_number, full_name = d.full_name,
           expires_at = case when coalesce(p_permanent, false) then null else (public.rr_today() + interval '12 months')::date end,
           reviewed_by = me.id, reviewed_at = now(), review_note = btrim(coalesce(p_note, ''))
     where id = d.id returning * into d;
  else
    update public.do_not_rehire set status = 'rejected', reviewed_by = me.id, reviewed_at = now(), review_note = btrim(p_note)
     where id = d.id returning * into d;
  end if;
  perform app.rehire_audit(me, d.record_id, d.candidate_code,
    case when p_approve then 'Duyệt (' || case when d.expires_at is null then 'vĩnh viễn' else 'đến ' || to_char(d.expires_at, 'DD/MM/YYYY') end || ')'
         else 'Từ chối: ' || d.review_note end || ' – ' || d.full_name);
  return app.rehire_json(d, true);
end $$;

-- Admin gỡ khỏi danh sách (bắt buộc ghi lý do)
create or replace function public.rehire_remove(p_id bigint, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me public.profiles := app.require_admin();
  d public.do_not_rehire;
begin
  if btrim(coalesce(p_note, '')) = '' then
    raise exception 'INVALID_FIELD' using errcode = 'PT422', detail = 'Cần ghi lý do gỡ.';
  end if;
  update public.do_not_rehire set status = 'removed', removed_by = me.id, removed_at = now(), remove_note = btrim(p_note)
   where id = p_id and status = 'active' returning * into d;
  if d.id is null then
    raise exception 'NOT_ACTIVE' using errcode = 'PT409', detail = 'Dòng này không còn trong danh sách đang áp dụng.';
  end if;
  perform app.rehire_audit(me, d.record_id, d.candidate_code, 'Gỡ khỏi danh sách: ' || d.remove_note || ' – ' || d.full_name);
  return app.rehire_json(d, true);
end $$;

-- ============ đọc ============
-- Trang Admin: p_tab 'pending' | 'active' | 'closed' (từ chối, đã gỡ, hết hạn). p_q: tìm theo tên hoặc SĐT.
create or replace function public.rehire_admin_list(p_tab text default 'pending', p_q text default '') returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  me public.profiles := app.require_admin();
  q text := btrim(coalesce(p_q, ''));
  qp text := app.rehire_phone(p_q);
  td date := public.rr_today();
begin
  return jsonb_build_object(
    'counts', (select jsonb_build_object(
        'pending', count(*) filter (where status = 'pending'),
        'active', count(*) filter (where status = 'active' and (expires_at is null or expires_at >= td)),
        'closed', count(*) filter (where status in ('rejected', 'removed') or (status = 'active' and expires_at < td)))
      from public.do_not_rehire),
    'items', coalesce((select jsonb_agg(app.rehire_json(d, true) order by d.id desc) from (
        select * from public.do_not_rehire d
         where case coalesce(p_tab, 'pending')
                 when 'active' then d.status = 'active' and (d.expires_at is null or d.expires_at >= td)
                 when 'closed' then d.status in ('rejected', 'removed') or (d.status = 'active' and d.expires_at < td)
                 else d.status = 'pending' end
           and (q = '' or d.full_name ilike '%' || q || '%' or d.candidate_code ilike '%' || q || '%'
                or (length(qp) >= 6 and d.phone like '%' || qp || '%'))
         order by d.id desc limit 500) d), '[]'::jsonb));
end $$;

-- Trong hồ sơ: đề xuất gần nhất của hồ sơ này (trạng thái, nhóm, ghi chú, lý do Admin). null = chưa có.
create or replace function public.rehire_for_record(p_record_id bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_pic text;
  d public.do_not_rehire;
begin
  perform app.rehire_me();
  select r.pic into v_pic from public.recruitment_records r where r.id = p_record_id;
  if not found or not app.can_see_record(v_pic) then return null; end if;
  select * into d from public.do_not_rehire x where x.record_id = p_record_id order by x.id desc limit 1;
  if d.id is null then return null; end if;
  return app.rehire_json(d, true);
end $$;

-- Chuông: Admin = số đề xuất chờ duyệt; TA = đề xuất của mình được duyệt / từ chối trong 7 ngày qua.
create or replace function public.rehire_notices() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare me public.profiles := app.rehire_me();
begin
  return jsonb_build_object(
    'pending', case when me.role = 'admin' then (select count(*) from public.do_not_rehire where status = 'pending') else 0 end,
    'reviewed', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'record_id', d.record_id, 'candidate_code', d.candidate_code,
                            'full_name', d.full_name, 'status', d.status, 'review_note', d.review_note, 'reviewed_at', d.reviewed_at)
                            order by d.reviewed_at desc)
                          from (select * from public.do_not_rehire x
                                 where x.proposed_by = me.id and x.reviewed_by is distinct from me.id
                                   and x.status in ('active', 'rejected') and x.reviewed_at >= now() - interval '7 days'
                                 order by x.reviewed_at desc limit 20) d), '[]'::jsonb));
end $$;

revoke all on function public.rehire_check(text, text, text, bigint), public.rehire_scan(jsonb), public.rehire_flags(bigint[]),
  public.rehire_propose(bigint, text, text, boolean), public.rehire_review(bigint, boolean, text, boolean), public.rehire_remove(bigint, text),
  public.rehire_admin_list(text, text), public.rehire_for_record(bigint), public.rehire_notices() from public, anon;
grant execute on function public.rehire_check(text, text, text, bigint), public.rehire_flags(bigint[]),
  public.rehire_propose(bigint, text, text, boolean), public.rehire_review(bigint, boolean, text, boolean), public.rehire_remove(bigint, text),
  public.rehire_admin_list(text, text), public.rehire_for_record(bigint), public.rehire_notices() to authenticated, service_role;
revoke all on function public.rehire_scan(jsonb) from authenticated;
grant execute on function public.rehire_scan(jsonb) to service_role;
grant execute on function app.rehire_phone(text), app.rehire_email(text), app.rehire_idn(text) to authenticated, service_role;
revoke all on function app.rehire_phone(text), app.rehire_email(text), app.rehire_idn(text) from public, anon;

-- ============ hộp thư ứng tuyển (form công khai): thêm cờ "rehire" ============
-- Như 0024 + 'rehire': nhóm lý do nếu SĐT / email khớp danh sách đang áp dụng (ứng viên không được báo gì).
create or replace function app.app_json(a public.applications) returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id, 'key', a.id::text, 'created_at', a.created_at, 'pic', coalesce(a.pic, ''),
    'full_name', a.full_name, 'phone', a.phone, 'email', a.email, 'area', a.area, 'note', a.note,
    'cv_name', case when coalesce(a.cv_drive_file_id, '') <> '' then coalesce(nullif(a.cv_file_name, ''), 'CV') else '' end,
    'status', app.app_status_ui(a.status),
    'candidate_code', coalesce((select r.candidate_code from public.recruitment_records r where r.id = a.record_id), ''),
    'handled_by', coalesce((select p.username from public.profiles p where p.id = a.handled_by), ''),
    'handled_at', coalesce(a.handled_at::text, ''),
    -- cùng SĐT đã có trong danh sách ứng viên (cùng luật danh sách: cùng SĐT = cùng người). TA chỉ thấy mã hồ sơ của mình.
    'dup', (select case when count(*) = 0 then null
                        when app.is_admin() then jsonb_build_object('count', count(*),
                               'codes', jsonb_agg(r.candidate_code || case when coalesce(r.pic, '') <> '' then ' (' || r.pic || ')' else '' end order by r.id))
                        else jsonb_build_object('count', count(*),
                               'codes', coalesce(jsonb_agg(r.candidate_code order by r.id) filter (where r.pic is not null and r.pic = app.my_pic()), '[]'::jsonb)) end
              from public.recruitment_records r where r.phone = a.phone and a.phone <> '' and not r.is_archived),
    'rehire', (select (x.entry).reason_group from app.rehire_find(a.phone, a.email, '', null) x limit 1))
$$;
revoke all on function app.app_json(public.applications) from public, anon;
