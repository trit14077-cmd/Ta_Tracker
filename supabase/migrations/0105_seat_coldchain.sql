-- 0105: sơ đồ Seat đổi "Cool Chain" → "Coldchain" ("Coldchain Logistics", "Kho Coldchain"), cùng đợt đổi tên với 0104.
-- Phiếu chưa cấp mã đổi theo; phiếu đã cấp mã (da_cap_ma) bị khóa nên giữ tên lúc cấp. Chạy lại không đổi gì thêm.
-- Hoàn tác: supabase/rollback/0105_seat_coldchain_rollback.sql
do $$
declare
  re constant text := '(cool|cold)\s*chain';
  nw constant text := 'Coldchain';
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
  raise notice '0105: seat_org_paths % (removed %), seat_requests %', n_path, n_del, n_req;
end $$;
