-- 0057_interview_flow_links_bo_gaps (task 16): bổ sung 3 link của luồng BO mà sơ đồ BO thiếu so với luồng VH.
--  - BO bước 12 (Điều chỉnh / Đề xuất lại): Mẫu excel đề xuất lương, Email đề xuất lương (HOD & Line Manager).
--  - BO bước 18: Email thay đổi ngày nhận việc.
--  Dùng đúng URL tài liệu của luồng VH. Chạy lại không chèn trùng.

insert into public.interview_flow_links (step_id, title, url)
select s.id, v.title, v.url
from (values
    ('BO', 12, 'Mẫu excel đề xuất lương', 'https://docs.google.com/spreadsheets/d/1okMxwcwhXwmDnHlETYAufbUIB5l72ZJc/edit'),
    ('BO', 12, 'Email đề xuất lương (HOD & Line Manager)', 'https://docs.google.com/document/d/1-i2fde_7eSWgNzfY-KBLR8g1gQLNmmQG4Ejj_li45NM/edit'),
    ('BO', 18, 'Email thay đổi ngày nhận việc', 'https://docs.google.com/document/d/180evrY-QUQ9W7eAimV-E3pEOGu7YRfTiOJNaYsckYYw/edit')
) as v(flow, step_no, title, url)
join public.interview_flow_steps s on s.flow = v.flow and s.step_no = v.step_no
where not exists (
  select 1 from public.interview_flow_links l where l.step_id = s.id and l.url = v.url and l.title = v.title
);
