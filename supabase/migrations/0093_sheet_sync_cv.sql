-- 0093_sheet_sync_cv.sql – Đồng bộ Sheet điền thêm ô "Link CV" (cv_link).
-- Chỉ điền khi: SĐT khớp đúng 1 hồ sơ, hồ sơ chưa lưu trữ, cv_link đang trống, tên khớp,
-- và lịch sử chưa từng có link này hoặc chưa từng có ai xóa/đổi link (TA gỡ link sai thì không điền lại).
-- p_items: [{phone, url, names: [...]}]. p_dry = true: chỉ đếm. Hoàn tác: supabase/rollback/0093_sheet_sync_cv_rollback.sql.
create or replace function public.rr_name_tokens(p text) returns text[]
language sql stable set search_path = ''
as $$
  select coalesce(array_agg(distinct t), '{}')
    from regexp_split_to_table(lower(extensions.unaccent('extensions.unaccent'::regdictionary, normalize(coalesce(p, ''), NFC))), '[^a-z]+') t
   where t <> '' and t not in ('pdf', 'doc', 'docx', 'cv', 'png', 'jpg')
$$;

create or replace function public.sheet_sync_cv(p_items jsonb, p_dry boolean) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r record; n int := 0;
begin
  for r in
    with it as (
      select x ->> 'phone' as phone, x ->> 'url' as url, x -> 'names' as names from jsonb_array_elements(p_items) x
    ), rec as (
      select min(id) as id, right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9) as p9
        from public.recruitment_records group by 2 having count(*) = 1
    )
    select rr.id, rr.candidate_code, it.url
      from it
      join rec on rec.p9 = it.phone
      join public.recruitment_records rr on rr.id = rec.id
     where not rr.is_archived and btrim(rr.cv_link) = ''
       and it.url ~ '^https://(drive|docs)\.google\.com/'
       and exists (
         select 1 from jsonb_array_elements_text(it.names) nm,
                lateral (select public.rr_name_tokens(nm) as a, public.rr_name_tokens(rr.full_name) as b) t
          where (t.a <@ t.b or t.b <@ t.a) and least(cardinality(t.a), cardinality(t.b)) >= 2)
       and not exists (
         select 1 from public.audit_logs l
          where l.record_id = rr.id
            and (l.changes -> 'cv_link' ->> 'new' = it.url or coalesce(l.changes -> 'cv_link' ->> 'old', '') <> ''))
  loop
    if not p_dry then
      update public.recruitment_records
         set cv_link = r.url, row_version = row_version + 1, updated_at = now()
       where id = r.id and btrim(cv_link) = '';
      if not found then continue; end if;
      insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
        values (null, 'system', 'admin', 'IMPORT', r.id, r.candidate_code,
                jsonb_build_object('cv_link', jsonb_build_object('old', '', 'new', r.url)));
    end if;
    n := n + 1;
  end loop;
  return jsonb_build_object('filled', n);
end $$;

revoke all on function public.rr_name_tokens(text), public.sheet_sync_cv(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.sheet_sync_cv(jsonb, boolean) to service_role;
