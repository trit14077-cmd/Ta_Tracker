-- 0102_onsite_register.sql – TA tự đăng ký ngày Onsite của mình (trước đây chỉ Admin nhập qua bonus_onsite_set, 0048).
-- Ghi vào cùng bảng bonus_onsite_days: Admin thấy ngay ở Bonus > Onsite, kiểm lại rồi mới chốt kỳ (chốt = duyệt).
-- Chỉ PIC của chính tài khoản; kỳ đã chốt → BONUS_PART_LOCKED. Hoàn tác: drop function public.bonus_onsite_register(text, date[]).
create or replace function public.bonus_onsite_register(p_month text, p_days date[])
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles;
  v_pic text;
  v_from date;
  v_to date;
  v_old date[];
  v_new date[];
begin
  select * into v_actor from public.profiles p where p.id = (select auth.uid()) and p.active;
  v_pic := btrim(coalesce(v_actor.pic_code, ''));
  if v_actor.id is null or v_pic = '' then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'BONUS_BAD_PERIOD' using errcode = 'PT422', detail = coalesce(p_month, '');
  end if;
  v_from := (p_month || '-01')::date;
  v_to := (v_from + interval '1 month')::date - 1;
  select coalesce(array_agg(distinct d order by d), '{}') into v_new from unnest(coalesce(p_days, '{}')) d where d is not null;
  if exists (select 1 from unnest(v_new) d where d < v_from or d > v_to) then
    raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'days';
  end if;
  if exists (select 1 from public.bonus_periods b where b.kind = 'onsite' and b.period_key = p_month and b.status = 'da_chot') then
    raise exception 'BONUS_PART_LOCKED' using errcode = 'PT409', detail = 'onsite';
  end if;

  select coalesce(array_agg(o.day order by o.day), '{}') into v_old
    from public.bonus_onsite_days o where o.pic_code = v_pic and o.day between v_from and v_to;
  if v_old = v_new then return cardinality(v_new); end if;

  delete from public.bonus_onsite_days o where o.pic_code = v_pic and o.day between v_from and v_to and o.day <> all (v_new);
  insert into public.bonus_onsite_days (pic_code, day, updated_at, updated_by)
    select v_pic, d, now(), v_actor.id from unnest(v_new) d
  on conflict (pic_code, day) do nothing;

  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'BONUS_ONSITE_SET', null, '',
          jsonb_build_object('pic_code', v_pic, 'month', p_month, 'old', to_jsonb(v_old), 'new', to_jsonb(v_new), 'self', true));
  return cardinality(v_new);
end $$;

revoke all on function public.bonus_onsite_register(text, date[]) from public, anon;
grant execute on function public.bonus_onsite_register(text, date[]) to authenticated, service_role;
