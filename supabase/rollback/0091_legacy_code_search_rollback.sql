-- Hoàn tác 0091: gỡ trigger và bỏ legacy_code khỏi điều kiện tìm kiếm.
drop trigger if exists rr_block_legacy_code on public.recruitment_records;
drop function if exists public.rr_block_legacy_code();
do $rb$
declare f record; d text;
begin
  for f in select * from (values
    ('public.rr_board_where(jsonb,text)', 'r.'),
    ('public.list_candidates(integer,integer,text,text,text,jsonb,text,text,text,boolean,boolean,text,text)', '')
  ) t(sig, a) loop
    d := pg_get_functiondef(f.sig::regprocedure);
    if position('legacy_code' in d) = 0 then continue; end if;
    d := replace(d, format(' or lower(%slegacy_code) like %%L', f.a), '');
    d := replace(d, 'v_like, v_like, v_like, v_like);', 'v_like, v_like, v_like);');
    execute d;
  end loop;
end $rb$;
