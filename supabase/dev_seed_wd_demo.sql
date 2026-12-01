-- dev_seed_wd_demo.sql – DỮ LIỆU DEMO cho checklist WD. CHỈ CHẠY TRÊN PROJECT DEV (srzaejrysnoycodrarqo).
-- Tạo 3 PIC demo + 100 hồ sơ Joined DEMO001..DEMO100 (ob_month 'Nov-26') + step WD.
--   20 hồ sơ chưa có step  | 10 hồ sơ Done (đủ 37 bước) | 70 hồ sơ In-Progress (2 bước đang mở, có tên người chờ)
-- Mốc thời gian được lùi về quá khứ 1–25 ngày để cột "ngày chờ" có số liệu.
-- Dọn:  delete from public.recruitment_records where candidate_code like 'DEMO%';  delete from public.pics where code like 'DEMO%';
-- Có chốt chặn: DB có hơn 500 hồ sơ (nghĩa là dữ liệu thật) thì script tự dừng.

begin;

do $$
begin
  if (select count(*) from public.recruitment_records where candidate_code not like 'DEMO%') > 500 then
    raise exception 'Có vẻ đây là project product (nhiều hồ sơ thật). Dừng seed.';
  end if;
  if exists (select 1 from public.recruitment_records where candidate_code like 'DEMO%') then
    raise exception 'Đã có hồ sơ DEMO. Hãy dọn trước khi seed lại.';
  end if;
end $$;

insert into public.pics (code, name) values
  ('DEMO-TA',  'TA Demo 1'),
  ('DEMO-TA2', 'TA Demo 2'),
  ('DEMO-TA3', 'TA Demo 3')
on conflict (code) do nothing;

insert into public.recruitment_records
  (candidate_code, pic, full_name, position, site, ob_date, ob_status, ob_month)
select
  'DEMO' || lpad(i::text, 3, '0'),
  (array['DEMO-TA', 'DEMO-TA2', 'DEMO-TA3'])[1 + (i % 3)],
  'Ứng viên Mẫu ' || lpad(i::text, 3, '0'),
  (array['Nhân viên kho', 'Nhân viên QC', 'Tài xế xe nâng', 'Nhân viên hành chính'])[1 + (i % 4)],
  (array['Site A', 'Site B', 'Site C'])[1 + (i % 3)],
  date '2026-11-01' + (i % 28),
  'Joined',
  'Nov-26'
from generate_series(1, 100) as i;

-- Tắt trigger đóng dấu thời gian để đặt mốc quá khứ; bật lại ngay cuối script.
alter table public.candidate_wd_steps disable trigger candidate_wd_steps_stamp;

insert into public.candidate_wd_steps (record_id, step_key, status, pending_at, started_at, done_at)
select
  r.id,
  c.step_key,
  x.status,
  case when x.status = 'In-Progress'
       then (array['Anh Minh', 'Chị Lan', 'Anh Hùng', 'Chị Mai', 'Anh Tuấn', 'Chị Hà', 'Anh Khoa', 'Chị Ngọc'])[1 + ((x.i + c.ord) % 8)]
       else '' end,
  now() - make_interval(days => 1 + ((x.i + c.ord * 2) % 25)),
  case when x.status in ('Done', 'Cut-off')
       then now() - make_interval(days => 1 + ((x.i + c.ord * 2) % 25)) + interval '1 day' end
from (
  select rr.id, substr(rr.candidate_code, 5)::int as i
  from public.recruitment_records rr
  where rr.candidate_code like 'DEMO%'
) r
cross join public.wd_step_catalog c
cross join lateral (
  select r.i,
    case
      when r.i % 5 = 0 then null                                              -- chưa có step nào
      when r.i <= 12 then case when c.step_key = 'wd_account' and r.i % 7 = 0
                               then 'Cut-off' else 'Done' end                  -- 10 hồ sơ Done
      else (
        with k as (select 1 + ((r.i * 7) % 34) as k)                           -- bước đang mở đầu tiên (1..34)
        select case
          when c.ord < (select k from k) then
            case when c.step_key = 'wd_account' and r.i % 7 = 0 then 'Cut-off' else 'Done' end
          when c.ord in ((select k from k), (select k from k) + 1) then 'In-Progress'
          else null end
      )
    end as status
) x
where x.status is not null;

alter table public.candidate_wd_steps enable trigger candidate_wd_steps_stamp;

commit;

-- Kiểm tra: kỳ vọng 100 hồ sơ; 20 chưa có step; 70 In-Progress; 10 Done; 0 Cut-off ở mức hồ sơ.
select
  count(*)                                         as ho_so,
  count(*) filter (where wd_status = '')           as chua_co_step,
  count(*) filter (where wd_status = 'In-Progress') as in_progress,
  count(*) filter (where wd_status = 'Done')       as done,
  count(*) filter (where wd_status = 'Cut-off')    as cut_off,
  (select count(*) from public.candidate_wd_steps) as dong_step
from public.recruitment_records
where candidate_code like 'DEMO%';
