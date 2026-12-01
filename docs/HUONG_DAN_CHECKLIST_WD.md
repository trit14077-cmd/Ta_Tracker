# Hướng dẫn Checklist WD (Workday)

Dành cho TA và quản lý. Trang này nói cách theo dõi từng ứng viên Joined đang ở bước nào của quy trình Workday (WD).

> Cần áp migration `0051_wd_steps.sql` thì checklist mới dùng được. Chưa áp thì các ô WD gõ tay cũ vẫn chạy như trước.

## 1. Checklist WD là gì

Mỗi ứng viên Joined có một checklist 37 bước Workday, chia 4 giai đoạn:

| Giai đoạn | Nội dung chính |
|---|---|
| 1. Khởi tạo Hire | Tạo sự kiện Thuê mới, thông tin cá nhân, giấy tờ, phân công tổ chức, nhóm lương, hợp đồng, thử việc |
| 2. Duyệt đãi ngộ | Đề xuất lương, rồi các cấp phê duyệt |
| 3. Việc cần làm của nhân viên và Manager | Lịch làm việc, thiết lập hội nhập, cập nhật thông tin trong Workday |
| 4. Hoàn tất hội nhập | Duy trì hợp đồng, phúc lợi, việc của các phòng ban (an ninh, hành chính, đào tạo) |

Tên quy trình và tên bước giống hệt các ô "Quy trình WD" và "Bước WD" cũ. Các bước có thể chạy song song, nên một người có thể có nhiều bước đang mở cùng lúc.

## 2. Ba trạng thái của một bước

| Trạng thái | Ý nghĩa |
|---|---|
| In-Progress | Đang làm, đang chờ ai đó xử lý |
| Done | Đã xong |
| Cut-off | Không còn áp dụng, bỏ qua bước này |

Bước chưa có trạng thái nào là "Chưa bắt đầu".

## 3. Cách dùng

**Khung tóm tắt Workday (WD).** Ở trang ứng viên Joined có một khung tóm tắt, nằm ở đầu cửa sổ chi tiết và đầu form sửa. Với hồ sơ chưa Joined, khung này nằm ở mục 11 của form. Khung cho biết ngay:
- Trạng thái chung (In-Progress, Done hoặc Cut-off) và số bước đã xong, dạng "N/37 bước" (Done và Cut-off đều tính là xong).
- Mục **"Đang vướng ở:"**: từng bước đang In-Progress, kèm tên người đang chờ xử lý và số ngày đã chờ. Nếu chưa ghi tên thì hiện "chưa ghi tên người xử lý".
- Nút **"Mở checklist"** để mở cửa sổ đầy đủ 37 bước.

**Mở checklist.** Bấm "Mở checklist" ở khung tóm tắt, hoặc ở Follow WD, tab Danh sách, cột "Checklist WD".

**Đánh dấu một bước.** Bấm In-Progress, Done hoặc Cut-off. Bấm lại đúng trạng thái đang chọn thì bước quay về "Chưa bắt đầu".

**Tự Done các bước trước.** Khi bạn đặt một bước sang In-Progress, nếu trong **cùng giai đoạn** còn bước đứng trước chưa đánh dấu, hệ thống hỏi: "Có N bước đứng trước chưa đánh dấu. Đặt các bước đó là Done luôn?". Chọn đồng ý thì các bước đó thành Done. Quy tắc:
- Chỉ xét các bước cùng giai đoạn, không đụng sang giai đoạn khác.
- Bước đã có trạng thái (In-Progress, Done, Cut-off) không bao giờ bị ghi đè.
- Chọn huỷ thì chỉ bước bạn bấm được đổi.

**Ghi "Chờ ai?" và ghi chú.** Khi bước ở In-Progress, ô "Chờ ai?" xuất hiện. Điền **tên người** đang giữ việc đó, không điền tên phòng ban, vì tab Nhắc việc gom việc theo từng tên người. Ô này có gợi ý tên: gõ vài chữ đầu thì danh sách tên đã dùng hiện ra để chọn. Tên mới vẫn gõ tay được.

**Done cả giai đoạn.** Mỗi giai đoạn có nút "Done cả giai đoạn" để đánh dấu Done mọi bước còn lại một lần. Bước đã Done hoặc Cut-off được giữ nguyên. Hệ thống hỏi xác nhận trước khi ghi.

**Đặt Done hàng loạt nhiều ứng viên.** Ở Follow WD, tab Danh sách, tick ô đầu dòng của các hồ sơ do bạn phụ trách (ô tick ở đầu bảng chọn tất cả hồ sơ đang hiện sau khi lọc). Thanh thao tác hiện ra: chọn giai đoạn, bấm "Đặt Done", rồi xác nhận. Bước đã Done hoặc Cut-off được giữ nguyên, hệ thống báo số bước đã ghi. Có thể lọc trước (theo site, tháng OBD, bước đang chờ...) để chọn đúng nhóm cần đặt.

## 4. Ai sửa được

- Chỉ TA phụ trách hồ sơ mới sửa được checklist.
- Admin và người khác chỉ xem.
- Mọi người xem được hồ sơ thì xem được checklist.

## 5. Các ô WD cũ tự tính từ checklist

Khi hồ sơ đã có ít nhất một bước, bốn ô WD cũ (Trạng thái WD, Quy trình WD, Bước WD, Chờ ai) bị khoá và hệ thống tự tính:

- Có bước In-Progress: hồ sơ là **In-Progress**. Bước hiện tại là bước mở có thứ tự nhỏ nhất.
- Không còn bước mở nhưng còn bước chính chưa xong: vẫn **In-Progress**, bước hiện tại là bước chính kế tiếp.
- Cả 5 bước chính đều Done hoặc Cut-off: hồ sơ **Done**. Chỉ là **Cut-off** khi mọi dòng đều Cut-off.

5 bước chính là: Thuê tuyển, Thay đổi chỉ định tổ chức, Chỉ định nhóm lương, Duy trì hợp đồng của nhân viên, Thêm khoảng thời gian thử việc. Trong checklist chúng có nhãn "Bước chính".

Hồ sơ chưa có bước nào thì giữ nguyên giá trị đã gõ tay.

## 6. Theo dõi ở Follow WD

- **Tổng quan**: chia 3 phần.
  1. **Tình trạng hồ sơ**: 5 thẻ (Tổng nhân sự Joined, In-Progress, Done, Cut-off, Chưa cập nhật) và một thanh tỉ lệ. Mỗi người chỉ tính một lần, theo trạng thái WD chung của hồ sơ.
  2. **Tiến độ theo giai đoạn Workday**: bảng mỗi giai đoạn một dòng, ba cột In-Progress, Done, Cut-off. Mỗi người được tính riêng ở từng giai đoạn nên có thể xuất hiện ở nhiều dòng. Cách tính:
     - In-Progress: giai đoạn có ít nhất một bước In-Progress.
     - Done: mọi bước của giai đoạn đều Done hoặc Cut-off, và có ít nhất một bước Done.
     - Cut-off: mọi bước của giai đoạn đều Cut-off.
     - Giai đoạn mới đánh dấu một phần (chưa có In-Progress, chưa đủ bước) thì không nằm ở cột nào.
  3. **Bước WD đang chờ**: số người, thời gian chờ trung bình và lâu nhất (ngày) theo từng bước.
- **Nhắc việc**: gom mọi bước In-Progress theo tên trong "Chờ ai?" của từng bước, kèm số ngày chờ. Bấm sao chép tin nhắc thì hiện cửa sổ có sẵn nội dung tin, sửa được trước khi copy. Hồ sơ chưa có bước nào vẫn được gom theo ô "Chờ ai" cũ.
- **Danh sách**: lọc theo Site, TA, tháng OBD, trạng thái nhân sự, người chờ xử lý, và ô **"Tất cả bước WD"**. Ô này lọc theo cả giai đoạn ("Cả giai đoạn") hoặc theo một bước cụ thể, để trả lời câu như "ai đang chờ Duyệt đãi ngộ".

Bộ lọc bước áp cho cả ba tab. Khi đang lọc bước, người chưa có bước In-Progress nào sẽ ẩn.

## 7. Câu hỏi thường gặp

**Bước không áp dụng cho người này thì sao?** Đặt Cut-off.

**Lỡ bấm nhầm Done?** Bấm lại Done để về "Chưa bắt đầu", rồi chọn trạng thái đúng.

**Không thấy nút đổi trạng thái?** Bạn không phải TA phụ trách hồ sơ, hoặc đang xem bằng tài khoản admin.

**Cột Checklist WD hiện "Chưa có bước"?** Hồ sơ chưa được đánh dấu bước nào. Dữ liệu Joined cũ bắt đầu ở trạng thái này.

**Có phải nhập tay lại từ báo cáo Workday không?** Có. Báo cáo Workday chỉ để đối chiếu, TA tự bấm từng bước.
