# Chỉ số trên dashboard: nguồn, công thức, chỗ lệch

Cập nhật 25/12/2026, cùng lúc làm màn **Tổng quan → Điều hành**. Màn mới dùng lại công thức có sẵn, không đổi công thức nào.

## 1. Chỉ số và công thức

"Trong kỳ" là ngày nằm giữa Từ và Đến, tính cả hai đầu. Hồ sơ đã lưu trữ không được tính. Mỗi người chỉ thấy hồ sơ theo quyền (RLS).

### Báo cáo
Nguồn: `recruitment_records` qua các hàm `report_*` (migration 0011), bản TypeScript ở `shared/dashboardCalc.ts`.

| Chỉ số | Công thức | Ngưỡng |
|---|---|---|
| Leads | Ngày lead trong kỳ. Ngày lead = ngày R1, chưa có thì lấy ngày tạo | |
| R1 đạt | Ngày R1 trong kỳ và R1 = Passed | R1/Leads 68% |
| LU (hẹn R2) | Có ngày R2 trong kỳ | LU/R1 68% |
| SU (có đến R2) | Ngày R2 trong kỳ và R2 = Passed hoặc Failed | SU/LU 59% |
| R2 đạt | Ngày R2 trong kỳ và R2 = Passed | R2/SU 68% |
| OB | Ngày OB trong kỳ và OB = Joined | OB/R2 79% |
| CR | OB / Leads | 10% |
| ER | Người OB trong kỳ, hiện còn Active | |
| ATT (số người) | Người OB trong kỳ, hiện đã Resigned | |
| ER30, ER60 | Trong số người đã nhận việc từ 30 (60) ngày trở lên: tỷ lệ còn làm hoặc đã làm đủ 30 (60) ngày | ER30 50% |
| Tỷ lệ nghỉ việc tháng | Số nghỉ trong tháng / (số đang làm đầu tháng + OB trong tháng) | |
| Kỳ trước | Tròn tháng thì so với tháng liền trước, còn lại so với cùng số ngày liền trước | |
| Lý do mất ứng viên | `report_loss_reasons` (0063) | |

### FFM
Nguồn: bảng FFM theo tuần, `shared/ffm.ts`. Tuần mặc định là tuần gần nhất đã có số thực tế.

| Chỉ số | Công thức |
|---|---|
| FFM/RQ | Tổng thực tế cuối tuần / tổng yêu cầu |
| FFM/AP | Tổng thực tế cuối tuần / tổng định biên |
| Thiếu | Yêu cầu − thực tế |
| Nghỉ việc (tab Attrition) | Số nghỉ / trung bình của đầu kỳ và cuối kỳ, từ sheet Rpv2(1), `shared/ffmChurn.ts` |

### Tổng quan (nay là Việc hôm nay)

| Chỉ số | Nguồn và công thức |
|---|---|
| %FFM, Còn thiếu | Vị trí ở tab FFM, đã tính thuyên chuyển |
| Nhận việc tuần, Leads tuần | `ta_split_actuals`; target từ bảng chia việc tuần, `shared/taSplit.ts` |
| Việc quá hạn | Công việc chưa xong có hạn trước hôm nay |
| Hồ sơ kẹt | Hồ sơ ở một bước lâu hơn giới hạn của bước đó, chưa tới mức "treo" (0065, 0103) |
| Sắp nhận việc | Lịch nhận việc trong 7 ngày tới |
| Workday đang xử lý | Joined và WD Status = In-Progress, theo kỳ lương của ngày OB (26 → 25). Hạn = Deadline WD (`components/dueAlertsCalc.ts`) |
| Hồ sơ nhân sự chưa hoàn thành | Joined, OB từ 01/12/2026, chưa nghỉ, còn thiếu trường bắt buộc. Hạn = ngày OB + 7 |
| Ứng viên thiếu kết quả hoặc thông tin | Vòng gần nhất (R1, R2, OB) đã qua ngày trong 90 ngày mà kết quả trống hoặc Pending; hoặc hồ sơ tạo trong 30 ngày thiếu CV hoặc nguồn. Mỗi người tính một lần |
| Sắp đến hạn (ba khối trên) | Hạn từ hôm nay đến 3 ngày tới |

### Nơi khác

| Chỉ số | Nguồn và công thức |
|---|---|
| Chỉ tiêu | OB Joined / số đã nhập ở tab Chỉ tiêu |
| Yêu cầu tuyển | Đếm hồ sơ gắn với yêu cầu, không giới hạn kỳ (`hiring_request_stats`) |

## 2. Cùng một chỉ số nhưng tính khác nhau (chưa sửa, chờ quyết định)

| # | Chỉ số | Khác nhau thế nào | Ví dụ trên dữ liệu thử |
|---|---|---|---|
| 1 | Leads tuần | Báo cáo dùng ngày R1, thiếu thì lấy ngày tạo. Việc hôm nay chỉ dùng ngày tạo | TA4, tuần 09–15/11: 19 và 25 |
| 2 | OB tuần | Báo cáo đếm mọi vị trí. Việc hôm nay chỉ đếm vị trí có trong bảng chia việc | Cùng tuần: 11 và 9 |
| 3 | %FFM | Tổng quan và tab FFM chỉ dùng vị trí ở tab FFM. FFM Week thay Cool Chain và Head Office bằng số từ FFM_summary | |
| 4 | Tỷ lệ nghỉ việc | Báo cáo chia cho đầu tháng + OB. FFM Attrition chia cho trung bình đầu và cuối, từ sheet khác | |
| 5 | Số người nghỉ | ATT ở Báo cáo đếm theo ngày nhận việc. Tỷ lệ nghỉ việc đếm theo ngày nghỉ | |
| 6 | FFM/RQ theo tháng | Dòng tháng của Rpv2 ưu tiên tỷ lệ gõ tay. Dòng tổng thì tính ra | |
| 7 | Target OB | Ba nơi riêng: bảng chia việc tuần, tab Chỉ tiêu, `app_settings.ob_target` ở biểu đồ TA | |
| 8 | Trạng thái so với kế hoạch | `taSplit.ts` không làm tròn kế hoạch, `taTargetReport.ts` có làm tròn | |
| 9 | Lý do mất ứng viên | Biểu đồ lý do tính cả "Không liên lạc được" và R2 Canceled. Các biểu đồ tròn dùng quy tắc khác | |
| 10 | Màu % đạt target | Chỉ tiêu 100/70, báo cáo TA 80/50 | |

Màu FFM trước đây cũng lệch: Tổng quan 80/95, tab FFM 90/95. Theo yêu cầu Phase 3, cả hai nay dùng 90/95. Chỉ đổi màu, không đổi số.

Về quyền: `ta_split_actuals` và `hiring_request_stats` trả số đếm của mọi TA cho bất kỳ ai đã đăng nhập. Giao diện chỉ hiện phần của người dùng, nhưng dữ liệu gửi về máy thì đủ.

## 3. Màn Điều hành lấy số nào

| Khối | Dùng cách tính của |
|---|---|
| Nhận việc, Leads, OB/Leads, ER30, nghỉ việc, phễu, bảng TA, bảng kho | Báo cáo |
| FFM, kho và vị trí thiếu người | Tổng quan / tab FFM |
| Target tuần | Bảng chia việc tuần |
| Target tháng | Tab Chỉ tiêu |
| Lý do nghỉ việc | Mới: người nghỉ trong kỳ, đếm theo lý do nghỉ. Không có số cũ để so |

Bộ lọc nằm trên địa chỉ: `ky`, `from`, `to`, `kho`, `phong`, `ta`. Ví dụ `#/overview?ky=lmonth&kho=DC%20Hải%20Phòng`.

## 4. So sánh cũ và mới

Chạy 25/12/2026 trên 9.829 hồ sơ đã ẩn danh, ngày giả định 13/11/2026. Mỗi ô là **cũ / mới**.

| Quyền | Bộ lọc | Leads | R1 | LU | SU | R2 | OB | CR | ER30 | Nghỉ việc |
|---|---|---|---|---|---|---|---|---|---|---|
| Admin | Tuần này | 215 / 215 | 106 / 106 | 80 / 80 | 40 / 40 | 17 / 17 | 11 / 11 | 5,1% / 5,1% | – / – | 2,3% / 2,3% |
| Admin | Tháng trước | 1.143 / 1.143 | 541 / 541 | 492 / 492 | 297 / 297 | 135 / 135 | 90 / 90 | 7,9% / 7,9% | 78,4% / 78,4% | 7,4% / 7,4% |
| Admin | Tháng trước, DC Hải Phòng | 163 / 163 | 107 / 107 | 98 / 98 | 60 / 60 | 25 / 25 | 9 / 9 | 5,5% / 5,5% | 50,0% / 50,0% | 16,7% / 16,7% |
| Admin | Tháng trước, Ambient Retail | 550 / 550 | 348 / 348 | 315 / 315 | 195 / 195 | 98 / 98 | 61 / 61 | 11,1% / 11,1% | 71,0% / 71,0% | 8,6% / 8,6% |
| Admin | Tháng trước, TA5-M.Khanh | 166 / 166 | 97 / 97 | 101 / 101 | 54 / 54 | 24 / 24 | 14 / 14 | 8,4% / 8,4% | 83,3% / 83,3% | 5,4% / 5,4% |
| Admin | Quý này, DC Hải Phòng, Ambient Retail | 194 / 194 | 126 / 126 | 114 / 114 | 63 / 63 | 27 / 27 | 12 / 12 | 6,2% / 6,2% | 50,0% / 50,0% | 16,7% / 16,7% |
| Admin | Từ đầu năm | 9.723 / 9.723 | 5.024 / 5.024 | 4.367 / 4.367 | 2.781 / 2.781 | 1.621 / 1.621 | 1.040 / 1.040 | 10,7% / 10,7% | 62,6% / 62,6% | 7,4% / 7,4% |
| TA4 | Tuần này | 19 / 19 | 15 / 15 | 9 / 9 | 5 / 5 | 3 / 3 | 2 / 2 | 10,5% / 10,5% | – / – | 3,4% / 3,4% |
| TA4 | Tháng trước | 119 / 119 | 67 / 67 | 62 / 62 | 43 / 43 | 19 / 19 | 16 / 16 | 13,4% / 13,4% | 75,0% / 75,0% | 8,5% / 8,5% |
| TA4 | Tháng trước, DC Hải Phòng | 0 / 0 | 0 / trống | 0 / trống | 0 / trống | 0 / trống | 0 / 0 | – / – | – / – | – / – |
| TA4 | Tháng trước, Ambient Retail | 76 / 76 | 39 / 39 | 35 / 35 | 26 / 26 | 15 / 15 | 14 / 14 | 18,4% / 18,4% | 81,8% / 81,8% | 7,8% / 7,8% |
| TA4 | Quý này, DC Hải Phòng, Ambient Retail | 0 / 0 | 0 / trống | 0 / trống | 0 / trống | 0 / trống | 0 / 0 | – / – | – / – | – / – |
| TA4 | Từ đầu năm | 1.557 / 1.557 | 890 / 890 | 886 / 886 | 592 / 592 | 346 / 346 | 214 / 214 | 13,7% / 13,7% | 65,7% / 65,7% | 8,5% / 8,5% |

"trống": bộ lọc không có hồ sơ nào, phễu mới hiện dòng báo trống thay cho số 0.

Ngoài bảng trên còn so tự động từng dòng TA, từng dòng kho, FFM từng kho và số hồ sơ mở ra khi bấm vào mỗi bước phễu. Không có số nào lệch so với Báo cáo (và FFM so với Tổng quan cũ). So với Tổng quan cũ thì OB tuần và Leads tuần khác, vì hai màn cũ vốn đã khác nhau: xem mục 2, dòng 1 và 2.

Giới hạn: hồ sơ là dữ liệu thật đã ẩn danh, nhưng FFM, công việc và chỉ tiêu trong bản thử là số giả. Chưa so trên production.
