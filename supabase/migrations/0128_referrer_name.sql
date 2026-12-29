-- 0128_referrer_name: TA ghi tên người giới thiệu ngay trong form hồ sơ (Sub_Source = Referrals).
-- Lưu vào bonus_referrals.referrer_name (0045) nên màn Bonus Referral có sẵn tên. Bảng này vẫn chỉ admin đọc trực tiếp
-- (có cờ thưởng, ghi chú); hai hàm dưới chỉ trả / đổi đúng cột tên, cho admin và TA quản lý hồ sơ (gồm TA làm thay).
--  - Phần người giới thiệu đã chốt kỳ thưởng: không đổi tên (BONUS_PART_LOCKED), cùng quy tắc 0045.
--  - record_delete (0110): dòng chỉ có tên người giới thiệu không còn chặn xóa hồ sơ.
-- Quay lại: supabase/rollback/0128_referrer_name_rollback.sql

create or replace function public.referrer_name_get(p_record_id bigint) returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce((select b.referrer_name from public.bonus_referrals b where b.record_id = r.id), '')
  from public.recruitment_records r where r.id = p_record_id and app.can_see_record(r.pic)
$$;

create or replace function public.referrer_name_save(p_record_id bigint, p_name text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles;
  r public.recruitment_records;
  o public.bonus_referrals;
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  select * into v_actor from public.profiles where id = auth.uid() and active;
  if v_actor.id is null or v_actor.role not in ('admin', 'pic') then
    raise exception 'FORBIDDEN' using errcode = 'PT403', detail = 'Chỉ Admin hoặc TA được thực hiện thao tác này.';
  end if;
  select * into r from public.recruitment_records where id = p_record_id;
  if r.id is null or r.is_archived then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
  if app.can_see_record(r.pic) is not true then
    raise exception 'FORBIDDEN' using errcode = 'PT403', detail = 'Hồ sơ không thuộc TA này.';
  end if;
  if length(v_name) > 200 then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'length'; end if;

  select * into o from public.bonus_referrals where record_id = p_record_id for update;
  if v_name = coalesce(o.referrer_name, '') then return v_name; end if;
  if exists (select 1 from public.bonus_lines l where l.kind = 'referral' and l.record_id = p_record_id and l.part = 'referrer') then
    raise exception 'BONUS_PART_LOCKED' using errcode = 'PT409', detail = 'referrer';
  end if;

  insert into public.bonus_referrals as b (record_id, referrer_name, updated_at, updated_by)
  values (p_record_id, v_name, now(), v_actor.id)
  on conflict (record_id) do update set referrer_name = excluded.referrer_name, updated_at = now(), updated_by = v_actor.id;
  -- Xóa tên mà dòng không còn gì khác: bỏ luôn dòng.
  delete from public.bonus_referrals b where b.record_id = p_record_id and b.referrer_name = '' and not app.referral_has_bonus(b);

  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'BONUS_REFERRAL_SAVE', r.id, r.candidate_code,
          jsonb_build_object('old', jsonb_build_object('referrer_name', coalesce(o.referrer_name, '')),
                             'new', jsonb_build_object('referrer_name', v_name)));
  return v_name;
end $$;

-- Dòng có dữ liệu thưởng do admin nhập, ngoài tên người giới thiệu.
create or replace function app.referral_has_bonus(b public.bonus_referrals) returns boolean
language sql immutable set search_path = ''
as $$
  select (b.referrer_emp_id, b.referrer_rank, b.referrer_dc, b.referrer_status, b.candidate_eligible, b.referrer_eligible, b.note)
           is distinct from (''::text, ''::text, ''::text, ''::text, ''::text, ''::text, ''::text)
         or b.referrer_last_day is not null or b.disciplinary
$$;

revoke all on function app.referral_has_bonus(public.bonus_referrals), public.referrer_name_get(bigint),
  public.referrer_name_save(bigint, text) from public, anon;
grant execute on function public.referrer_name_get(bigint), public.referrer_name_save(bigint, text) to authenticated, service_role;

do $mig$
declare
  d text := pg_get_functiondef('public.record_delete(bigint,text)'::regprocedure);
  a text := 'from public.bonus_referrals where record_id = p_id)';
begin
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception '0128: record_delete khac ban mong doi'; end if;
  execute replace(d, a, 'from public.bonus_referrals b where b.record_id = p_id and (b.referrer_name = '''' or app.referral_has_bonus(b)))');
end $mig$;
