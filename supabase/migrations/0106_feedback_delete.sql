-- 0106_feedback_delete.sql – Admin xóa được phản hồi ở tab "Help / Góp ý" (yêu cầu 24/12/2026).
-- 1) feedback_reports.deleted_at / deleted_by: xóa mềm, bản ghi vẫn còn trong database.
-- 2) feedback_delete(id): CHỈ admin. Khôi phục: update public.feedback_reports set deleted_at = null, deleted_by = null where id = ...;
-- 3) feedback_list_mine / feedback_list_all / feedback_update: bỏ qua phản hồi đã xóa (ngoài ra giữ nguyên 0074).
-- feedback_submit giữ nguyên: phản hồi đã xóa vẫn tính vào mức 20 phản hồi / ngày.
-- Không đổi dữ liệu cũ. Hoàn tác: supabase/rollback/0106_feedback_delete_rollback.sql.

alter table public.feedback_reports
  add column deleted_at timestamptz,
  add column deleted_by uuid references public.profiles(id) on delete set null;

create function public.feedback_delete(p_id bigint)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not (select app.is_admin()) then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'Chỉ admin xóa được phản hồi.';
  end if;
  update public.feedback_reports set deleted_at = now(), deleted_by = auth.uid()
   where id = p_id and deleted_at is null;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Không tìm thấy phản hồi.';
  end if;
end $$;
revoke all on function public.feedback_delete(bigint) from public, anon;
grant execute on function public.feedback_delete(bigint) to authenticated, service_role;

create or replace function public.feedback_list_mine()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', f.id, 'created_at', f.created_at, 'kind', f.kind, 'severity', f.severity, 'title', f.title, 'body', f.body,
      'page', f.page, 'status', f.status, 'admin_note', f.admin_note, 'handled_at', f.handled_at
    ) order by f.created_at desc, f.id desc)
    from (select * from public.feedback_reports where user_id = auth.uid() and deleted_at is null order by created_at desc, id desc limit 200) f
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
      from (select * from public.feedback_reports where deleted_at is null order by created_at desc, id desc limit 1000) f
      left join public.profiles p on p.id = f.user_id
      left join public.profiles h on h.id = f.handled_by
    ), '[]'::jsonb),
    'total', (select count(*) from public.feedback_reports where deleted_at is null)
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
   where id = p_id and deleted_at is null;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Không tìm thấy phản hồi.';
  end if;
end $$;
