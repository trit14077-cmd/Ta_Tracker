-- CHỈ ĐỌC. Vì sao hồ sơ trên web chưa có link CV, theo đúng điều kiện của sheet_sync_cv (0093).
-- Mỗi hồ sơ tính vào MỘT lý do (dòng khớp đầu tiên). In mã ứng viên, không in SĐT.
-- Chạy trên VM (đổi tên container nếu khác):  docker exec -i ta-tracker-gcp-db-1 psql -U postgres -d postgres < kiem-thieu-cv.sql
begin;
create or replace temp view thieu_cv as
with r as (
  select id, candidate_code, pic, full_name, right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9) as p9, btrim(coalesce(cv_link, '')) as cv
    from public.recruitment_records where not is_archived
), dup as (
  select right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9) as p9, count(*) as n from public.recruitment_records group by 1
), da_xoa as (
  select distinct record_id from public.audit_logs where coalesce(changes -> 'cv_link' ->> 'old', '') <> ''
)
select r.*, case
    when length(r.p9) < 9 then '1. Không có SĐT hợp lệ nên không ghép được'
    when dup.n > 1 then '2. SĐT nằm ở nhiều hồ sơ, bỏ qua để khỏi gắn nhầm người'
    when x.record_id is not null then '3. CV từng có rồi bị xóa hoặc đổi tay'
    else '4. Sheet không có CV cho SĐT này, tên không khớp, hoặc link không phải Google Drive'
  end as ly_do
from r left join dup using (p9) left join da_xoa x on x.record_id = r.id
where r.cv = '';

set transaction read only;
select count(*) as tong_ho_so, count(*) filter (where btrim(coalesce(cv_link, '')) = '') as thieu_cv from public.recruitment_records where not is_archived;
select ly_do, count(*) from thieu_cv group by 1 order by 1;
select coalesce(nullif(pic, ''), '(trống)') as ta, count(*) from thieu_cv group by 1 order by 2 desc;
select ly_do, candidate_code, pic, full_name from thieu_cv order by ly_do, pic, candidate_code limit 300;
rollback;
