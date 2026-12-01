-- 0052_interview_flow (task 16, tab "Interview Flow"):
--  (1) interview_flow_steps  – MỘT luồng tuyển dụng chung (19 bước) lấy từ "Recruitment process_Operations/HOBO.pdf" (1/12/2026).
--      Mỗi bước: tên, người làm, mô tả, SLA, biểu mẫu/email đi kèm, ghi chú tracking. Admin sửa/thêm/xóa/đổi thứ tự được.
--  (2) interview_matrix      – Ma trận phỏng vấn: mỗi dòng = 1 (Dept, Region, Unit, Position) → PIC, Rank, vai trò + người đánh giá
--      ở R1..R4 và loại bài test. Nguồn: sheet "Interview_Matrix" (cột Flow: VH = vận hành, BO = back office).
--      Dữ liệu ma trận KHÔNG seed ở đây: admin dán từ Google Sheets bằng màn hình (hàm interview_matrix_import).
-- Quyền: mọi tài khoản đăng nhập được xem; chỉ admin sửa (cùng kiểu seat_positions, 0043).
-- Nội dung bước 18-19 và SLA của chúng chưa đọc đủ trong PDF: admin rà lại trên màn hình.

create or replace function public.tg_interview_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.tg_interview_touch() from public, anon, authenticated;

-- ---------------------------------------------------------------- (1) luồng chung
create table public.interview_flow_steps (
  id bigint generated always as identity primary key,
  step_no int not null check (step_no > 0),
  name text not null check (length(btrim(name)) > 0),
  owner text not null default '',
  detail text not null default '',
  sla text not null default '',
  forms text not null default '',
  note text not null default '',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create index interview_flow_steps_order on public.interview_flow_steps (step_no, id);
create trigger interview_flow_steps_touch before update on public.interview_flow_steps
  for each row execute function public.tg_interview_touch();

insert into public.interview_flow_steps (step_no, name, owner, detail, sla, forms, note) values
  (1, 'Tiếp nhận yêu cầu tuyển dụng', 'Line Manager & HRBP',
   'Bắt đầu quy trình tuyển dụng: nhận yêu cầu tuyển dụng từ phòng ban (Hiring Need / mã ghế).', '', '', ''),
  (2, 'Tạo nguồn', 'TA',
   'Đăng tin trên Facebook (Việc làm The Supra, acc cá nhân seeding), TikTok (Người Nhà Supra, Việc làm Kho - Supra lo), job site (Việc làm 24h, Chợ tốt, TopCV; vị trí Chuyên viên trở lên của Vận hành thêm Vietnamworks, LinkedIn, CareerViet). Chủ động tìm nguồn từ dữ liệu nội bộ, mạng xã hội, nền tảng tuyển dụng. Sàng lọc hồ sơ theo yêu cầu về kinh nghiệm, kỹ năng, địa điểm. Cập nhật dữ liệu ứng viên trên sheet chung.',
   'Đăng tin sau 24h nhận được yêu cầu tuyển dụng', 'Mẫu JD; Email cảm ơn đã ứng tuyển; Sheet database',
   'Job site: tracking chi phí, tiến độ, hiệu quả đăng tin. Facebook seeding: hiệu suất đăng bài. Facebook ads / TikTok ads: chi phí, hiệu quả. TikTok công ty: kế hoạch content.'),
  (3, 'Phỏng vấn vòng 1', 'TA',
   'Phỏng vấn sơ bộ qua điện thoại hoặc trực tiếp. Giới thiệu công ty, vị trí, môi trường, phúc lợi. Khai thác kinh nghiệm, thu nhập hiện tại, mong muốn nghề nghiệp, thời gian có thể nhận việc. Đánh giá sơ bộ mức phù hợp, ghi vào form đánh giá, cập nhật sheet chung. Đạt: đề xuất vòng 2. Không đạt: sang bước Từ chối ứng viên.',
   'Liên hệ ứng viên sau khi nhận thông tin ứng tuyển: Rank 6 tối đa 4h; Rank 5 trở lên tối đa 72h', 'Form đánh giá ứng viên; Sheet database',
   'Tracking chuyển đổi từ ứng tuyển đến sàng lọc hồ sơ. Note đầy đủ dữ liệu vào database.'),
  (4, 'Từ chối ứng viên', 'TA',
   'Gửi email / tin nhắn cảm ơn ứng viên không đạt.', 'Tối đa 7 ngày sau phỏng vấn vòng 1', 'Email từ chối ứng viên', ''),
  (5, 'Sắp xếp phỏng vấn (line-up)', 'TA',
   'Xác nhận lịch với kho. Rank 6: thường thứ Hai - thứ Bảy, hai khung 09:00 và 15:00 (kho đặc thù thì check lại; kho dọn hàng, kiểm kê, họp đột xuất thì chủ động dời). Rank 5 trở lên: kiểm tra lịch với Trưởng kho / Trưởng phòng. Thống nhất lịch với ứng viên, báo họ tên + sđt cho kho tiếp đón, gửi email / tin nhắn mời (thời gian, địa điểm, liên hệ, hướng dẫn). Duy trì kết nối với ứng viên.',
   'Rank 6: tối đa 1 ngày; Rank 5 trở lên: tối đa 2 ngày', 'Email mời phỏng vấn (cho ứng viên); Email đặt lịch phỏng vấn (hiring manager)',
   'Tracking conversion từ screen tới lên lịch hẹn. Note đầy đủ dữ liệu vào database.'),
  (6, 'Theo dõi tình trạng tham gia phỏng vấn (follow-up)', 'TA',
   'Trước ngày PV: nhắc lịch, hướng dẫn di chuyển. Trước giờ PV: xác nhận ứng viên đang đến / đã đến, theo dõi đúng giờ / trễ / vắng. Xử lý ứng viên không đến, hỗ trợ dời lịch (tối đa 3 lần), xác nhận lý do không tham gia.',
   'Trước 1 ngày và trước 1h diễn ra phỏng vấn vòng 2', 'Sheet database',
   'Tracking conversion từ line-up tới show-up. Note đầy đủ dữ liệu vào database.'),
  (7, 'Phỏng vấn vòng 2', 'Phòng ban liên quan',
   'Admin hỗ trợ đón ứng viên. Phòng ban liên quan phỏng vấn trực tiếp hoặc trực tuyến, hoàn thành biểu mẫu đánh giá và phản hồi trong thời gian quy định. Đạt: tiếp bước sau. Không đạt: Từ chối ứng viên.',
   'Ngày phỏng vấn vòng 2', 'Form đánh giá ứng viên; Sheet database', 'Tracking conversion từ show-up tới PV vòng 2.'),
  (8, 'Kiểm tra năng lực (nếu cần)', 'TA',
   'Kiểm tra năng lực theo yêu cầu của phòng ban (Excel, tính toán, lái xe nâng, technical...).',
   'Kiểm tra ngay sau PV vòng 2 (một số phòng ban kiểm tra trước PV vòng 2)', 'Folder bài kiểm tra năng lực của các kho',
   'TA kiểm tra trình độ Excel của ứng viên ở bước line-up.'),
  (9, 'Phỏng vấn vòng 3 (nếu cần)', 'Phòng ban liên quan',
   'Một vài vị trí cần PV vòng 3 với HOD, trực tiếp hoặc trực tuyến, hoàn thành biểu mẫu đánh giá. Đạt: sang Đề xuất lương. Không đạt: Từ chối ứng viên.',
   'Ngày phỏng vấn vòng 3', 'Email mời phỏng vấn (cho ứng viên); Email đặt lịch phỏng vấn (HOD)',
   'TA check lại đánh giá năng lực ở vòng 2 để trình HOD xem xét.'),
  (10, 'Đề xuất lương (salary proposal)', 'TA',
   'Đối chiếu mức lương nội bộ tại DC / phòng ban liên quan (TAM, HRBP, C&B hỗ trợ khi cần). Chuẩn bị và hoàn thiện phiếu đề xuất lương theo kết quả phỏng vấn, trao đổi và gửi TAM rà soát trước khi gửi phê duyệt.',
   'Tối đa 3 ngày', 'Mẫu phiếu đề xuất lương (excel)', ''),
  (11, 'Thống nhất đề xuất lương', 'TA',
   'Thống nhất mức đề xuất với HRBP, C&B. Gửi CV và kết quả đánh giá đến HOD và Line Manager (cc TAM) qua email để thống nhất và xác nhận tuyển dụng.',
   'Tối đa 3 ngày', 'Mẫu phiếu đề xuất lương (excel); Email đề xuất lương (HOD & Line Manager)', ''),
  (12, 'Điều chỉnh / Đề xuất lại', 'TA',
   'Nếu đề xuất lương được thống nhất thì gửi HRD xem xét phê duyệt. Nếu không, điều chỉnh mức đề xuất trong phạm vi khung lương và gửi lại hồ sơ để tiếp tục xem xét / phê duyệt.',
   'Tối đa 3 ngày', 'Mẫu phiếu đề xuất lương (excel); Email đề xuất lương (HOD & Line Manager)', ''),
  (13, 'Phê duyệt đề xuất lương (Rank 5 trở lên)', 'TAM & HRD',
   'TA gửi đề xuất lương cho TAM và HRD qua email (cc C&B và HRBP; vị trí thuộc bộ phận HR thì không cc HRBP). Hồ sơ đính kèm: đề xuất lương, CV, kết quả đánh giá từ phòng ban; Rank 4 trở lên thêm phiếu lương. HRD không phê duyệt thì điều chỉnh đề xuất lại hoặc từ chối ứng viên; được phê duyệt thì offer.',
   'Tối đa 3 ngày', 'Mẫu phiếu đề xuất lương (excel); Email đề xuất lương (TAM & HRD)', ''),
  (14, 'Offer', 'TA',
   'Liên hệ ứng viên trao đổi chi tiết, thương lượng lại lương (nếu cần), chế độ đãi ngộ và ngày nhận việc. Ứng viên chấp nhận thì gửi form thông tin nhân sự; soạn và gửi thư mời nhận việc (cc HRD & TAM), theo dõi phản hồi; hướng dẫn chuẩn bị hồ sơ cứng. Không nhận offer: xác nhận lý do và báo TAM, Ops.',
   'Tối đa 2 ngày', 'Mẫu Offer; Mẫu email offer', ''),
  (15, 'Nhập thông tin nhân sự & gửi email đến bộ phận liên quan', 'TA',
   'Nhập thông tin ứng viên lên SAP qua template 099 (tạo mã nhân viên) và ZHR250 (lưu định dạng "-16LE"). Tạo hợp đồng thử việc. Gửi 1 email nội bộ: Site (yêu cầu mã site), IT (tạo account nếu cần), MPO (mua laptop nếu cần). Gửi email thông báo Vận hành về nhân sự mới.',
   'Trước 3 ngày nhân sự mới nhận việc', 'Template 099; Template ZHR250; Email request trang thiết bị; Email thông báo với Vận hành', ''),
  (16, 'Duy trì kết nối với ứng viên', 'TA',
   'Gửi email nhắc thời gian và hồ sơ cần chuẩn bị khi đến nhận việc. Gửi email kế hoạch nhận việc của nhân sự mới cho phòng ban. Không nhận việc: quay lại xử lý theo lý do.',
   'Trước 1 ngày nhân sự mới nhận việc', 'Email nhắc nhận việc; Email nhắc kế hoạch nhận việc (Phòng ban)', ''),
  (17, 'Chào đón nhân sự mới & thu hồ sơ nhân sự', 'Admin',
   'Admin đón tiếp và hướng dẫn thủ tục nhận việc, kiểm tra hồ sơ và scan gửi TA; hằng tuần gửi bản cứng hồ sơ về TA. Nếu ứng viên chưa thể nhận việc thì duy trì kết nối với ứng viên, TA gửi email yêu cầu cut off và IT khóa tài khoản.',
   '2h đầu trong ngày nhận việc', 'Email thay đổi ngày onb; Email cut off', ''),
  (18, 'Ký hợp đồng thử việc', 'Admin',
   'Gửi hợp đồng thử việc điện tử (E-contract) và hối thúc nhân sự mới ký. Admin lấy dấu vân tay ra vào, hướng dẫn dùng Wincare. Bàn giao laptop (cấp Chuyên viên trở lên). L&D triển khai đào tạo định hướng (tối đa 3 ngày sau ngày nhận việc). E-contract lỗi thì in hợp đồng giấy ký, scan gửi TA.',
   '2h đầu trong ngày nhận việc', '', 'Cần rà lại SLA và biểu mẫu so với PDF.'),
  (19, 'Nhân sự mới đến bộ phận làm việc', '', '', '', '', 'Cần bổ sung mô tả / SLA.');

alter table public.interview_flow_steps enable row level security;
create policy ifs_read on public.interview_flow_steps for select to authenticated using (true);
create policy ifs_admin on public.interview_flow_steps for all to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));
revoke all on public.interview_flow_steps from anon, authenticated;
grant select, insert, update, delete on public.interview_flow_steps to authenticated;
grant all on public.interview_flow_steps to service_role;

-- ---------------------------------------------------------------- (2) ma trận phỏng vấn
create table public.interview_matrix (
  id bigint generated always as identity primary key,
  flow text not null default 'VH' check (length(btrim(flow)) > 0),
  dept text not null default '',
  region text not null default '',
  unit text not null default '',
  position text not null check (length(btrim(position)) > 0),
  pic text not null default '',
  rank text not null default '',
  r1_role text not null default '',
  r2_role text not null default '',
  r2_assessor text not null default '',
  test text not null default '',
  r3_role text not null default '',
  r3_assessor text not null default '',
  r4_role text not null default '',
  r4_assessor text not null default '',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create index interview_matrix_lookup on public.interview_matrix (unit, position);
create trigger interview_matrix_touch before update on public.interview_matrix
  for each row execute function public.tg_interview_touch();

alter table public.interview_matrix enable row level security;
create policy im_read on public.interview_matrix for select to authenticated using (true);
create policy im_admin on public.interview_matrix for all to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));
revoke all on public.interview_matrix from anon, authenticated;
grant select, insert, update, delete on public.interview_matrix to authenticated;
grant all on public.interview_matrix to service_role;

-- Nhập hàng loạt (dán từ Google Sheets), một giao dịch. p_replace = true: xóa toàn bộ rồi nạp lại; false: thêm vào.
-- p_rows: mảng object có các khóa trùng tên cột (flow, dept, ..., r4_assessor). Trả về số dòng đã nạp.
create or replace function public.interview_matrix_import(p_rows jsonb, p_replace boolean default false)
returns int language plpgsql set search_path = '' as $$
declare n int;
begin
  if not (select app.is_admin()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'p_rows must be a JSON array' using errcode = 'P0001';
  end if;
  if p_replace then
    delete from public.interview_matrix where true;
  end if;
  insert into public.interview_matrix
    (flow, dept, region, unit, position, pic, rank, r1_role, r2_role, r2_assessor, test, r3_role, r3_assessor, r4_role, r4_assessor)
  select coalesce(nullif(btrim(x->>'flow'), ''), 'VH'),
         btrim(coalesce(x->>'dept', '')), btrim(coalesce(x->>'region', '')), btrim(coalesce(x->>'unit', '')),
         btrim(x->>'position'), btrim(coalesce(x->>'pic', '')), btrim(coalesce(x->>'rank', '')),
         btrim(coalesce(x->>'r1_role', '')), btrim(coalesce(x->>'r2_role', '')), btrim(coalesce(x->>'r2_assessor', '')),
         btrim(coalesce(x->>'test', '')), btrim(coalesce(x->>'r3_role', '')), btrim(coalesce(x->>'r3_assessor', '')),
         btrim(coalesce(x->>'r4_role', '')), btrim(coalesce(x->>'r4_assessor', ''))
  from jsonb_array_elements(p_rows) x
  where length(btrim(coalesce(x->>'position', ''))) > 0;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.interview_matrix_import(jsonb, boolean) from public, anon;
grant execute on function public.interview_matrix_import(jsonb, boolean) to authenticated, service_role;
