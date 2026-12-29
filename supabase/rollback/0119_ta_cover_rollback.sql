-- Hoàn tác 0119: gỡ mọi quyền làm thay, trả can_edit_target / ta_split_set như cũ.
delete from public.pic_delegations where temp;
do $mig$
begin
  execute replace(pg_get_functiondef('public.ta_split_set(int,int,text,text,jsonb)'::regprocedure), ' and not d.temp', '');
  execute replace(pg_get_functiondef('public.can_edit_target(text)'::regprocedure), ' and not d.temp', '');
end $mig$;
drop function if exists public.ta_cover_set(text, text, boolean);
alter table public.pic_delegations drop column if exists temp;
