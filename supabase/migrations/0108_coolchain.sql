-- 0108_coolchain.sql – Đổi "Coldchain" → "Coolchain" ở mọi nơi (bộ phận, kho, sơ đồ Seat). User chốt 28/12/2026.
-- Trigger aa_site_new (0104) dùng lại: nguồn ghi "Cool Chain" hay "Coldchain" đều tự thành "Coolchain".
-- Giữ nguyên như 0104/0105: nhật ký, danh sách OB đã chốt, dòng thưởng đã tính, phiếu Seat đã cấp mã. Chạy lại không đổi gì thêm.
-- Hoàn tác: supabase/rollback/0108_coolchain_rollback.sql.

-- Giữ cùng luật với shared/siteNames.ts.
create or replace function app.site_new(p text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when p ~* '^\s*dc\s+(?!hub\M)\S' then regexp_replace(p, '^\s*dc\s+', 'Retail ', 'i')
    when p ~* '^\s*ttpp\s+\S' then regexp_replace(p, '^\s*ttpp\s+', 'FMCG ', 'i')
    when p ~* '^\s*(cool|cold)\s*chain\M' then regexp_replace(p, '^\s*(cool|cold)\s*chain\M', 'Coolchain', 'i')
    else p end
$$;

create or replace function app.site_old(p text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when p ~ '^Retail \S' then regexp_replace(p, '^Retail ', 'DC ')
    when p ~ '^FMCG \S' then regexp_replace(p, '^FMCG ', 'TTPP ')
    when p ~ '^Coolchain\M' then regexp_replace(p, '^Coolchain', 'Cool Chain')
    else p end
$$;

do $$
declare r jsonb := app.site_rename_data(false);
begin
  raise notice '0108: %', r;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
    values (null, 'system', 'admin', 'SITE_RENAME', null, '', r);
end $$;

-- ============ sơ đồ Seat (cùng cách làm với 0105) ============
do $$
declare
  re constant text := '(cool|cold)\s*chain';
  nw constant text := 'Coolchain';
  n_del int; n_path int; n_req int;
begin
  -- nhánh tên mới đã có sẵn thì bỏ nhánh tên cũ
  delete from public.seat_org_paths o using public.seat_org_paths x
   where x.id <> o.id and x.ban = o.ban
     and (o.don_vi, o.phong, o.doi, o.to_nhom) is distinct from (x.don_vi, x.phong, x.doi, x.to_nhom)
     and (x.don_vi, x.phong, x.doi, x.to_nhom) = (regexp_replace(o.don_vi, re, nw, 'gi'), regexp_replace(o.phong, re, nw, 'gi'),
                                                 regexp_replace(o.doi, re, nw, 'gi'), regexp_replace(o.to_nhom, re, nw, 'gi'));
  get diagnostics n_del = row_count;
  update public.seat_org_paths set don_vi = regexp_replace(don_vi, re, nw, 'gi'), phong = regexp_replace(phong, re, nw, 'gi'),
         doi = regexp_replace(doi, re, nw, 'gi'), to_nhom = regexp_replace(to_nhom, re, nw, 'gi')
   where (don_vi, phong, doi, to_nhom) is distinct from (regexp_replace(don_vi, re, nw, 'gi'), regexp_replace(phong, re, nw, 'gi'),
                                                        regexp_replace(doi, re, nw, 'gi'), regexp_replace(to_nhom, re, nw, 'gi'));
  get diagnostics n_path = row_count;

  -- Chỉ đổi chữ, không đổi nhánh: tắt kiểm tra sơ đồ để phiếu cũ có nhánh đã bị admin bỏ không làm hỏng cả migration.
  alter table public.seat_requests disable trigger seat_requests_org_check;
  update public.seat_requests set don_vi = regexp_replace(don_vi, re, nw, 'gi'), phong = regexp_replace(phong, re, nw, 'gi'),
         doi = regexp_replace(doi, re, nw, 'gi'), to_nhom = regexp_replace(to_nhom, re, nw, 'gi'),
         nhom_site = regexp_replace(nhom_site, re, nw, 'gi')
   where status <> 'da_cap_ma'
     and (don_vi, phong, doi, to_nhom, nhom_site) is distinct from (regexp_replace(don_vi, re, nw, 'gi'), regexp_replace(phong, re, nw, 'gi'),
                                                        regexp_replace(doi, re, nw, 'gi'), regexp_replace(to_nhom, re, nw, 'gi'), regexp_replace(nhom_site, re, nw, 'gi'));
  get diagnostics n_req = row_count;
  alter table public.seat_requests enable trigger seat_requests_org_check;
  raise notice '0108: seat_org_paths % (removed %), seat_requests %', n_path, n_del, n_req;
end $$;
