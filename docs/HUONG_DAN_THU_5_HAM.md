# Hướng dẫn thử 5 hàm Google/Gemini trên bản gcp-test

**Mục đích:** kiểm tra 5 chức năng cần khóa Google/Gemini chạy được trên VM: kiểm tra kết nối Drive (`drive-check`), file đính kèm (`files`), sao lưu ra Google Sheet (`sheet-backup`), AI viết brief (`brief-ai`), form thông tin nhân viên (`hr-form`).
**Thời gian:** khoảng 20–30 phút. **Ai làm:** người giữ khóa Google/Gemini (cần có khóa trong tay).
**Nguyên tắc:** không dán khóa, mật khẩu vào chat. Cần gửi cho Claude thì chỉ chụp ảnh các dòng ĐẠT / LỖI.

---

## Phần A. Điền khóa trên VM (làm 1 lần)

1. Vào Google Cloud → Compute Engine → VM `ta-tracker` → bấm **SSH** (mở cửa sổ đen).
2. Gõ lần lượt từng lệnh, mỗi lệnh Enter:
   ```
   cd ~/Ta_Tracker/NEW/gcp
   git pull
   bash scripts/add-db-urls.sh
   bash scripts/set-google-keys.sh
   ```
   *(Nếu thư mục khác `~/Ta_Tracker`, chạy `ls` để tìm rồi đổi lại.)*
3. Script hỏi lần lượt 7 khóa. Với mỗi khóa: **dán giá trị rồi Enter** (chữ không hiện ra là bình thường). Muốn bỏ qua khóa nào thì chỉ bấm Enter.

   | Tên khóa | Cần cho hàm nào |
   |---|---|
   | `GEMINI_API_KEY` | AI viết brief |
   | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN` | Drive, Sheet sao lưu, Form nhân viên |
   | `GOOGLE_DRIVE_ROOT_FOLDER_ID` | File đính kèm (thư mục gốc trên Drive) |
   | `GOOGLE_BACKUP_SHEET_ID` | Sao lưu ra Google Sheet |
   | `BACKUP_SYNC_TOKEN` | Sao lưu tự động hằng đêm |

   Giá trị lấy từ nơi bạn đang lưu secret của Supabase (Supabase không cho xem lại). Nếu script báo **BỎ QUA** vì ký tự lạ thì kiểm tra có dán thừa dấu cách hoặc dấu nháy không.
4. Cuối script có bảng "có / CHƯA" cho từng khóa (không in giá trị). **Chụp ảnh bảng này** nếu muốn nhờ Claude xem.
5. Nạp lại cho hàm nhận khóa mới:
   ```
   docker compose up -d functions
   docker compose ps
   ```
   `docker compose ps` phải thấy 5 dịch vụ **Up**.

## Phần B. Chạy bài thử từ máy của bạn (chỉ đọc, an toàn)

Mở **PowerShell** trên máy bạn, rồi:

1. Vào thư mục dự án:
   ```
   cd D:\Ta_Tracker-main\NEW
   ```
2. Lấy khóa anon (khóa công khai, không phải bí mật) từ VM: ở cửa sổ SSH gõ
   `grep '^ANON_KEY=' ~/Ta_Tracker/NEW/gcp/.env | cut -d= -f2`
   rồi copy chuỗi dài in ra. **Đừng lấy nhầm dòng `SERVICE_ROLE_KEY`.**
3. Quay lại PowerShell, đặt các biến (dán chuỗi anon vào chỗ `<ANON>`):
   ```
   $env:API_BASE = "https://gcp-test.ta-tracker.pages.dev"
   $env:ANON_KEY = "<ANON>"
   $env:TEST_USER = "Admin"
   $p = Read-Host "Mật khẩu Admin" -AsSecureString
   $env:TEST_PASS = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($p))
   ```
   Lệnh thứ 4 hiện ô nhập mật khẩu ẩn; gõ mật khẩu Admin rồi Enter.
4. Chạy bài thử:
   ```
   node gcp\scripts\check-google-fns.mjs
   ```
5. **Chụp ảnh toàn bộ kết quả** gửi Claude.

### Đọc kết quả
- **ĐẠT** = chạy tốt. **LỖI** = có vấn đề. **BỎ QUA** = bước có ghi dữ liệu, chưa bật (bình thường).
- Mong đợi ở lần chạy đầu: `health`, `đăng nhập`, `tài khoản là Admin`, `brief-ai status – đã có khóa`, mọi bước `drive-check` đều ĐẠT.
- Dòng `đăng nhập` ĐẠT cũng chính là bằng chứng đăng nhập `Admin` trên gcp-test hoạt động.

### Gặp lỗi thì làm gì
| Thấy dòng | Nghĩa là | Cách xử lý |
|---|---|---|
| `đăng nhập – HTTP 400/401` | Sai tên/mật khẩu, hoặc VM chưa có tài khoản Admin | Kiểm tra lại mật khẩu; báo Claude |
| `brief-ai – chưa có GEMINI_API_KEY` | Chưa điền khóa Gemini, hoặc quên `docker compose up -d functions` | Làm lại Phần A bước 3 và 5 |
| `drive-check bước "secrets"` LỖI | Thiếu một trong 4 khóa Google | Xem bảng "có/CHƯA", điền khóa còn thiếu |
| `drive-check bước "token"` LỖI | Google từ chối refresh token (hết hạn hoặc sai) | Cấp lại refresh token rồi nhập lại |
| `health` LỖI hoặc HTTP 404/5xx | Proxy hoặc VM có vấn đề | Chụp ảnh gửi Claude |

## Phần C. Các bước có ghi dữ liệu (chỉ làm khi đã hiểu, làm từng cái một)

Chạy lại lệnh ở Phần B bước 4, thêm **một** cờ ở cuối. Với cờ cần mã hồ sơ, dùng hồ sơ DEMO/DEV, không dùng hồ sơ thật. Xem vài mã hồ sơ trên VM (SSH):
`docker compose exec -T db psql -U postgres -d postgres -tAc "select id, candidate_code from recruitment_records order by id limit 5"` — số đầu mỗi dòng là `id`.

| Cờ | Việc nó làm | Rủi ro |
|---|---|---|
| `--ai-record=<id>` | Gọi Gemini thật 1 lần với nội dung CV giả | Tốn 1 lượt AI trong ngày của tài khoản Admin |
| `--drive-folders` | Tạo sẵn thư mục cho từng PIC trên Drive | Chỉ **tạo** thư mục, không xóa gì; nên kiểm tra thư mục gốc đúng chưa |
| `--hr-record=<id>` | Đọc sheet trả lời của Google Form cho hồ sơ đó | Chỉ đọc sheet. Hồ sơ chưa có dữ liệu trả lời thì kết quả có thể trống hoặc báo lỗi dữ liệu; chụp ảnh gửi Claude xem |
| `--backup-write` | **GHI ĐÈ** hai tab "Hồ sơ" và "HR Info" trong sheet sao lưu | **Nguy hiểm nếu sheet chứa dữ liệu thật.** Chỉ chạy khi `GOOGLE_BACKUP_SHEET_ID` là sheet thử, hoặc bạn chắc đó đúng sheet sao lưu |

Ví dụ: `node gcp\scripts\check-google-fns.mjs --ai-record=12`

Lỗi thường gặp ở Phần C:
- `sheet-backup … HTTP 409` hoặc `BACKUP_SHEET_NO_ACCESS`: chưa chia sẻ sheet (quyền **Chỉnh sửa**) cho tài khoản Google đã cấp refresh token.
- `hr-form … HTTP 409` hoặc `HR_SHEET_NO_ACCESS`: chưa chia sẻ sheet trả lời (quyền **Xem**) cho tài khoản đó.
- `hr-form … HTTP 503` hoặc `HR_SHEET_NOT_CONFIGURED`: thiếu khóa Google (quay lại Phần A).
- `brief-ai … AI_DAILY_LIMIT`: hết lượt AI hôm nay, mai chạy lại.

## Phần D. Thử bằng giao diện (5 phút, nên làm sau khi Phần B đạt)

Mở https://gcp-test.ta-tracker.pages.dev, đăng nhập `Admin`, rồi:
1. Mở 1 hồ sơ DEV → tải **1 file nhỏ** (PDF/ảnh) lên mục file đính kèm → thấy file xuất hiện và mở lại được.
2. Trong hồ sơ, bấm nút **AI viết brief** → thấy văn bản được tạo.
3. Với hồ sơ đã đến bước gửi form nhân viên, bấm nút **gửi form thông tin nhân viên** → thấy link.

Chụp ảnh màn hình từng bước (kể cả khi lỗi) gửi Claude.

## Xong thì làm gì
- Gửi Claude: ảnh kết quả Phần B (và Phần C/D nếu có làm).
- Xóa file sao lưu `.env.bak-*` trên VM khi chắc mọi thứ ổn: `rm ~/Ta_Tracker/NEW/gcp/.env.bak-*`
- Đóng cửa sổ PowerShell (các biến mật khẩu sẽ mất theo).
