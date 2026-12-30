# Hướng dẫn sử dụng TA Tracker (bản mới)

Dành cho TA và Admin. Cách làm việc giữ như hệ cũ; mục "Khác hệ cũ" ở cuối liệt kê những điểm thay đổi.

## 1. Đăng nhập

- Mở link app do Admin gửi, đăng nhập bằng tài khoản được cấp. Lần đầu nên đổi mật khẩu.
- Nhập sai nhiều lần liên tiếp sẽ bị chặn tạm vài phút. Quên mật khẩu: nhờ Admin đặt lại.
- Đổi ngôn ngữ Việt/Anh ở thanh trên cùng.
- **TA chỉ thấy hồ sơ có PIC là mình**; Admin thấy tất cả.

## 2. Ứng viên

**Xem dạng Bảng hoặc Kanban** (nút chuyển ở đầu trang; app nhớ lựa chọn trên máy bạn).

Dạng Bảng:
- Tìm theo mã, tên hoặc số điện thoại; lọc theo PIC, vị trí, khu vực, trạng thái…; lưu bộ lọc thành **View** để mở lại.
- **Tùy chỉnh cột**: chọn và sắp xếp cột hiển thị (lưu theo tài khoản).
- 6 **thẻ KPI** phía trên: bấm vào thẻ để lọc đúng nhóm đó; kéo một dòng thả vào thẻ để chuyển bước.
- Nhãn **trùng SĐT/CCCD**: hồ sơ của PIC khác chỉ hiện "Ứng viên của PIC khác" (không hiện tên/mã).
- **Xuất Excel** theo bộ lọc đang chọn.

Dạng Kanban:
- 4 cột theo vòng: Lead / R1 / R2 / OB, mỗi cột 30 thẻ, bấm "Tải thêm" để xem tiếp. Đạt R1 mà chưa có lịch R2 vẫn ở cột R1 ("Chưa lên lịch"); đạt R2 thì sang cột OB ("Đang offer", đủ Accept và ngày OB thì "Đang chờ NV").
- Đánh dấu đạt R1 mà chưa hẹn R2: chọn "Đạt R1 (chưa hẹn R2)" trong menu "Chuyển sang..." của thẻ.
- **Chỉ kéo tiến** (không kéo lùi); có hộp xác nhận trước khi chuyển; mỗi lần chuyển được ghi nhật ký.

## 3. Tạo và sửa hồ sơ

- **Thêm ứng viên**: phần nhập nhanh gồm 3 mục đầu; mã ứng viên tự sinh theo PIC. Khi gõ SĐT đã có, app báo trùng.
- Hồ sơ có 11 mục. Source, tháng OB, Tenor **tự tính**, không cần nhập.
- Thiếu lý do khi chọn trạng thái cần lý do: app **chỉ cảnh báo**, vẫn cho lưu.
- **Khóa theo vòng rớt**: R1 Failed ⇒ khóa phần R2/OB; R2 Failed/Canceled ⇒ khóa OB; OB Canceled/Noshow ⇒ khóa phần sau.
- **Hai người cùng sửa một hồ sơ**: người lưu sau sẽ thấy hộp "xung đột" để chọn giữ bản nào – không ai bị ghi đè âm thầm.
- **Lưu trữ / Khôi phục** thay cho xóa: hồ sơ lưu trữ không mất, Admin/TA phụ trách khôi phục được.
- Bình luận theo hồ sơ: thêm, sửa, xóa bình luận của mình.

## 4. CV, giấy tờ, bản dịch

- Tải trong app: CV, 5 loại giấy tờ, Salary Proposal (chỉ Rank 5 trở lên), Payslips (tối đa 20 file mỗi loại) – định dạng PDF, DOC, DOCX, XLSX, PNG, JPG; mỗi file tối đa 10 MB. CV ứng viên gửi qua form ứng tuyển online: tối đa 5 MB.
- File lưu trên Google Drive của công ty, tên file đặt tự động theo quy tắc cũ; đổi mã/tên ứng viên thì tên file đổi theo.
- File phải đúng loại theo đuôi (đổi đuôi .exe thành .pdf sẽ bị từ chối).
- **Bản dịch tiếng Anh** phần kinh nghiệm: sửa bản gốc thì bản dịch được đánh dấu cần dịch lại. **Tạo CV mẫu** (CV-EN-1) rồi in ra PDF.

## 5. Thông tin nhân sự (HR Info) và xác nhận tuyển

- Mở được khi ứng viên **R2 Passed** trở đi. Quy trình: nháp → gửi → xác minh. Trùng CCCD được cảnh báo (che hồ sơ của PIC khác).
- Gửi link Google Form nhân sự của công ty cho ứng viên và tra cứu phản hồi ngay trong hồ sơ.
- **Hiring checklist** 6 mục (3 mục tích tay, 3 mục tự tính). "Xác nhận tuyển" ⇒ OB Status = Accepted và khóa; chỉ Admin mở lại.

## 6. Công việc, Lịch, Chuông nhắc, Target

- **Công việc**: tạo việc theo loại, ưu tiên, hạn, người phụ trách; Admin giao việc cho TA.
- **Lịch**: lịch phỏng vấn theo hồ sơ + sự kiện tự tạo; xem ngày / tuần / tháng / danh sách.
- **Chuông**: việc quá hạn, sắp đến hạn, R2 passed chưa có HR Info, offer thiếu giấy tờ.
- **Target**: theo ngày/tuần/tháng/năm × PIC/vị trí/phòng ban; "Thực tế" = số OB Joined theo ngày OB. TA chỉ xem target của mình, trừ khi Admin bật "Xem mọi target".

## 7. Báo cáo và Follow WD

- Báo cáo: các chỉ số Leads, R1, LU, SU, R2, OB, NS, CC, ER, ATT, ER30/60 – cách tính **giữ nguyên hệ cũ**; lọc theo thời gian, PIC, nguồn, khu vực…; biểu đồ; xuất file.
- Follow WD: theo dõi nghỉ việc như hệ cũ.

## 8. Ứng tuyển online

- Trên trang Ứng viên, nút **"Ứng tuyển online"**: lấy link ứng tuyển riêng của bạn để gửi ứng viên (ứng viên không cần đăng nhập).
- Hồ sơ gửi qua link vào hộp thư; bạn chọn **Tạo hồ sơ** (CV được gắn sẵn) hoặc **Bỏ qua**.
- Cùng một SĐT gửi lại trong 10 phút chỉ được tính một lần.

## 9. Dành cho Admin

- **Tài khoản**: tạo TA (bắt buộc mã PIC), khóa (không xóa) khi nghỉ việc, đổi quyền, đặt lại mật khẩu. Không tự khóa / tự hạ quyền chính mình được.
- **Drop-list**: thêm, đổi tên (tự đổi theo trên hồ sơ), bật/tắt giá trị; duyệt đề xuất giá trị của TA; phân cấp Region → Location → Site và Sub Source → Source; cấu hình link Google Form HR.
- **Nhập Excel**: tải file mẫu 76 cột; nhập nhiều sheet; dòng lỗi được liệt kê và tải về file lỗi; hồ sơ trùng mã **không bị ghi đè**. Nhập nhầm cả lô ⇒ "Lịch sử nhập và hoàn tác theo lô" > Hoàn tác… (chạy thử trước; hồ sơ đã được sửa hoặc đã có dữ liệu kèm theo sẽ được giữ lại).
- **Nhật ký**: lọc theo mã, người làm, hành động. Nhật ký cũ hơn 12 tháng: xuất ra Drive rồi mới xóa (thẻ dọn nhật ký).

## 10. Khác hệ cũ

| Hệ cũ (Google Sheets) | Hệ mới |
|---|---|
| Workspace riêng mỗi TA, nút Sync, nhật ký Sync | Không còn – mọi người làm trên cùng một cơ sở dữ liệu, lưu là có ngay |
| Form nhập riêng mỗi TA (`?form=…`) | Bỏ – nhập trong app |
| Chậm khi dữ liệu lớn | Danh sách phân trang; báo cáo tính trên máy chủ |
| Lỗi ghi đè khi 2 người sửa cùng lúc | Hộp xung đột (không ghi đè âm thầm) |

Gặp lỗi: chụp màn hình (che thông tin cá nhân của ứng viên), ghi mã hồ sơ và thời điểm, gửi Admin.
