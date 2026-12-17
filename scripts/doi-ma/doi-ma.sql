-- Đổi mã ứng viên từ Sheet sang mã web theo PIC. Cần 0092. Chạy qua doi-ma.sh (tự bọc begin ... commit/rollback).
-- Không đổi: mã nhân viên (emp_id), hồ sơ TA tạo trên web (trừ mã kiểu Intern24000x), hồ sơ chưa có PIC.
\pset pager off
lock table public.recruitment_records in share row exclusive mode;

create temp table doi_ma_truoc on commit drop as
  select s.code, r.id from public.sheet_sync_state s join public.recruitment_records r on r.candidate_code = s.code or r.legacy_code = s.code;

create temp table doi_ma_map (id bigint primary key, pic text, ma_cu text, ma_moi text, ho_ten text) on commit drop;

do $$
declare r record; v_new text;
begin
  for r in select id, pic, candidate_code, full_name from public.recruitment_records order by pic, created_at, id loop
    v_new := public.rr_recode(r.id);
    if v_new is not null then insert into doi_ma_map values (r.id, r.pic, r.candidate_code, v_new, r.full_name); end if;
  end loop;
end $$;

-- Chốt an toàn: mọi mã Sheet trước đây trỏ tới hồ sơ nào thì sau khi đổi phải trỏ đúng hồ sơ đó.
do $$
declare bad int;
begin
  select count(*) into bad from doi_ma_truoc t
   where t.id is distinct from (select r.id from public.recruitment_records r
     where r.legacy_code = t.code or (r.candidate_code = t.code and coalesce(r.legacy_code, '') = '') limit 1);
  if bad > 0 then raise exception 'DUNG: % ma Sheet se khong con tro dung ho so sau khi doi. Da huy.', bad; end if;
end $$;

\echo '===== So ho so doi ma, theo PIC'
select pic, count(*) as so_ho_so, min(ma_cu) as vi_du_ma_cu, min(ma_moi) as vi_du_ma_moi from doi_ma_map group by pic order by pic;
select count(*) as tong_doi from doi_ma_map;
\echo '===== Khong doi'
select case
         when coalesce(legacy_code, '') <> '' then 'da co ma cu tu truoc'
         when public.rr_code_prefix(pic) = '' then 'chua co PIC'
         when import_batch_id is null then 'tao tren web'
         else 'ma Sheet da dung dang web'
       end as ly_do, count(*)
  from public.recruitment_records r
 where not exists (select 1 from doi_ma_map m where m.id = r.id)
 group by 1 order by 1;

\copy (select ma_cu, ma_moi, pic, ho_ten from doi_ma_map order by pic, ma_moi) to '/tmp/doi-ma-map.csv' csv header
