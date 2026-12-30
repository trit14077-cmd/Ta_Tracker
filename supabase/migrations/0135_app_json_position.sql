-- 0135: trả lại 'position' (vị trí ứng tuyển) trong app.app_json. 0064 viết lại hàm từ bản 0024 nên làm mất trường 0031 đã thêm.
-- Chỉ thêm 'position', phần còn lại giữ nguyên 0064. Không đổi dữ liệu; chạy lại không sao.
create or replace function app.app_json(a public.applications) returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id, 'key', a.id::text, 'created_at', a.created_at, 'pic', coalesce(a.pic, ''),
    'full_name', a.full_name, 'phone', a.phone, 'email', a.email, 'area', a.area, 'position', a.position, 'note', a.note,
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
