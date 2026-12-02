-- 0059_ctv_link_record (task 18): TA chọn CTV giới thiệu ngay trong form hồ sơ (popup chọn CTV).
-- bonus_freelancer_record_save (0049) chỉ admin dùng được và còn sửa cờ / ghi chú; hàm mới chỉ đổi CTV của hồ sơ, giữ nguyên cờ và ghi chú.
--  - Admin: gán mọi hồ sơ cho mọi CTV. TA: chỉ hồ sơ mình thấy được (PIC của mình), và chỉ CTV do mình phụ trách (0058).
--  - TA không gỡ / đổi CTV đang gán là CTV của TA khác.
--  - Hồ sơ đã có khoản ở kỳ Freelancer đã chốt: không đổi CTV (BONUS_PART_LOCKED), cùng quy tắc 0049.
-- p_freelancer_id null = bỏ gán.

create or replace function public.ctv_link_record(p_record_id bigint, p_freelancer_id bigint)
returns public.bonus_freelancer_records
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles;
  r public.recruitment_records;
  o public.bonus_freelancer_records;
  n public.bonus_freelancer_records;
begin
  select * into v_actor from public.profiles where id = auth.uid() and active;
  if v_actor.id is null or v_actor.role not in ('admin', 'pic') or (v_actor.role = 'pic' and coalesce(v_actor.pic_code, '') = '') then
    raise exception 'FORBIDDEN' using errcode = 'PT403', detail = 'Chỉ Admin hoặc TA được thực hiện thao tác này.';
  end if;
  select * into r from public.recruitment_records where id = p_record_id;
  if r.id is null or r.is_archived then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
  if v_actor.role = 'pic' and r.pic is distinct from v_actor.pic_code then
    raise exception 'FORBIDDEN' using errcode = 'PT403', detail = 'Hồ sơ không thuộc TA này.';
  end if;
  if p_freelancer_id is not null then
    if not exists (select 1 from public.bonus_freelancers f where f.id = p_freelancer_id) then
      raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'freelancer_id';
    end if;
    if v_actor.role = 'pic' and not app.can_manage_ctv(p_freelancer_id) then
      raise exception 'FORBIDDEN' using errcode = 'PT403', detail = 'CTV không thuộc TA này.';
    end if;
  end if;

  select * into o from public.bonus_freelancer_records where record_id = p_record_id for update;
  if v_actor.role = 'pic' and o.freelancer_id is not null and not app.can_manage_ctv(o.freelancer_id) then
    raise exception 'FORBIDDEN' using errcode = 'PT403', detail = 'CTV không thuộc TA này.';
  end if;
  if p_freelancer_id is not distinct from o.freelancer_id then return o; end if;
  if exists (select 1 from public.bonus_lines l where l.kind = 'freelancer' and l.record_id = p_record_id) then
    raise exception 'BONUS_PART_LOCKED' using errcode = 'PT409', detail = 'freelancer';
  end if;

  insert into public.bonus_freelancer_records as b (record_id, freelancer_id, flag, note, updated_at, updated_by)
  values (p_record_id, p_freelancer_id, '', '', now(), v_actor.id)
  on conflict (record_id) do update set freelancer_id = excluded.freelancer_id, updated_at = now(), updated_by = v_actor.id
  returning * into n;

  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'CTV_LINK_RECORD', r.id, r.candidate_code,
          jsonb_build_object('old', coalesce(to_jsonb(o), '{}'::jsonb) - 'updated_at' - 'updated_by',
                             'new', to_jsonb(n) - 'updated_at' - 'updated_by'));
  return n;
end $$;

revoke all on function public.ctv_link_record(bigint, bigint) from public, anon;
grant execute on function public.ctv_link_record(bigint, bigint) to authenticated, service_role;
