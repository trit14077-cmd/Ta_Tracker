-- Hoàn tác 0105: trả lại "Cool Chain Logistics", "Kho Cool Chain" cho sơ đồ và phiếu chưa cấp mã.
do $$
begin
  update public.seat_org_paths set don_vi = replace(don_vi, 'Coldchain', 'Cool Chain'), phong = replace(phong, 'Coldchain', 'Cool Chain')
   where don_vi like '%Coldchain%' or phong like '%Coldchain%';
  alter table public.seat_requests disable trigger seat_requests_org_check;
  update public.seat_requests set don_vi = replace(don_vi, 'Coldchain', 'Cool Chain'), phong = replace(phong, 'Coldchain', 'Cool Chain'),
         nhom_site = replace(nhom_site, 'Coldchain', 'Cool Chain')
   where status <> 'da_cap_ma' and (don_vi like '%Coldchain%' or phong like '%Coldchain%' or nhom_site like '%Coldchain%');
  alter table public.seat_requests enable trigger seat_requests_org_check;
end $$;
