-- 0116_ffm_position_delete.sql – xóa một dòng vị trí trên tab FFM (yêu cầu 28/12/2026).
-- ffm_position_delete(id, site, position): chỉ admin. Site và tên vị trí phải khớp để tránh xóa nhầm khi dữ liệu vừa đổi.
-- Từ chối khi vị trí còn ca thuyên chuyển và không còn dòng nào khác cùng khóa: phải xóa ca trước, không để ca mồ côi.
-- Nguyên dòng cũ (kèm số mọi tuần) ghi trong audit_logs để khôi phục khi cần. Không đổi dữ liệu khi áp.
-- Hoàn tác: supabase/rollback/0116_ffm_position_delete_rollback.sql (không khôi phục dòng đã xóa).
create or replace function public.ffm_position_delete(p_id bigint, p_site text, p_position text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  r public.ffm_positions;
begin
  select * into r from public.ffm_positions where id = p_id for update;
  if r.id is null then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
  if r.site is distinct from p_site or r."position" is distinct from p_position then
    raise exception 'CHANGED' using errcode = 'PT409', detail = 'changed';
  end if;
  if exists (select 1 from public.ffm_transfers t where t.year = r.year
       and ((t.from_dept = r.dept and t.from_region = r.region and t.from_site = r.site and t.from_position = r."position")
         or (t.to_dept = r.dept and t.to_region = r.region and t.to_site = r.site and t.to_position = r."position")))
     and not exists (select 1 from public.ffm_positions o where o.id <> r.id and o.year = r.year
       and o.dept = r.dept and o.region = r.region and o.site = r.site and o."position" = r."position") then
    raise exception 'IN_USE' using errcode = 'PT409', detail = 'has_transfers';
  end if;

  delete from public.ffm_positions where id = p_id;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'FFM_EDIT', null, '',
          jsonb_build_object('position_delete', p_id, 'year', r.year, 'site', r.site, 'position', r."position", 'row', to_jsonb(r)));
end $$;
revoke all on function public.ffm_position_delete(bigint, text, text) from public, anon;
grant execute on function public.ffm_position_delete(bigint, text, text) to authenticated, service_role;
