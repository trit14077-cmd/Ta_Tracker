-- Hoàn tác 0092: gỡ phần đổi mã khỏi sheet_sync_apply, trả gen_candidate_code về bản 0090.
-- KHÔNG đổi ngược mã hồ sơ đã đổi (khôi phục từ bản sao lưu truoc-doi-ma-*.sql.gz nếu cần).
-- Nếu đã có hồ sơ đổi mã thì đừng chạy khi đồng bộ Sheet còn bật.
do $rb$
declare d text := replace(pg_get_functiondef('public.sheet_sync_apply(jsonb,boolean)'::regprocedure), E'\r', '');
begin
  d := replace(d, 'where r.legacy_code = v_code or (r.candidate_code = v_code and coalesce(r.legacy_code, '''') = '''') for update;', 'where r.candidate_code = v_code for update;');
  d := replace(d, E'\n              perform public.rr_recode((select id from public.recruitment_records where candidate_code = v_code));', '');
  d := replace(d, E'perform public.rr_recode(rid);\n        ', '');
  execute d;
end $rb$;
create or replace function public.gen_candidate_code(p_pic text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_prefix text := btrim(split_part(coalesce(p_pic, ''), '-', 1));
  v_base text;
  v_max bigint;
  v_n bigint;
  v_code text;
begin
  if v_prefix = '' then return ''; end if;
  v_base := v_prefix || '00';
  select coalesce(max(substr(candidate_code, length(v_base) + 1)::bigint), 0) into v_max
    from public.recruitment_records
   where pic = p_pic and starts_with(candidate_code, v_base)
     and substr(candidate_code, length(v_base) + 1) ~ '^[0-9]+$';
  v_n := v_max + 1;
  loop
    v_code := v_base || lpad(v_n::text, greatest(2, length(v_n::text)), '0');
    exit when not exists (select 1 from public.recruitment_records where candidate_code = v_code);
    v_n := v_n + 1;
  end loop;
  return v_code;
end $$;
drop function if exists public.rr_recode(bigint);
drop function if exists public.rr_code_prefix(text);
