-- 0134_jd_pages.sql – Trang tuyển dụng theo JD (yêu cầu 30/12/2026): TA upload JD, sửa chữ và ảnh, tự đăng; Admin gỡ được.
--  - Quyền: admin, hoặc tài khoản được admin tick quyền 'jd_pages' (profiles.allowed_tabs). Mặc định không ai thấy.
--  - Người có quyền xem được mọi trang (để lấy link với mã của mình), chỉ sửa trang của mình. Admin sửa và gỡ mọi trang.
--  - Trang Admin đã gỡ (removed): TA không đăng lại được, chỉ Admin mở lại.
--  - Ứng viên: Edge `apply` (op jd) đọc qua jd_public, chỉ trang đang đăng, chỉ các cột hiện trên trang.
--  - Đơn vẫn đi qua apply_insert như cũ; mã TA trên link quyết định đơn về ai.
-- Ảnh đã thu nhỏ trên trình duyệt (JPEG), lưu thẳng trong bảng.
-- Hoàn tác: supabase/rollback/0134_jd_pages_rollback.sql.

create table public.jd_pages (
  id           bigint generated always as identity primary key,
  code         text not null unique default left(replace(gen_random_uuid()::text, '-', ''), 16),
  pic          text not null default '',
  title        text not null default '' check (length(title) <= 150),
  position     text not null default '' check (length(position) <= 200),
  place        text not null default '' check (length(place) <= 200),
  pay          text not null default '' check (length(pay) <= 150),
  descr        text not null default '' check (length(descr) <= 6000),
  req          text not null default '' check (length(req) <= 6000),
  ben          text not null default '' check (length(ben) <= 6000),
  cover        text not null default '' check (cover = '' or (length(cover) <= 700000 and cover ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$')),
  photo        text not null default '' check (photo = '' or (length(photo) <= 700000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$')),
  status       text not null default 'draft' check (status in ('draft', 'published', 'removed')),
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  published_at timestamptz
);
alter table public.jd_pages enable row level security;  -- không policy: chỉ qua hàm definer
revoke all on public.jd_pages from public, anon, authenticated;

create or replace function app.require_jd_pages() returns public.profiles
language plpgsql stable security definer set search_path = ''
as $$
declare me public.profiles;
begin
  select * into me from public.profiles p where p.id = (select auth.uid()) and p.active;
  if me.id is null or not (me.role = 'admin' or (me.role = 'pic' and coalesce(me.pic_code, '') <> '' and 'jd_pages' = any (coalesce(me.allowed_tabs, '{}')))) then
    raise exception 'FORBIDDEN' using errcode = 'PT403', detail = 'Tài khoản chưa được cấp quyền Trang tuyển dụng.';
  end if;
  return me;
end $$;
revoke all on function app.require_jd_pages() from public, anon, authenticated;

create or replace function app.jd_position_ok(p text) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.dropdown_options o where o.list_key = 'position' and o.active and o.value = p) $$;
revoke all on function app.jd_position_ok(text) from public, anon, authenticated;

-- khóa dòng để sửa; TA chỉ của mình
create or replace function app.jd_page_own(p_id bigint, me public.profiles) returns public.jd_pages
language plpgsql volatile security definer set search_path = ''
as $$
declare r public.jd_pages;
begin
  select * into r from public.jd_pages where id = p_id for update;
  if r.id is null then raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Không tìm thấy trang tuyển dụng.'; end if;
  if me.role <> 'admin' and r.pic is distinct from me.pic_code then
    raise exception 'FORBIDDEN' using errcode = 'PT403', detail = 'Trang này của TA khác, bạn chỉ xem và lấy link được.';
  end if;
  return r;
end $$;
revoke all on function app.jd_page_own(bigint, public.profiles) from public, anon, authenticated;

create or replace function app.jd_page_audit(me public.profiles, r public.jd_pages, p_old text, p_new text) returns void
language sql volatile security definer set search_path = ''
as $$
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (me.id, me.username, me.role, 'JD_PAGE', null, '',
          jsonb_build_object('jd_page', jsonb_build_object('old', p_old, 'new', '#' || r.id || ' ' || r.title || ': ' || p_new)))
$$;
revoke all on function app.jd_page_audit(public.profiles, public.jd_pages, text, text) from public, anon, authenticated;

create or replace function public.jd_pages_list() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare me public.profiles := app.require_jd_pages();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', j.id, 'code', j.code, 'pic', j.pic, 'title', j.title, 'position', j.position, 'place', j.place,
             'status', j.status, 'updated_at', j.updated_at, 'published_at', j.published_at, 'position_ok', app.jd_position_ok(j.position),
             'can_edit', me.role = 'admin' or j.pic = me.pic_code) order by j.updated_at desc, j.id desc)
    from public.jd_pages j where j.status = 'published' or me.role = 'admin' or j.pic = me.pic_code), '[]'::jsonb);
end $$;

create or replace function public.jd_page_get(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare me public.profiles := app.require_jd_pages(); v jsonb;
begin
  select to_jsonb(j) - 'created_by' into v from public.jd_pages j
   where j.id = p_id and (j.status = 'published' or me.role = 'admin' or j.pic = me.pic_code);
  if v is null then raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Không tìm thấy trang tuyển dụng.'; end if;
  return v;
end $$;

-- p_id null = tạo bản nháp mới. Trả id. Trang đang đăng thì sửa là hiện ngay cho ứng viên.
create or replace function public.jd_page_save(p_id bigint, p_data jsonb) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me public.profiles := app.require_jd_pages();
  r public.jd_pages;
  t text := btrim(coalesce(p_data ->> 'title', ''));
  pos text := btrim(coalesce(p_data ->> 'position', ''));
  d text := btrim(coalesce(p_data ->> 'descr', ''));
begin
  if t = '' then raise exception 'VALIDATION_FAILED' using errcode = 'PT422', detail = 'Nhập tiêu đề trang.'; end if;
  if p_id is null then
    insert into public.jd_pages (pic, created_by) values (case when me.role = 'admin' then '' else me.pic_code end, me.id) returning * into r;
  else
    r := app.jd_page_own(p_id, me);
    if r.status = 'published' and (d = '' or not app.jd_position_ok(pos)) then
      raise exception 'VALIDATION_FAILED' using errcode = 'PT422', detail = 'Trang đang đăng phải có vị trí trong Drop-list và mô tả công việc.';
    end if;
  end if;
  begin
    update public.jd_pages set
      title = t, position = pos, descr = d,
      place = btrim(coalesce(p_data ->> 'place', '')), pay = btrim(coalesce(p_data ->> 'pay', '')),
      req = btrim(coalesce(p_data ->> 'req', '')), ben = btrim(coalesce(p_data ->> 'ben', '')),
      cover = coalesce(p_data ->> 'cover', ''), photo = coalesce(p_data ->> 'photo', ''), updated_at = now()
    where id = r.id returning * into r;
  exception when check_violation then
    raise exception 'VALIDATION_FAILED' using errcode = 'PT422', detail = 'Nội dung quá dài hoặc ảnh không hợp lệ.';
  end;
  perform app.jd_page_audit(me, r, '', case when p_id is null then 'tạo' else 'sửa' end);
  return r.id;
end $$;

create or replace function public.jd_page_set_status(p_id bigint, p_status text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me public.profiles := app.require_jd_pages(); r public.jd_pages; v_old text;
begin
  r := app.jd_page_own(p_id, me);
  v_old := r.status;
  if p_status is null or p_status not in ('draft', 'published', 'removed') then
    raise exception 'VALIDATION_FAILED' using errcode = 'PT422', detail = 'Trạng thái không hợp lệ.';
  end if;
  if me.role <> 'admin' and (r.status = 'removed' or p_status = 'removed') then
    raise exception 'FORBIDDEN' using errcode = 'PT403', detail = 'Trang đã bị Admin gỡ, chỉ Admin mở lại được.';
  end if;
  if p_status = 'published' and (r.title = '' or r.descr = '' or not app.jd_position_ok(r.position)) then
    raise exception 'VALIDATION_FAILED' using errcode = 'PT422', detail = 'Cần vị trí trong Drop-list và mô tả công việc trước khi đăng.';
  end if;
  if v_old = p_status then return; end if;
  update public.jd_pages set status = p_status, updated_at = now(),
         published_at = case when p_status = 'published' then now() else published_at end where id = p_id;
  perform app.jd_page_audit(me, r, v_old, p_status);
end $$;

-- chỉ xóa bản nháp
create or replace function public.jd_page_delete(p_id bigint) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me public.profiles := app.require_jd_pages(); r public.jd_pages;
begin
  r := app.jd_page_own(p_id, me);
  if r.status <> 'draft' then
    raise exception 'VALIDATION_FAILED' using errcode = 'PT422', detail = 'Chỉ xóa được bản nháp. Hãy ngừng đăng trước.';
  end if;
  delete from public.jd_pages where id = p_id;
  perform app.jd_page_audit(me, r, 'draft', 'xóa');
end $$;

-- ứng viên (qua Edge `apply`): null khi không có hoặc không còn đăng
create or replace function public.jd_public(p_code text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('title', j.title, 'position', j.position, 'place', j.place, 'pay', j.pay, 'descr', j.descr, 'req', j.req,
                            'ben', j.ben, 'cover', j.cover, 'photo', j.photo)
  from public.jd_pages j where j.code = p_code and j.status = 'published'
$$;

revoke all on function public.jd_pages_list() from public, anon;
revoke all on function public.jd_page_get(bigint) from public, anon;
revoke all on function public.jd_page_save(bigint, jsonb) from public, anon;
revoke all on function public.jd_page_set_status(bigint, text) from public, anon;
revoke all on function public.jd_page_delete(bigint) from public, anon;
revoke all on function public.jd_public(text) from public, anon, authenticated;
grant execute on function public.jd_pages_list() to authenticated;
grant execute on function public.jd_page_get(bigint) to authenticated;
grant execute on function public.jd_page_save(bigint, jsonb) to authenticated;
grant execute on function public.jd_page_set_status(bigint, text) to authenticated;
grant execute on function public.jd_page_delete(bigint) to authenticated;
grant execute on function public.jd_public(text) to service_role;
