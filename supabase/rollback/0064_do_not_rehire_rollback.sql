-- Hoàn tác 0064_do_not_rehire.sql (task 21). KHÔNG nằm trong supabase/migrations nên CI / db push không chạy.
-- Chạy tay trong SQL Editor khi cần gỡ tính năng. CẢNH BÁO: xóa luôn bảng do_not_rehire (danh sách + lịch sử duyệt);
-- nhật ký REHIRE trong audit_logs vẫn giữ. Edge records-save / records-import bản task 21 cần deploy lại bản cũ trước,
-- nếu không lưu hồ sơ có SĐT / email sẽ lỗi 500 (thiếu hàm rehire_check).

-- hộp thư ứng tuyển: trả app.app_json về như 0024 (bỏ cờ "rehire")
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
              from public.recruitment_records r where r.phone = a.phone and a.phone <> '' and not r.is_archived))
$$;
revoke all on function app.app_json(public.applications) from public, anon;

drop function if exists public.rehire_check(text, text, text, bigint), public.rehire_scan(jsonb), public.rehire_flags(bigint[]),
  public.rehire_propose(bigint, text, text, boolean), public.rehire_review(bigint, boolean, text, boolean), public.rehire_remove(bigint, text),
  public.rehire_admin_list(text, text), public.rehire_for_record(bigint), public.rehire_notices();
drop function if exists app.rehire_json(public.do_not_rehire, boolean), app.rehire_find(text, text, text, bigint),
  app.rehire_audit(public.profiles, bigint, text, text), app.rehire_me(), app.rehire_phone(text), app.rehire_email(text), app.rehire_idn(text);
drop table if exists public.do_not_rehire;
