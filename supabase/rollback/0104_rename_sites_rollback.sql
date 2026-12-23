-- Hoàn tác 0104: bỏ trigger, trả sheet_sync_apply như trước, đổi ngược tên kho.
do $$
declare t text;
begin
  for t in select tgrelid::regclass::text from pg_trigger where tgname = 'aa_site_new' loop
    execute format('drop trigger aa_site_new on %s', t);
  end loop;
end $$;
do $mig$
declare d text := pg_get_functiondef('public.sheet_sync_apply(jsonb,boolean)'::regprocedure);
begin
  execute regexp_replace(d, E'\n      v_new := v_new \\|\\| jsonb_strip_nulls[^\n]*', '');
end $mig$;
select app.site_rename_data(true);
drop function app.site_rename_data(boolean), app.tg_site_new(), app.site_json(jsonb, boolean), app.site_new(text), app.site_old(text);
