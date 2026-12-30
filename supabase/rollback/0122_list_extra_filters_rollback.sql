-- Hoàn tác 0122: bỏ ô lọc tự thêm. Gỡ web bản có "Thêm ô lọc" trước.
do $mig$
declare
  d text := replace(pg_get_functiondef('public.list_candidates(int,int,text,text,text,jsonb,text,text,text,boolean,boolean,text,text)'::regprocedure), E'\r', '');
begin
  execute replace(d, E'    v_where := v_where || public.rr_extra_filter_sql(p_filters -> ''extra'');\n', '');
end $mig$;
drop function if exists public.rr_extra_filter_sql(jsonb);
