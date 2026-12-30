-- Quay lại 0128. Tên người giới thiệu TA đã nhập vẫn giữ trong bonus_referrals.
do $mig$
declare
  d text := pg_get_functiondef('public.record_delete(bigint,text)'::regprocedure);
  a text := 'from public.bonus_referrals b where b.record_id = p_id and (b.referrer_name = '''' or app.referral_has_bonus(b)))';
begin
  if position(a in d) = 0 then raise exception '0128 rollback: record_delete khac ban mong doi'; end if;
  execute replace(d, a, 'from public.bonus_referrals where record_id = p_id)');
end $mig$;
drop function if exists public.referrer_name_save(bigint, text);
drop function if exists public.referrer_name_get(bigint);
drop function if exists app.referral_has_bonus(public.bonus_referrals);
