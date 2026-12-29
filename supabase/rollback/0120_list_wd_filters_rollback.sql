-- Hoàn tác 0120: bỏ phần lọc Workday khỏi list_candidates.
do $mig$
declare
  d text := replace(pg_get_functiondef('public.list_candidates(int,int,text,text,text,jsonb,text,text,text,boolean,boolean,text,text)'::regprocedure), E'\r', '');
begin
  execute regexp_replace(d, '    -- 0120: lọc Workday.*?    -- 0120: hết\n', '');
end $mig$;
