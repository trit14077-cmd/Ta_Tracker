-- Hoàn tác 0109: bỏ phần lọc ngày từng vòng khỏi list_candidates.
do $mig$
declare
  d text := replace(pg_get_functiondef('public.list_candidates(int,int,text,text,text,jsonb,text,text,text,boolean,boolean,text,text)'::regprocedure), E'\r', '');
begin
  execute regexp_replace(d, '    -- 0109: khoảng ngày từng vòng.*?    end loop;\n', '');
end $mig$;
