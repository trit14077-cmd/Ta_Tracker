-- 0056_interview_flow_links (task 16): link ngoài (Google Docs / Sheets / Drive) cho từng bước của Interview Flow.
--  - Bảng interview_flow_links: mỗi dòng = một link của một bước (tên hiển thị, URL http/https).
--  - Quyền: mọi tài khoản đăng nhập được xem; chỉ admin thêm, sửa, xóa (cùng kiểu 0052 và 0055).
--  - Nạp sẵn 67 link lấy từ sơ đồ "Recruitment process" (trang VH New và BO New). URL đã bỏ tham số tài khoản (ouid, usp).
--  - Chạy lại không chèn trùng (bỏ qua dòng đã có cùng bước + URL + tên).
--  - Số trên huy hiệu kẹp giấy của sơ đồ = số file + số link.

create table if not exists public.interview_flow_links (
  id bigint generated always as identity primary key,
  step_id bigint not null references public.interview_flow_steps (id) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  url text not null check (url ~* '^https?://[^[:space:]]+$'),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists interview_flow_links_step on public.interview_flow_links (step_id, id);

alter table public.interview_flow_links enable row level security;
drop policy if exists ifl_read on public.interview_flow_links;
create policy ifl_read on public.interview_flow_links for select to authenticated using (true);
drop policy if exists ifl_admin on public.interview_flow_links;
create policy ifl_admin on public.interview_flow_links for all to authenticated
  using (app.is_admin()) with check (app.is_admin());
revoke all on public.interview_flow_links from anon, authenticated;
grant select, insert, update, delete on public.interview_flow_links to authenticated;
grant all on public.interview_flow_links to service_role;

-- ---------------------------------------------------------------- Dữ liệu từ sơ đồ
insert into public.interview_flow_links (step_id, title, url)
select s.id, v.title, v.url
from (values
    ('VH', 2, 'Mẫu JD', 'https://docs.google.com/document/d/1wclQfyitbpf4FnHUOJFvvXof0__IA0nN/edit'),
    ('VH', 2, 'Email cảm ơn đã ứng tuyển', 'https://docs.google.com/document/d/1yJuLS3nVl4nqsCMzXxatpW46p5fWOexeekeMCG3zBcw/edit'),
    ('VH', 2, 'Sheet database (cột A đến O)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('VH', 3, 'Form đánh giá ứng viên', 'https://docs.google.com/spreadsheets/d/1_EZrDWMk2OPLv9b9IIumWnnWS1unPgf9/edit'),
    ('VH', 3, 'Sheet database', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('VH', 4, 'Email từ chối ứng viên', 'https://docs.google.com/document/d/1h9W6h9njGhe3Zu2WmYfr__g8lx5iLMt4J6rOE_ViHo0/edit'),
    ('VH', 5, 'Email mời phỏng vấn (cho ứng viên)', 'https://docs.google.com/document/d/1Fq_n2M35UwIJwD0QcZwk9et90M7ybyvitokw92eCnLY/edit'),
    ('VH', 5, 'Email đặt lịch phỏng vấn (hiring manager)', 'https://docs.google.com/document/d/1qpZhxCpI5Z0_AHeutGZOdxWeBoUBAFUp2FKFjO1o-w0/edit'),
    ('VH', 5, 'Sheet database (cột Q & R)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('VH', 6, 'Sheet database (cột S)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('VH', 7, 'Form đánh giá ứng viên', 'https://docs.google.com/spreadsheets/d/1_EZrDWMk2OPLv9b9IIumWnnWS1unPgf9/edit'),
    ('VH', 7, 'Sheet database (cột S)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('VH', 8, 'Folder bài kiểm tra năng lực', 'https://drive.google.com/drive/folders/1bj1e2RgzL_sjYNHizg0m8ji1R1PR_MyS'),
    ('VH', 9, 'Email mời phỏng vấn (cho ứng viên)', 'https://docs.google.com/document/d/1Nnglmdf2uEMfiMtm76ElGEoca3AR9mzmG4HqtFQ2NhA/edit'),
    ('VH', 9, 'Email đặt lịch phỏng vấn (HOD)', 'https://docs.google.com/document/d/17CGtF11wDTjCKAyfAAUkkopfcv-_NlqUh4c4qqN5Ahg/edit'),
    ('VH', 9, 'Sheet database (cột X đến AC)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('VH', 10, 'Mẫu excel đề xuất lương', 'https://docs.google.com/spreadsheets/d/1okMxwcwhXwmDnHlETYAufbUIB5l72ZJc/edit'),
    ('VH', 11, 'Mẫu excel đề xuất lương', 'https://docs.google.com/spreadsheets/d/1okMxwcwhXwmDnHlETYAufbUIB5l72ZJc/edit'),
    ('VH', 11, 'Email đề xuất lương (HOD & Line Manager)', 'https://docs.google.com/document/d/1-i2fde_7eSWgNzfY-KBLR8g1gQLNmmQG4Ejj_li45NM/edit'),
    ('VH', 12, 'Mẫu excel đề xuất lương', 'https://docs.google.com/spreadsheets/d/1okMxwcwhXwmDnHlETYAufbUIB5l72ZJc/edit'),
    ('VH', 12, 'Email đề xuất lương (HOD & Line Manager)', 'https://docs.google.com/document/d/1-i2fde_7eSWgNzfY-KBLR8g1gQLNmmQG4Ejj_li45NM/edit'),
    ('VH', 13, 'Mẫu excel đề xuất lương', 'https://docs.google.com/spreadsheets/d/1okMxwcwhXwmDnHlETYAufbUIB5l72ZJc/edit'),
    ('VH', 13, 'Email đề xuất lương (TAM & HRD)', 'https://docs.google.com/document/d/1p51HunEUa0FnS6ag31UDf5ZgfoM3HUBWcWa9NXTZxg0/edit'),
    ('VH', 14, 'Mẫu Offer', 'https://docs.google.com/document/d/1KlJXf6Tl9R5Zeuot4R8PJC1JccaqoJSs/edit'),
    ('VH', 14, 'Mẫu email offer', 'https://docs.google.com/document/d/1HqM6Cy35Qlhp946Cc4FhAJqwM90JmoX9WRaIWVrm3ZE/edit'),
    ('VH', 14, 'Sheet database (cột AK đến AW)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('VH', 16, 'Template 099', 'https://docs.google.com/spreadsheets/d/1mCnjaX5zWpBKo3MP42-QNg6d5tcrlQvw/edit'),
    ('VH', 16, 'Template ZHR250', 'https://docs.google.com/spreadsheets/d/1mgyOruTpYoY6tw4R_idOrWsw_yXLCx0H/edit'),
    ('VH', 16, 'Email request trang thiết bị', 'https://docs.google.com/document/d/1LuEgy2b38oqDvRKkK8dUJFTcSRYXQVhIfBEJdhhgAzw/edit'),
    ('VH', 16, 'Email thông báo với Vận hành', 'https://docs.google.com/document/d/1F9xdxrHczzVjTWau-gHpNNha0uAOzWuMvwWGNJ797I8/edit'),
    ('VH', 17, 'Email nhắc nhận việc', 'https://docs.google.com/document/d/1Mg_xp-wsst4tsZkZ8_kpPU_aUIIjaTTG9IZ-OnGsqsw/edit'),
    ('VH', 17, 'Email nhắc kế hoạch nhận việc (Phòng ban)', 'https://docs.google.com/document/d/1B__YwDBY282yWXHfOLO7dWi10iXnozKc9mdPvWSlk0s/edit'),
    ('VH', 18, 'Email thay đổi ngày nhận việc', 'https://docs.google.com/document/d/180evrY-QUQ9W7eAimV-E3pEOGu7YRfTiOJNaYsckYYw/edit'),
    ('VH', 18, 'Email cut off', 'https://docs.google.com/document/d/1ZEycf4oZhMdnOq02Z48vEFdH3fc2zve35gaDqZi4epw/edit'),
    ('VH', 18, 'Sheet database (cột AE đến AI)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('BO', 2, 'Mẫu JD', 'https://docs.google.com/document/d/1wclQfyitbpf4FnHUOJFvvXof0__IA0nN/edit'),
    ('BO', 2, 'Email cảm ơn đã ứng tuyển', 'https://docs.google.com/document/d/1yJuLS3nVl4nqsCMzXxatpW46p5fWOexeekeMCG3zBcw/edit'),
    ('BO', 2, 'Sheet database (cột A đến O)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('BO', 3, 'Form đánh giá ứng viên', 'https://docs.google.com/spreadsheets/d/1_EZrDWMk2OPLv9b9IIumWnnWS1unPgf9/edit'),
    ('BO', 3, 'Sheet database', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('BO', 4, 'Email từ chối ứng viên', 'https://docs.google.com/document/d/1h9W6h9njGhe3Zu2WmYfr__g8lx5iLMt4J6rOE_ViHo0/edit'),
    ('BO', 5, 'Email mời phỏng vấn (cho ứng viên)', 'https://docs.google.com/document/d/1Fq_n2M35UwIJwD0QcZwk9et90M7ybyvitokw92eCnLY/edit'),
    ('BO', 5, 'Email đặt lịch phỏng vấn (hiring manager)', 'https://docs.google.com/document/d/1qpZhxCpI5Z0_AHeutGZOdxWeBoUBAFUp2FKFjO1o-w0/edit'),
    ('BO', 5, 'Sheet database (cột Q & R)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('BO', 6, 'Sheet database (cột S)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('BO', 7, 'Form đánh giá ứng viên', 'https://docs.google.com/spreadsheets/d/1_EZrDWMk2OPLv9b9IIumWnnWS1unPgf9/edit'),
    ('BO', 7, 'Sheet database (cột S)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('BO', 8, 'Folder bài kiểm tra năng lực', 'https://drive.google.com/drive/folders/1bj1e2RgzL_sjYNHizg0m8ji1R1PR_MyS'),
    ('BO', 9, 'Email mời phỏng vấn (cho ứng viên)', 'https://docs.google.com/document/d/1Nnglmdf2uEMfiMtm76ElGEoca3AR9mzmG4HqtFQ2NhA/edit'),
    ('BO', 9, 'Email đặt lịch phỏng vấn (HOD)', 'https://docs.google.com/document/d/17CGtF11wDTjCKAyfAAUkkopfcv-_NlqUh4c4qqN5Ahg/edit'),
    ('BO', 9, 'Sheet database (cột X đến AC)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('BO', 10, 'Mẫu excel đề xuất lương', 'https://docs.google.com/spreadsheets/d/1okMxwcwhXwmDnHlETYAufbUIB5l72ZJc/edit'),
    ('BO', 11, 'Mẫu excel đề xuất lương', 'https://docs.google.com/spreadsheets/d/1okMxwcwhXwmDnHlETYAufbUIB5l72ZJc/edit'),
    ('BO', 11, 'Email đề xuất lương (HOD & Line Manager)', 'https://docs.google.com/document/d/1-i2fde_7eSWgNzfY-KBLR8g1gQLNmmQG4Ejj_li45NM/edit'),
    ('BO', 13, 'Mẫu excel đề xuất lương', 'https://docs.google.com/spreadsheets/d/1okMxwcwhXwmDnHlETYAufbUIB5l72ZJc/edit'),
    ('BO', 13, 'Email đề xuất lương (TAM & HRD)', 'https://docs.google.com/document/d/1p51HunEUa0FnS6ag31UDf5ZgfoM3HUBWcWa9NXTZxg0/edit'),
    ('BO', 14, 'Mẫu Offer', 'https://docs.google.com/document/d/1KlJXf6Tl9R5Zeuot4R8PJC1JccaqoJSs/edit'),
    ('BO', 14, 'Mẫu email offer', 'https://docs.google.com/document/d/1HqM6Cy35Qlhp946Cc4FhAJqwM90JmoX9WRaIWVrm3ZE/edit'),
    ('BO', 14, 'Sheet database (cột AK đến AW)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit'),
    ('BO', 16, 'Template 099', 'https://docs.google.com/spreadsheets/d/1mCnjaX5zWpBKo3MP42-QNg6d5tcrlQvw/edit'),
    ('BO', 16, 'Template ZHR250', 'https://docs.google.com/spreadsheets/d/1mgyOruTpYoY6tw4R_idOrWsw_yXLCx0H/edit'),
    ('BO', 16, 'Email request trang thiết bị', 'https://docs.google.com/document/d/1LuEgy2b38oqDvRKkK8dUJFTcSRYXQVhIfBEJdhhgAzw/edit'),
    ('BO', 16, 'Email thông báo với bộ phận', 'https://docs.google.com/document/d/1aMf6hjrgrv_Vv4EmHDt3gLJuJXexzJjKr6yBCjI2BSs/edit'),
    ('BO', 17, 'Email nhắc nhận việc', 'https://docs.google.com/document/d/1Mg_xp-wsst4tsZkZ8_kpPU_aUIIjaTTG9IZ-OnGsqsw/edit'),
    ('BO', 17, 'Email nhắc kế hoạch nhận việc (Phòng ban)', 'https://docs.google.com/document/d/1B__YwDBY282yWXHfOLO7dWi10iXnozKc9mdPvWSlk0s/edit'),
    ('BO', 18, 'Email cut off', 'https://docs.google.com/document/d/1ZEycf4oZhMdnOq02Z48vEFdH3fc2zve35gaDqZi4epw/edit'),
    ('BO', 18, 'Sheet database (cột AE đến AI)', 'https://docs.google.com/spreadsheets/d/13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo/edit')
) as v(flow, step_no, title, url)
join public.interview_flow_steps s on s.flow = v.flow and s.step_no = v.step_no
where not exists (
  select 1 from public.interview_flow_links l where l.step_id = s.id and l.url = v.url and l.title = v.title
);
