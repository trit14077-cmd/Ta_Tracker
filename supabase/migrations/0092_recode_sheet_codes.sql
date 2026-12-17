-- 0092_recode_sheet_codes.sql – Đổi mã ứng viên sang mã web khi đồng bộ Sheet vẫn đang chạy.
--   1. Tiền tố mã: PIC "TA10-..." -> TA10, PIC "Intern24-..." -> IT24 (mã IT240001).
--   2. gen_candidate_code né cả mã cũ (legacy_code), nếu không trigger 0091 sẽ chặn TA tạo ứng viên.
--   3. rr_recode(id): đổi 1 hồ sơ sang mã web, giữ mã Sheet ở legacy_code.
--   4. sheet_sync_apply: tìm hồ sơ theo mã cũ; ứng viên mới từ Sheet được đổi mã ngay.
-- File này không tự đổi mã hồ sơ đang có (việc đó ở scripts/doi-ma). Chạy lại an toàn.
-- Hoàn tác: supabase/rollback/0092_recode_sheet_codes_rollback.sql.
create or replace function public.rr_code_prefix(p_pic text) returns text
language sql immutable set search_path = ''
as $$
  select case when p ~* '^intern[0-9]+$' then 'IT' || substring(p from '[0-9]+$') else p end
    from (select btrim(split_part(coalesce(p_pic, ''), '-', 1)) as p) t
$$;

create or replace function public.gen_candidate_code(p_pic text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_prefix text := public.rr_code_prefix(p_pic);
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
    exit when not exists (select 1 from public.recruitment_records where candidate_code = v_code)
          and not exists (select 1 from public.recruitment_records where legacy_code = v_code);
    v_n := v_n + 1;
  end loop;
  return v_code;
end $$;

-- Trả mã mới, hoặc null nếu hồ sơ không thuộc diện đổi.
create or replace function public.rr_recode(p_id bigint) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r record; v_base text; v_new text;
begin
  select id, pic, candidate_code, legacy_code, import_batch_id into r
    from public.recruitment_records where id = p_id for update;
  if not found or coalesce(r.legacy_code, '') <> '' or public.rr_code_prefix(r.pic) = '' then return null; end if;
  if r.import_batch_id is null and r.candidate_code !~* '^intern[0-9]+00[0-9]+$' then return null; end if;
  v_base := public.rr_code_prefix(r.pic) || '00';
  if starts_with(r.candidate_code, v_base) and substr(r.candidate_code, length(v_base) + 1) ~ '^[0-9]+$' then return null; end if;

  perform pg_advisory_xact_lock(hashtextextended('candcode:' || r.pic, 0));
  v_new := public.gen_candidate_code(r.pic);
  update public.recruitment_records set legacy_code = r.candidate_code, candidate_code = v_new where id = p_id;
  update public.do_not_rehire set candidate_code = v_new where record_id = p_id;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
    values (null, 'system', 'admin', 'CODE_CHANGE', p_id, v_new,
            jsonb_build_object('candidate_code', jsonb_build_object('old', r.candidate_code, 'new', v_new)));
  return v_new;
end $$;

revoke all on function public.rr_code_prefix(text), public.gen_candidate_code(text), public.rr_recode(bigint) from public, anon, authenticated;

do $mig$
declare
  d text := replace(pg_get_functiondef('public.sheet_sync_apply(jsonb,boolean)'::regprocedure), E'\r', '');
  a1 constant text := 'where r.candidate_code = v_code for update;';
  a2 constant text := 'insert into public.sheet_sync_state (code, vals, hash) values (v_code, v_new, it ->> ''hash'');';
  a3 constant text := 'total_cells := total_cells + n_cells;';
begin
  if position('rr_recode' in d) > 0 then return; end if;
  if position(a1 in d) = 0 or position(a2 in d) = 0 or position(a3 in d) = 0 then
    raise exception '0092: sheet_sync_apply does not match 0089';
  end if;
  d := replace(d, a1, 'where r.legacy_code = v_code or (r.candidate_code = v_code and coalesce(r.legacy_code, '''') = '''') for update;');
  d := replace(d, a2, a2 || E'\n              perform public.rr_recode((select id from public.recruitment_records where candidate_code = v_code));');
  d := replace(d, a3, E'perform public.rr_recode(rid);\n        ' || a3);
  execute d;
end $mig$;
