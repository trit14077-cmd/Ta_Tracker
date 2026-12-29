-- Hoàn tác 0118: ẩn lại hồ sơ trùng của PIC khác, gỡ quyền xem / tải tạm.
do $mig$
declare d text;
begin
  d := pg_get_functiondef('public.file_open(uuid,bigint,text,bigint)'::regprocedure);
  execute replace(d, '(app.manages(v_actor.pic_code, v_rec.pic) or app.dup_granted(v_actor.id, v_rec.id, p_kind, p_file_id))',
                     'app.manages(v_actor.pic_code, v_rec.pic)');
end $mig$;
drop function if exists public.dup_open(bigint, text, text, bigint);
drop function if exists public.dup_of_record(bigint);
create or replace function public.check_phone(p_phone text, p_exclude_id bigint default null) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('duplicates', coalesce(jsonb_agg(item order by rid desc), '[]'::jsonb))
  from (
    select r.id as rid,
           case when app.is_admin() or app.can_manage_pic(r.pic)
             then jsonb_build_object('id', r.id, 'candidate_code', r.candidate_code, 'full_name', r.full_name, 'pic', r.pic,
                                     'position', r.position, 'created_at', r.created_at)
             else jsonb_build_object('id', 0, 'candidate_code', '(ẩn)', 'full_name', 'Ứng viên của PIC khác', 'pic', '',
                                     'position', '', 'created_at', '')
           end as item
      from public.recruitment_records r
     where btrim(coalesce(p_phone, '')) <> '' and r.phone = btrim(p_phone)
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
    select r.id as rid,
           case when app.is_admin() or app.can_manage_pic(r.pic)
             then jsonb_build_object('id', r.id, 'candidate_code', r.candidate_code, 'full_name', r.full_name, 'pic', r.pic,
                                     'position', r.position, 'created_at', r.created_at)
             else jsonb_build_object('id', 0, 'candidate_code', '(ẩn)', 'full_name', 'Ứng viên của PIC khác', 'pic', '',
                                     'position', '', 'created_at', '')
           end as item
      from public.hr_info h join public.recruitment_records r on r.id = h.record_id
     where btrim(coalesce(p_id_number, '')) <> '' and h.id_number = btrim(p_id_number)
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
    select r.id as rid,
           case when app.is_admin() or app.can_manage_pic(r.pic)
             then jsonb_build_object('id', r.id, 'candidate_code', r.candidate_code, 'full_name', r.full_name, 'pic', r.pic,
                                     'position', r.position, 'created_at', r.created_at)
             else jsonb_build_object('id', 0, 'candidate_code', '(ẩn)', 'full_name', 'Ứng viên của PIC khác', 'pic', '',
                                     'position', '', 'created_at', '')
           end as item
      from public.recruitment_records r
     where btrim(coalesce(p_email, '')) <> '' and lower(btrim(r.email)) = lower(btrim(p_email))
       and (p_exclude_id is null or r.id <> p_exclude_id) and not r.is_archived
     order by r.id desc
     limit 10
  ) x
$$;
drop function if exists app.dup_granted(uuid, bigint, text, bigint);
drop function if exists app.dup_row(public.recruitment_records);
drop function if exists app.is_active_user();
drop table if exists public.dup_view_grants;
