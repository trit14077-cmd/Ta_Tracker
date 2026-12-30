# Danh sách màn hình TA Tracker

Lập 25/12/2026 từ code trên `main` (10651cc). Mỗi khi thêm, bỏ hoặc làm xong một màn thì sửa file này.

**Tổng: 77 màn** = 51 trên máy tính + 12 trang ngoài và DC Hub + 14 trên điện thoại. Kèm 32 nhóm hộp thoại.
Con số 79 trong bộ prompt không khớp cách đếm này. Ở đây mỗi tab trong trang là một màn; chế độ xem ngày/tuần/tháng của Lịch và các bộ lọc nhanh không tính riêng.

**Quyền:** TA thấy tab theo phần Admin tick (`allowed_tabs`). Mặc định TA thấy hết các tab không dành riêng cho Admin; Intern chỉ thấy Tổng quan, Ứng viên, Công việc, Lịch, Interview Flow. Dữ liệu bên trong vẫn do RLS quyết.

**Trạng thái:** "Chưa làm" nghĩa là chưa làm theo phase của màn đó. Phase 2 đã đổi menu, thanh trên và thành phần chung cho cả app. Phase là đề xuất, dựa trên phạm vi từng phase trong bộ prompt.

| Phase | Số màn | Tiến độ |
|---|---|---|
| 2 | 1 | chưa làm 1 |
| 3 | 11 | xong, chờ nghiệm thu 11 |
| 4A | 28 | chưa làm 11, xong chờ nghiệm thu 17 |
| 4B | 4 | chưa làm 4 |
| 5 | 7 | chưa làm 7 |
| 6A | 14 | chưa làm 14 |
| 6B | 12 | chưa làm 12 |

## 1. App trên máy tính

| # | Module | Màn hình | Route | Quyền | Phase | Trạng thái | File |
|---|---|---|---|---|---|---|---|
| 1 | Tổng quan | Điều hành | `#/overview` | Admin, TA | 3 | Xong, chờ nghiệm thu | `components/ControlCenter.tsx` |
| 2 | Tổng quan | Việc hôm nay | `#/overview/today` | Admin, TA | 3 | Xong, chờ nghiệm thu | `components/OverviewHome.tsx` |
| 3 | Ứng viên | Danh sách ứng viên | `#/candidates` | Admin, TA | 4A | Xong, chờ nghiệm thu | `components/CandidateTableView.tsx` |
| 4 | Ứng viên | Kanban | `#/candidates` (nút chuyển) | Admin, TA | 5 | Chưa làm | `components/KanbanBoardView.tsx` |
| 5 | Công việc | Công việc | `#/tasks` | Admin, TA | 4A | Xong, chờ nghiệm thu | `components/TasksView.tsx` |
| 6 | Lịch | Lịch ngày, tuần, tháng, danh sách | `#/calendar` | Admin, TA | 5 | Chưa làm | `components/CalendarView.tsx` |
| 7 | Lịch | Phỏng vấn gửi kho (trước là tab Báo kho) | `#/calendar` (ô lọc loại lịch) | Admin, TA | 3 | Xong, chờ nghiệm thu | `components/CalendarSiteReport.tsx` |
| 8 | Theo dõi WD | Tổng quan WD | `#/follow_wd` | Admin, TA | 3 | Xong, chờ nghiệm thu | `components/FollowWdDashboard.tsx` |
| 9 | Theo dõi WD | Nhắc việc | `#/follow_wd` (tab trong trang) | Admin, TA | 5 | Chưa làm | `components/FollowWdView.tsx` |
| 10 | Theo dõi WD | Danh sách | `#/follow_wd` (tab trong trang) | Admin, TA | 4A | Xong, chờ nghiệm thu | `components/FollowWdView.tsx` |
| 11 | Chỉ tiêu | Chỉ tiêu | `#/targets` | Admin, TA | 4A | Chưa làm | `components/TargetsView.tsx` |
| 12 | Yêu cầu tuyển dụng | Yêu cầu tuyển dụng | `#/hiring_requests` | Admin, TA | 4A | Xong, chờ nghiệm thu | `components/HiringRequestsView.tsx` |
| 13 | Hồ sơ nhân sự | Hồ sơ nhân sự | `#/hr_profiles` | Admin, TA | 4A | Xong, chờ nghiệm thu | `components/HrProfilesView.tsx` |
| 14 | Interview Flow | Quy trình | `#/interview_flow` | Admin, TA | 5 | Chưa làm | `components/InterviewFlowView.tsx` |
| 15 | Interview Flow | Interview Matrix | `#/interview_flow` (tab trong trang) | Admin, TA | 5 | Chưa làm | `components/InterviewFlowView.tsx` |
| 16 | Hiring Operation | Tổng quát | `#/hiring_operation` | Admin, TA | 4A | Xong, chờ nghiệm thu | `components/HiringOverview.tsx` |
| 17 | Hiring Operation | Chi tiết | `#/hiring_operation` (tab trong trang) | Admin, TA | 4A | Xong, chờ nghiệm thu | `components/HiringLookup.tsx` |
| 18 | Hiring Operation | Bảng | `#/hiring_operation` (tab trong trang) | Admin, TA | 4A | Xong, chờ nghiệm thu | `components/HiringOperationView.tsx` |
| 18a | Trang tuyển dụng (JD) | Danh sách, soạn trang | `#/jd_pages` | Admin, tài khoản được cấp quyền `jd_pages` | Ngoài phase | Xong, chờ nghiệm thu | `components/JdPagesView.tsx` |
| 19 | Mã ghế | Mã ghế | `#/seat_codes` | Admin, TA | 4A | Xong, chờ nghiệm thu | `components/SeatRequestsView.tsx` |
| 20 | Chốt OB / CnB | Xem trước | `#/cnb_ob` | Admin, TA | 4B | Chưa làm | `components/CnbObView.tsx` |
| 21 | Chốt OB / CnB | Đã chốt | `#/cnb_ob` (tab trong trang) | Admin, TA | 4B | Chưa làm | `components/CnbObView.tsx` |
| 22 | DC Hub (quản trị) | Quản lý DC Hub | `#/dc_hub` | Admin | 4A | Chưa làm | `components/DcHubView.tsx` |
| 23 | DC Hub (quản trị) | Nhân sự theo DC | `#/dc_hub` (tab trong trang) | Admin | 4A | Chưa làm | `components/DcHubView.tsx` |
| 24 | DC Hub (quản trị) | Biến động nhân sự | `#/dc_hub` (tab trong trang) | Admin | 4A | Chưa làm | `components/DcHubView.tsx` |
| 25 | DC Hub (quản trị) | Yêu cầu từ DC | `#/dc_hub` (tab trong trang) | Admin | 5 | Chưa làm | `components/DcHubView.tsx` |
| 26 | Bonus | Referral | `#/bonus/referral` | Admin | 4A | Xong, chờ nghiệm thu | `components/BonusReferralPanel.tsx` |
| 27 | Bonus | Sign-on | `#/bonus/signon` | Admin | 4A | Xong, chờ nghiệm thu | `components/BonusSignonPanel.tsx` |
| 28 | Bonus | TA Credit | `#/bonus/ta_credit` | Admin | 4A | Xong, chờ nghiệm thu | `components/BonusTaCreditPanel.tsx` |
| 29 | Bonus | Onsite | `#/bonus/onsite` | Admin | 4A | Xong, chờ nghiệm thu | `components/BonusOnsitePanel.tsx` |
| 30 | Bonus | CTV / Freelancer | `#/bonus/freelancer` | Admin | 4A | Xong, chờ nghiệm thu | `components/BonusFreelancerPanel.tsx` |
| 31 | Bonus | Tổng hợp | `#/bonus/summary` | Admin | 4A | Xong, chờ nghiệm thu | `components/BonusSummaryPanel.tsx` |
| 32 | Bonus | Cấu hình | `#/bonus/settings` | Admin | 4A | Xong, chờ nghiệm thu | `components/BonusSettings.tsx` |
| 33 | Bonus | Bonus của tôi | `#/bonus/mine` | TA | 4A | Xong, chờ nghiệm thu | `components/BonusView.tsx` |
| 34 | Bonus | Đăng ký Onsite | `#/bonus/onsite_register` | TA | 4B | Chưa làm | `components/OnsiteRegisterPanel.tsx` |
| 35 | CTV | Hồ sơ CTV | `#/ctv` | Admin, TA | 4A | Chưa làm | `components/CtvView.tsx` |
| 36 | CTV | Sheet quản lý | `#/ctv` (tab trong trang) | Admin, TA | 4A | Chưa làm | `components/CtvSheet.tsx` |
| 37 | CTV | Ứng viên của CTV | `#/ctv` (tab trong trang) | Admin, TA | 4A | Chưa làm | `components/CtvView.tsx` |
| 38 | Báo cáo | Báo cáo | `#/reports` | Admin, TA | 3 | Xong, chờ nghiệm thu | `components/OverviewDashboard.tsx` |
| 38b | Báo cáo HR (mục con) | Báo cáo | `#/reports` | Admin | 3 | Xong, chờ nghiệm thu | `components/HrReportView.tsx` |
| 39 | FFM | FFM (Tổng quan) | `#/ffm` | Admin, TA | 3 | Xong, chờ nghiệm thu | `components/FfmView.tsx` |
| 40 | FFM | FFM Week | `#/ffm` (tab trong trang) | Admin, TA | 3 | Xong, chờ nghiệm thu | `components/FfmWeekBoard.tsx`, `components/FfmTreeTable.tsx`, `components/FfmReview.tsx` |
| 41 | FFM | FFM Month | `#/ffm` (tab trong trang) | Admin, TA | 3 | Xong, chờ nghiệm thu | `components/FfmMonthBoard.tsx`, `components/FfmTreeTable.tsx` |
| 42 | FFM | Attrition | `#/ffm` (tab trong trang) | Admin, TA | 3 | Xong, chờ nghiệm thu. Có 2 tab con: Chart (TOR theo quý, quý TB tháng, tháng, tổng quan; xuất Excel; headcount tự lấy từ bảng FFM), Data raw (Admin; TA phải được tick quyền) | `components/FfmAttrition.tsx`, `TorReport.tsx`, `AttritionTor.tsx`, `AttritionLeavers.tsx`, `AttritionRaw.tsx` |
| 42a | FFM | Report Week | `#/ffm` (tab trong trang) | Admin, TA | 3 | Xong, chờ nghiệm thu. Theo sheet report-ver2; cần migration 0131 | `components/FfmReport.tsx` |
| 42b | FFM | Report Month | `#/ffm` (tab trong trang) | Admin, TA | 3 | Xong, chờ nghiệm thu. Theo sheet report_bymonth; cần migration 0131 | `components/FfmReport.tsx` |
| 43 | Cài đặt | Nhập Excel | `#/import_excel` | Admin | 4B | Chưa làm | `components/ImportExcelView.tsx` |
| 44 | Cài đặt | Drop-list | `#/droplist` | Admin | 4A | Chưa làm | `components/DropdownAdminView.tsx` |
| 45 | Cài đặt | Không tuyển lại | `#/rehire` | Admin | 5 | Chưa làm | `components/RehireAdminView.tsx` |
| 46 | Cài đặt | Nhật ký | `#/audit` | Admin, TA | 4A | Chưa làm | `components/AuditLogView.tsx` |
| 47 | Cài đặt | Tài khoản | `#/users` | Admin, TA được cấp quyền tạo Intern | 4A | Chưa làm | `components/UserAdminView.tsx` |
| 48 | Hỗ trợ | Hướng dẫn | `#/guide` | Admin, TA | 2 | Chưa làm | `components/GuideView.tsx` |
| 49 | Hỗ trợ | Help / Góp ý | `#/help` | Admin, TA | 4A | Chưa làm | `components/FeedbackView.tsx` |

## 2. Trang ngoài và DC Hub

| # | Module | Màn hình | Route | Quyền | Phase | Trạng thái | File |
|---|---|---|---|---|---|---|---|
| 50 | Trang ngoài | Đăng nhập | / (chưa đăng nhập) | Mọi người | 6B | Chưa làm | `components/LoginScreen.tsx` |
| 51 | Trang ngoài | Form ứng tuyển | /apply | Ứng viên | 6B | Chưa làm | `components/PublicApplyForm.tsx` |
| 52 | Trang ngoài | Form nhân sự tự điền | /nhan-su | Người mới nhận việc | 6B | Chưa làm | `components/PublicHrForm.tsx` |
| 53 | DC Hub | Đăng nhập DC Hub | `/dc/<mã DC>` hoặc tên miền riêng | Tài khoản DC | 6B | Chưa làm | `components/HubPage.tsx` |
| 54 | DC Hub | Tổng quan | `/dc/<mã DC>` hoặc tên miền riêng | Tài khoản DC | 6B | Chưa làm | `components/HubPage.tsx` |
| 55 | DC Hub | Nhân sự | `/dc/<mã DC>` hoặc tên miền riêng | Tài khoản DC | 6B | Chưa làm | `components/HubPage.tsx` |
| 56 | DC Hub | Ra / Vào | `/dc/<mã DC>` hoặc tên miền riêng | Tài khoản DC | 6B | Chưa làm | `components/HubPage.tsx` |
| 57 | DC Hub | Thuyên chuyển | `/dc/<mã DC>` hoặc tên miền riêng | Tài khoản DC | 6B | Chưa làm | `components/HubPage.tsx` |
| 58 | DC Hub | Thăng tiến | `/dc/<mã DC>` hoặc tên miền riêng | Tài khoản DC | 6B | Chưa làm | `components/HubPage.tsx` |
| 59 | DC Hub | FFM | `/dc/<mã DC>` hoặc tên miền riêng | Tài khoản DC | 6B | Chưa làm | `components/HubPage.tsx` |
| 60 | DC Hub | Yêu cầu tuyển | `/dc/<mã DC>` hoặc tên miền riêng | Tài khoản DC | 6B | Chưa làm | `components/HubPage.tsx` |
| 61 | DC Hub | Phỏng vấn | `/dc/<mã DC>` hoặc tên miền riêng | Tài khoản DC | 6B | Chưa làm | `components/HubPage.tsx` |

Mỗi DC có thể bị tắt bớt tab, nên số tab nhìn thấy có thể ít hơn.

## 3. App trên điện thoại
Các màn này không có route riêng.

| # | Module | Màn hình | Route | Quyền | Phase | Trạng thái | File |
|---|---|---|---|---|---|---|---|
| 62 | Điện thoại | Đăng nhập | – | Admin, TA | 6A | Chưa làm | `mobile/MobileLogin.tsx` |
| 63 | Điện thoại | Trang chủ | – | TA | 6A | Chưa làm | `mobile/MobileHome.tsx` |
| 64 | Điện thoại | Số tổng | – | Admin | 6A | Chưa làm | `mobile/MobileAdminHome.tsx` |
| 65 | Điện thoại | Tìm | – | Admin, TA | 6A | Chưa làm | `mobile/MobileSearch.tsx` |
| 66 | Điện thoại | Thêm / sửa ứng viên | – | Admin, TA | 6A | Chưa làm | `mobile/MobileFullForm.tsx` |
| 67 | Điện thoại | Duyệt | – | Admin | 6A | Chưa làm | `mobile/MobileApprovals.tsx` |
| 68 | Điện thoại | Lịch | – | Admin, TA | 6A | Chưa làm | `mobile/MobileCalendar.tsx` |
| 69 | Điện thoại | Thông báo | – | Admin, TA | 6A | Chưa làm | `mobile/MobileNotifications.tsx` |
| 70 | Điện thoại | Hồ sơ ứng viên | – | Admin, TA | 6A | Chưa làm | `mobile/MobileCandidate.tsx` |
| 71 | Điện thoại | Đơn ứng tuyển | – | Admin, TA | 6A | Chưa làm | `mobile/MobileApplications.tsx` |
| 72 | Điện thoại | Theo dõi WD | – | Admin, TA | 6A | Chưa làm | `mobile/MobileFollowWd.tsx` |
| 73 | Điện thoại | Checklist WD | – | Admin, TA | 6A | Chưa làm | `mobile/MobileWdChecklist.tsx` |
| 74 | Điện thoại | Hướng dẫn | – | Admin, TA | 6A | Chưa làm | `mobile/MobileGuide.tsx` |
| 75 | Điện thoại | Chỉ dùng trên máy tính | – | Admin, TA | 6A | Chưa làm | `mobile/MobileDesktopOnly.tsx` |

## 4. Hộp thoại và ngăn kéo
Không tính vào tổng số màn. Phase 5 phải rà hết danh sách này.

| # | Hộp thoại | Phase | Trạng thái | File |
|---|---|---|---|---|
| 1 | Form ứng viên (thêm, sửa) | 4B | Chưa làm | `components/CandidateFormView.tsx` |
| 2 | Thông tin nhân sự | 4B | Xong, chờ nghiệm thu | `components/HrInfoBanner.tsx` |
| 3 | Hồ sơ nhân viên | 4B | Chưa làm | `components/HrProfilesView.tsx` |
| 4 | Yêu cầu tuyển: nhập, dán từ Sheets, chi tiết | 4B | Chưa làm | `components/HiringRequestsView.tsx` |
| 5 | Chọn / thêm CTV | 4B | Chưa làm | `components/CtvPicker.tsx` |
| 6 | Chi tiết ứng viên | 5 | Chưa làm | `components/CandidateDetailModal.tsx` |
| 7 | Bình luận nội bộ | 5 | Xong, chờ nghiệm thu | `components/CandidateTableView.tsx` |
| 8 | Đơn ứng tuyển online | 5 | Xong, chờ nghiệm thu | `components/ApplicationsInbox.tsx` |
| 9 | Hồ sơ vừa được người khác sửa | 5 | Chưa làm | `components/ConflictResolutionModal.tsx` |
| 10 | Xác nhận chuyển vòng (Kanban) | 5 | Chưa làm | `components/KanbanBoardView.tsx` |
| 11 | Brief gửi Hiring Manager | 5 | Chưa làm | `components/CandidateBriefModal.tsx` |
| 12 | Soạn email | 5 | Chưa làm | `components/EmailComposerModal.tsx` |
| 13 | Tạo CV theo mẫu | 5 | Chưa làm | `components/CvBuilderModal.tsx` |
| 14 | Chọn cột hiển thị | 5 | Chưa làm | `components/ColumnCustomizer.tsx` |
| 15 | Đề xuất giá trị Drop-list | 5 | Chưa làm | `components/ProposeDropdownModal.tsx` |
| 16 | Đề xuất không tuyển lại | 5 | Chưa làm | `components/RehirePanel.tsx` |
| 17 | Follow WD: chi tiết, tin nhắc, checklist | 5 | Chưa làm | `components/FollowWdView.tsx` |
| 18 | Checklist WD | 5 | Chưa làm | `components/WdChecklistButton.tsx` |
| 19 | Hiring Operation: xem, sửa | 5 | Chưa làm | `components/HiringOperationView.tsx` |
| 20 | Interview Flow: sửa | 5 | Chưa làm | `components/InterviewFlowView.tsx` |
| 21 | Bonus Referral: chi tiết | 5 | Chưa làm | `components/BonusReferralPanel.tsx` |
| 22 | Bonus Sign-on: chi tiết | 5 | Chưa làm | `components/BonusSignonPanel.tsx` |
| 23 | Mã ghế: cây tổ chức | 5 | Chưa làm | `components/SeatOrgTreeAdmin.tsx` |
| 24 | Mã ghế: vị trí | 5 | Chưa làm | `components/SeatPositionAdmin.tsx` |
| 25 | Chia target tuần | 5 | Chưa làm | `components/TaSplitPanel.tsx` |
| 26 | Hoàn tác lô nhập | 5 | Chưa làm | `components/ImportBatchesPanel.tsx` |
| 27 | Hồ sơ theo lý do mất ứng viên | 5 | Chưa làm | `components/LossReasonsChart.tsx` |
| 28 | Ngăn kéo màn Điều hành: hồ sơ, FFM, công việc | 3 | Xong, chờ nghiệm thu | `components/ControlParts.tsx` |
| 29 | Góp ý: chi tiết | 5 | Chưa làm | `components/FeedbackView.tsx` |
| 30 | Việc cần xử lý khi đăng nhập | 5 | Chưa làm | `components/TodoLoginPopup.tsx` |
| 31 | Tìm nhanh | 2 | Chưa làm | `components/shell/CommandPalette.tsx` |
| 32 | Đổi mật khẩu | 2 | Chưa làm | `components/shell/PasswordDialog.tsx` |

## 5. Phase 3: đã làm đủ màn, còn giới hạn
Điều hành ở PR #233, tám màn còn lại ở nhánh `redesign/phase-3`. Những số sau cố ý không bấm được:
- **FFM Month, Attrition:** số dán từ Sheets, không có hồ sơ phía sau. Cột "Hiện tại" của FFM Month lấy từ tuần hiện tại của FFM Week.
- **FFM Week:** theo Dashboard Apps Script; một bảng mở dần Dept > Region > DC, bấm tên mở ngăn chi tiết (FFM Month cũng vậy); toàn màn hình thì ẩn khung nhận xét. Kho chỉ có số tổng thì popup báo chưa có số theo vị trí.
- **Tổng quan WD:** "Cần chú ý" gộp hai trạng thái; "Đang pending ở ai" khi cùng một tên được gõ nhiều kiểu; "Bước đang chờ" khi đang lọc theo bước.
- **Bảng FFM (Tổng quan):** giữ nguyên cấu trúc sửa trực tiếp, làm lại ở Phase 4A.

## 6. Phase 4A: những chỗ cố ý khác bảng dùng chung
- **Hiring Operation, Tổng quát và Chi tiết:** là thẻ và danh sách kèm chi tiết, không phải bảng; chỉ đổi thông báo trống.
- **Theo dõi WD, Danh sách:** dùng bảng chung ở chế độ `sheet`, dòng thấp (`dense`) kiểu Google Sheet, sửa trực tiếp trong ô, lọc và sắp xếp mọi cột trên tiêu đề (`WdGrid.tsx`). Dòng chỉ xếp lại khi đổi lọc, đổi sắp xếp hoặc tải lại, để không nhảy chỗ khi đang nhập.
- **Mã ghế:** lưới nhập liệu (`SeatSheetGrid`) giữ nguyên để nhập và dán; bảng Tổng hợp dùng bảng chung.
- **Yêu cầu tuyển, cửa sổ chi tiết:** hai danh sách nhỏ (hồ sơ đã gắn, tìm để gắn) giữ nguyên, làm cùng form ở Phase 4B.
- **Bonus Onsite:** lưới chấm ngày giữ nguyên, chỉ thêm cột ngày đứng yên.
- **Bonus Cấu hình:** các bảng ô nhập (credit theo rank, mốc theo cấp độ, hồ sơ TA) là form nên giữ nguyên; danh sách scheme Sign-on dùng bảng chung.
- **Bonus Referral, Sign-on:** hàng nhóm cột trên tiêu đề chuyển thành nhãn nhỏ ở từng cột (UVDGT, NVGT, Mốc 1–4), để vẫn đúng khi ẩn cột.
