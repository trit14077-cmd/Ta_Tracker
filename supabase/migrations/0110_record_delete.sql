-- 0110_record_delete.sql – xóa hẳn một hồ sơ ứng viên (yêu cầu 28/12/2026).
-- record_delete(id, mã): Admin xóa mọi hồ sơ; TA xóa hồ sơ thuộc PIC mình phụ trách và chưa Joined. Mã phải khớp để tránh xóa nhầm.
-- Từ chối khi hồ sơ đã xác nhận tuyển, đã vào đợt CNB hoặc đã có dữ liệu bonus: các số liệu đó không được mất theo.
-- Dòng con (lịch hẹn, ghi chú, việc cần làm, file, thông tin nhân sự...) xóa theo; đơn online gốc giữ lại, chỉ gỡ liên kết.
-- File trên Google Drive KHÔNG bị xóa; id file ghi trong audit_logs (action DELETE) cùng mã, tên, PIC.
-- Không đổi dữ liệu khi áp. Hoàn tác: supabase/rollback/0110_record_delete_rollback.sql (không khôi phục hồ sơ đã xóa).
create or replace function public.record_delete(p_id bigint, p_code text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles;
  v_admin boolean := coalesce((select app.is_admin()), false);
  r public.recruitment_records;
  v_files text;
begin
  select * into v_me from public.profiles where id = (select auth.uid()) and active;
  if v_me.id is null then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'Bạn cần đăng nhập để xóa hồ sơ.';
  end if;
  select * into r from public.recruitment_records where id = p_id for update;
  if r.id is null or not (v_admin or coalesce(app.can_manage_pic(r.pic), false)) then
    raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Không tìm thấy hồ sơ ứng viên.';
  end if;
  if r.candidate_code is distinct from p_code then
    raise exception 'CHANGED' using errcode = 'PT409', detail = 'Mã ứng viên vừa thay đổi. Tải lại rồi thử lại.';
  end if;
  if r.ob_status = 'Joined' and not v_admin then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'Ứng viên đã Joined, chỉ Admin xóa được.';
  end if;
  if exists (select 1 from public.hiring_checklists where record_id = p_id and confirmed) then
    raise exception 'IN_USE' using errcode = 'PT409', detail = 'Hồ sơ đã xác nhận tuyển nên không xóa được.';
  end if;
  if exists (select 1 from public.cnb_ob_items where record_id = p_id) then
    raise exception 'IN_USE' using errcode = 'PT409', detail = 'Hồ sơ đã nằm trong đợt CNB nên không xóa được.';
  end if;
  if exists (select 1 from public.bonus_lines where record_id = p_id)
     or exists (select 1 from public.bonus_referrals where record_id = p_id)
     or exists (select 1 from public.bonus_signon_records where record_id = p_id)
     or exists (select 1 from public.bonus_freelancer_records where record_id = p_id) then
    raise exception 'IN_USE' using errcode = 'PT409', detail = 'Hồ sơ đã có dữ liệu bonus nên không xóa được.';
  end if;

  select string_agg(drive_file_id, ', ' order by id) into v_files from public.record_files where record_id = p_id;
  update public.applications set record_id = null where record_id = p_id;
  delete from public.recruitment_records where id = p_id;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_me.id, v_me.username, v_me.role, 'DELETE', p_id, r.candidate_code,
          jsonb_build_object('full_name', jsonb_build_object('old', r.full_name, 'new', ''), 'pic', jsonb_build_object('old', r.pic, 'new', ''))
          || case when v_files is null then '{}'::jsonb else jsonb_build_object('drive_files', jsonb_build_object('old', v_files, 'new', '')) end);
end $$;
revoke all on function public.record_delete(bigint, text) from public, anon;
grant execute on function public.record_delete(bigint, text) to authenticated, service_role;
