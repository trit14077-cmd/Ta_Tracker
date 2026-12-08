-- 0074_feedback.sql – Tab "Help / Góp ý": TA báo lỗi, góp ý, hỏi đáp để sếp cải thiện hệ thống (yêu cầu 08/12/2026).
-- 1) feedback_reports: một dòng mỗi phản hồi. Không ai đọc / ghi trực tiếp bảng; chỉ qua RPC bên dưới.
-- 2) feedback_submit(...): mọi tài khoản đang hoạt động gửi được; tối đa 20 phản hồi / người / ngày (giờ VN).
-- 3) feedback_list_mine(): chỉ phản hồi của chính mình, kèm trạng thái và ghi chú trả lời của admin.
-- 4) feedback_list_all(): CHỈ admin. Tất cả phản hồi, kèm tên người gửi, và số đếm theo loại / trạng thái.
-- 5) feedback_update(id, status, note): CHỈ admin. Đổi trạng thái và ghi chú trả lời.
-- Không đổi dữ liệu cũ. Hoàn tác: supabase/rollback/0074_feedback_rollback.sql.

create table public.feedback_reports (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kind        text not null check (kind in ('bug', 'suggestion', 'question')),
  severity    text not null default 'low' check (severity in ('low', 'medium', 'high')),
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  body        text not null check (char_length(btrim(body)) between 1 and 4000),
  page        text not null default '' check (char_length(page) <= 200),
  status      text not null default 'new' check (status in ('new', 'in_progress', 'done', 'wont')),
  admin_note  text not null default '' check (char_length(admin_note) <= 2000),
  handled_by  uuid references public.profiles(id) on delete set null,
  handled_at  timestamptz
);
create index feedback_reports_user_idx on public.feedback_reports (user_id, created_at desc);
create index feedback_reports_status_idx on public.feedback_reports (status, created_at desc);

alter table public.feedback_reports enable row level security;
-- Không tạo policy cho authenticated: mọi truy cập qua RPC security definer bên dưới.
grant all on public.feedback_reports to service_role;

create or replace function public.feedback_submit(
  p_kind text, p_severity text, p_title text, p_body text, p_page text default ''
) returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id bigint;
  v_day_start timestamptz := (date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh')) at time zone 'Asia/Ho_Chi_Minh';
begin
  if auth.uid() is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and active) then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'Tài khoản không hoạt động.';
  end if;
  if p_kind not in ('bug', 'suggestion', 'question') then
    raise exception 'INVALID' using errcode = 'PT400', detail = 'Loại phản hồi không hợp lệ.';
  end if;
  if coalesce(p_severity, 'low') not in ('low', 'medium', 'high') then
    raise exception 'INVALID' using errcode = 'PT400', detail = 'Mức độ không hợp lệ.';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 120 then
    raise exception 'INVALID' using errcode = 'PT400', detail = 'Tiêu đề cần từ 1 đến 120 ký tự.';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 4000 then
    raise exception 'INVALID' using errcode = 'PT400', detail = 'Nội dung cần từ 1 đến 4000 ký tự.';
  end if;
  if (select count(*) from public.feedback_reports where user_id = auth.uid() and created_at >= v_day_start) >= 20 then
    raise exception 'TOO_MANY' using errcode = 'PT400', detail = 'Hôm nay bạn đã gửi đủ 20 phản hồi. Vui lòng gửi tiếp vào ngày mai.';
  end if;
  insert into public.feedback_reports (user_id, kind, severity, title, body, page)
  values (auth.uid(), p_kind, coalesce(p_severity, 'low'), btrim(p_title), btrim(p_body), left(coalesce(p_page, ''), 200))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.feedback_list_mine()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', f.id, 'created_at', f.created_at, 'kind', f.kind, 'severity', f.severity, 'title', f.title, 'body', f.body,
      'page', f.page, 'status', f.status, 'admin_note', f.admin_note, 'handled_at', f.handled_at
    ) order by f.created_at desc, f.id desc)
    from (select * from public.feedback_reports where user_id = auth.uid() order by created_at desc, id desc limit 200) f
  ), '[]'::jsonb);
end $$;

create or replace function public.feedback_list_all()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select app.is_admin()) then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'Chỉ admin xem được toàn bộ phản hồi.';
  end if;
  return jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'created_at', f.created_at, 'kind', f.kind, 'severity', f.severity, 'title', f.title, 'body', f.body,
        'page', f.page, 'status', f.status, 'admin_note', f.admin_note, 'handled_at', f.handled_at,
        'author', coalesce(nullif(p.full_name, ''), p.username, ''), 'author_username', coalesce(p.username, ''),
        'handled_by_name', coalesce(nullif(h.full_name, ''), h.username, '')
      ) order by f.created_at desc, f.id desc)
      from (select * from public.feedback_reports order by created_at desc, id desc limit 1000) f
      left join public.profiles p on p.id = f.user_id
      left join public.profiles h on h.id = f.handled_by
    ), '[]'::jsonb),
    'total', (select count(*) from public.feedback_reports)
  );
end $$;

create or replace function public.feedback_update(p_id bigint, p_status text, p_note text default '')
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not (select app.is_admin()) then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'Chỉ admin xử lý được phản hồi.';
  end if;
  if p_status not in ('new', 'in_progress', 'done', 'wont') then
    raise exception 'INVALID' using errcode = 'PT400', detail = 'Trạng thái không hợp lệ.';
  end if;
  if char_length(coalesce(p_note, '')) > 2000 then
    raise exception 'INVALID' using errcode = 'PT400', detail = 'Ghi chú tối đa 2000 ký tự.';
  end if;
  update public.feedback_reports
     set status = p_status, admin_note = btrim(coalesce(p_note, '')), handled_by = auth.uid(), handled_at = now()
   where id = p_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Không tìm thấy phản hồi.';
  end if;
end $$;

revoke all on function public.feedback_submit(text, text, text, text, text) from public, anon;
revoke all on function public.feedback_list_mine() from public, anon;
revoke all on function public.feedback_list_all() from public, anon;
revoke all on function public.feedback_update(bigint, text, text) from public, anon;
grant execute on function public.feedback_submit(text, text, text, text, text) to authenticated, service_role;
grant execute on function public.feedback_list_mine() to authenticated, service_role;
grant execute on function public.feedback_list_all() to authenticated, service_role;
grant execute on function public.feedback_update(bigint, text, text) to authenticated, service_role;
