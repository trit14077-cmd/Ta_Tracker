-- Hoàn tác 0106_feedback_delete.sql: bỏ chức năng xóa, trả 3 hàm về bản 0074. Phản hồi đã xóa mềm sẽ HIỆN LẠI.
drop function if exists public.feedback_delete(bigint);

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

alter table public.feedback_reports drop column if exists deleted_by, drop column if exists deleted_at;
