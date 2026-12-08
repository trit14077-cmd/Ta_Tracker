# Tạo khóa Google/Gemini mới cho VM (bản thử)

**Nguyên tắc:** tạo THÊM khóa mới, không xóa/thu hồi khóa cũ (production vẫn chạy Supabase bằng khóa cũ). Không dán khóa vào chat, không chụp màn hình có khóa.

## 1. Gemini
https://aistudio.google.com/apikey → **Create API key** → copy. Đây là `GEMINI_API_KEY`.

## 2. OAuth client mới (loại Desktop app)
1. https://console.cloud.google.com/apis/credentials (chọn đúng project).
2. **Create credentials** → **OAuth client ID** → Application type: **Desktop app** → tên `ta-tracker-vm` → Create.
3. Copy **Client ID** và **Client secret** (hai khóa đầu của bảng OAuth).
4. Nếu chưa có: bật 2 API ở https://console.cloud.google.com/apis/library → **Google Drive API** và **Google Sheets API** → Enable.
5. Màn hình đồng ý OAuth (OAuth consent screen): nếu đang **Testing**, thêm tài khoản Google của bạn vào **Test users**. Lưu ý token ở chế độ Testing hết hạn sau 7 ngày; trước cutover thật chuyển sang **In production**.

## 3. Refresh token (chạy trên máy bạn, cần Node 18+)
```
cd D:\Ta_Tracker-main\NEW
node gcp/scripts/make-google-token.mjs
```
Dán Client ID, Client secret (ô ẩn). Trình duyệt mở trang Google: đăng nhập tài khoản sở hữu thư mục Drive và Sheet, **tick đủ mọi quyền**, bấm Tiếp tục. Nếu thấy "Google hasn't verified this app" → Advanced → Go to ... (unsafe), vì app là của bạn. Cửa sổ lệnh in `GOOGLE_OAUTH_REFRESH_TOKEN` và danh sách quyền (cần có `drive`, `spreadsheets`).

## 4. Các khóa còn lại
- `GOOGLE_DRIVE_ROOT_FOLDER_ID`: mở thư mục gốc trên Drive, lấy đoạn sau `/folders/`. Bản thử: tạo thư mục thử riêng.
- `GOOGLE_BACKUP_SHEET_ID`: đoạn giữa `/d/` và `/edit` của Sheet. Bản thử: tạo Sheet thử riêng, vì `--backup-write` ghi đè sheet này. Chia sẻ Sheet và thư mục cho chính tài khoản Google ở bước 3 (quyền Chỉnh sửa).
- `BACKUP_SYNC_TOKEN`: chuỗi bí mật tự đặt. Trên VM có thể sinh bằng `openssl rand -hex 24` (lệnh in ra màn hình VM, đừng dán vào chat).

## 5. Điền vào VM
Xem `HUONG_DAN_THU_5_HAM.md` phần A (`bash scripts/set-google-keys.sh`), rồi phần B.
