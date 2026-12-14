# Runbook cutover: Supabase → VM Google Cloud (task 41)

**Bản nháp 08/12/2026 — chưa chạy thật lần nào.** Ngày giờ chuyển: _chưa chốt_. Người giữ khóa Google/Gemini: _chưa chốt_.
Phân vai: **Claude** viết code/script và thử local; **bạn** tự thao tác trên GCP, Cloudflare, Supabase. Không dán khóa/mật khẩu vào chat.

## 0. Điều kiện để được phép bắt đầu (tất cả phải ✅)
- [ ] Đã merge PR proxy (`frontend/functions/*`, `apiBase.ts`, `fileStorage.ts`, `supabase.ts`). `_lib/proxy.ts` đã hỗ trợ host `recruitment.thesupra-masangroup.vn` (08/12, thử local OK); **PR chưa merge**.
- [ ] Đăng nhập `Admin` trên `https://gcp-test.ta-tracker.pages.dev` bằng wifi công ty thành công (**chưa ai xác nhận**).
- [ ] 5 hàm cần khóa (`drive-check`, `files`, `sheet-backup`, `brief-ai`, `hr-form`) đã thử trên VM và chạy. Giá trị khóa phải do người giữ khóa nhập lại trên VM (Supabase không cho đọc lại secret).
- [ ] Đã thử nạp **bản dump production thật** vào VM *dự phòng/tạm* (hoặc nạp lên VM rồi chạy lại ngày D) và click test xong checklist giai đoạn 2. Dữ liệu cá nhân chỉ xem trên máy bạn, không dán vào chat.
- [ ] Đã đo RAM/độ trễ/số lượt gọi Functions với nhiều người dùng cùng lúc (giới hạn 100.000 lượt/ngày của Cloudflare). Nếu dự kiến vượt 50% giới hạn → dừng, bàn lại.
- [ ] Mật khẩu DB DEV đã reset (chuỗi kết nối từng lộ trong chat).
- [ ] Backup VM chạy đêm trước đó thành công (`gs://ta-tracker-backup-2026`).
- [ ] Thông báo cả nhóm trước ít nhất 1 ngày; chọn khung giờ ít người dùng (ngoài giờ làm / cuối tuần).

## 1. Chuẩn bị (ngày D−1, không ảnh hưởng người dùng)
1. Trên VM, `git pull`/chép code mới nhất vào `NEW/gcp/`, `docker compose ps` → 5 dịch vụ Up.
2. Trên Cloudflare Pages (project `ta-tracker`) thêm sẵn biến **Production**: `VM_ORIGIN` = địa chỉ VM (HTTPS). *Chưa* đổi `VITE_SUPABASE_URL`.
3. Ghi lại **số dòng gốc trên production** để đối chiếu: `auth.users`, `recruitment_records`, `profiles`, `audit_logs`, và 5–10 bảng lớn khác (chạy SQL `select count(*)` trên Supabase).
4. Ghi lại **bản build production hiện tại** của Cloudflare (Deployments → bản đang "Production") để quay lại nhanh.

## 2. Ngày D — thực hiện (ước tính 60–90 phút)
| # | Việc | Ai | Kiểm tra |
|---|------|----|----------|
| 1 | Báo nhóm: **ngừng nhập liệu** từ giờ H. Nhắn lại khi xong. | Bạn | — |
| 2 | Dump production (chạy **trên VM**, vì mạng cá nhân chặn cổng 5432): 2 lệnh `pg_dump` trong đầu `scripts/restore-data.sh` (auth rồi public), rồi `cat auth.sql public.sql > dump.sql`. Chuỗi kết nối nhập qua biến môi trường, không dán chat. | Bạn | `dump.sql` > vài MB |
| 3 | `bash scripts/restore-data.sh dump.sql` (XÓA dữ liệu cũ trên VM rồi nạp, tự đồng bộ sequence). | Bạn | Bốn số cuối script in ra **khớp** bước 1.3 |
| 4 | Sao chép file đính kèm: `bash scripts/copy-storage.sh` (hiện production 0 file; xem phần 5). | Bạn | Số file in ra khớp số dòng `interview_flow_files` + `ctv_files` |
| 5 | Đối chiếu số dòng 5–10 bảng lớn VM vs production. **Lệch dòng nào → DỪNG, đi sang phần 4 (đường lui).** | Bạn | Khớp 100% |
| 6 | Trên VM đổi `SITE_URL=https://recruitment.thesupra-masangroup.vn` (và `API_EXTERNAL_URL` nếu cần) trong `.env`, rồi `docker compose up -d caddy auth functions` (**cả 3**, thiếu một là lỗi CORS/link). | Bạn | `docker compose ps` đủ Up |
| 7 | Cloudflare Pages: đặt **cả hai** biến Production: **`VITE_SUPABASE_URL=self`** và **`VITE_SUPABASE_ANON_KEY`** = `ANON_KEY` của VM (lấy trong `.env` trên VM; KHÔNG dùng khóa `sb_publishable_...` của Supabase, nếu giữ khóa cũ thì đăng nhập/gọi API trên VM sẽ lỗi). Ghi lại giá trị cũ của cả hai biến để quay lại. Bấm *Retry deployment*/deploy lại bản mới. | Bạn | Deploy xanh |
| 8 | Mở `https://recruitment.thesupra-masangroup.vn/functions/v1/health` → đủ 11 hàm. | Bạn | 11/11 |
| 9 | Click test nhanh: đăng nhập Admin → mở 1 hồ sơ → sửa/lưu → Báo cáo → Board → import thử 1 dòng DEMO rồi hoàn tác → file đính kèm (nếu có) → hàm AI/Drive. | Bạn (Claude hướng dẫn từng bước) | Không lỗi |
| 10 | Nhắn nhóm: đã chuyển xong, **mọi người đăng nhập lại một lần** (mật khẩu giữ nguyên, phiên cũ mất vì khóa JWT khác). | Bạn | — |
| 11 | **Tạm dừng** (Pause, KHÔNG xóa) project Supabase production `ksxolswxegukfttsumoq` sau khi nhóm dùng ổn ≥ 1 ngày — chưa dừng ngay trong ngày D. | Bạn | — |

## 3. Sau cutover
- Ngày D+1…D+7: xem `docker stats`/RAM (ngưỡng cảnh báo: RAM > 900/969 MB hoặc swap > 1 GB), log lỗi 5xx, backup đêm thành công.
- Giữ Supabase production (đã Pause) **ít nhất 30 ngày**. Chỉ Pause, không Delete.
- Trial GCP hết 08/03/2027: **nhắc 01/03/2027** chọn nâng cấp hay quay lại Supabase Pro. Không bấm Upgrade, không đụng 800.000₫ trước khi quyết định.
- Cập nhật Sheet task 41 và `KE_HOACH_DOI_GCP.md` (ghi ngày cutover thật).

## 4. Đường lui
**Quay lại nhanh (trong vài giờ đầu, chưa có dữ liệu mới quan trọng):**
1. Cloudflare Pages → Deployments → chọn bản production cũ (ghi ở bước 1.4) → *Rollback*. Hoặc đặt lại **cả** `VITE_SUPABASE_URL` (URL Supabase production) **và** `VITE_SUPABASE_ANON_KEY` (khóa publishable của Supabase) rồi deploy lại.
2. Nếu đã Pause Supabase: *Restore project* (mất vài phút).
3. Báo nhóm đăng nhập lại.
4. **Dữ liệu đã nhập trên VM sau cutover sẽ không có trên Supabase.** Muốn giữ phải xuất riêng từ VM và nhập tay/qua import — **dùng script ngược ở mục dưới** (`rollback-to-supabase.sh`).

**Quay lại sau nhiều ngày (VM đã có dữ liệu mới):** dùng `gcp/scripts/rollback-to-supabase.sh`, chạy trên VM:
1. Restore project Supabase (đang Pause). Nhóm ngừng nhập liệu; `docker compose stop functions` trên VM.
2. `export TARGET_DB_URL=...` (chuỗi **Session pooler** của production, nhập vào terminal, không dán chat).
3. `bash scripts/rollback-to-supabase.sh check` — chỉ đọc: so cột/bảng, số dòng, độ mới. **Chặn** nếu VM có cột/bảng Supabase không có, hoặc Supabase có log mới hơn VM (nghĩa là có người đã ghi vào Supabase).
4. `bash scripts/rollback-to-supabase.sh apply` — phải gõ lại mã project để xác nhận; sao lưu đích (`supabase-before.dump`) rồi ghi đè `public` + `auth.users/identities` bằng dữ liệu VM trong **một giao dịch** (lỗi thì không đổi gì); in đối chiếu số dòng. Bảng chỉ có ở Supabase được giữ nguyên.
5. File đính kèm: `SB_URL`, `SB_SERVICE_KEY` rồi `bash scripts/rollback-to-supabase.sh files` (không ghi đè file đã có).
6. Cloudflare: đặt lại `VITE_SUPABASE_URL` về URL Supabase **và** `VITE_SUPABASE_ANON_KEY` về khóa publishable của Supabase, deploy; báo nhóm đăng nhập lại. Xóa thư mục `~/rollback-*` (chứa dữ liệu cá nhân).
*Chưa thử trên Supabase thật.* Nên chạy `check` (an toàn) một lần sau cutover để biết trước nó có chặn không. Rủi ro đã biết: quyền xóa `auth.users` của role `postgres` trên Supabase — nếu bị từ chối, giao dịch hủy, không mất dữ liệu.

**VM yếu (RAM/độ trễ):** nâng VM lên cấu hình trả phí nhỏ (cần bạn chấp thuận chi phí) hoặc chuyển Supabase Pro (25 USD/tháng, 8 GB).

## 5. Về file đính kèm
Đo 08/12/2026 (truy vấn chỉ đọc): production có 2 bucket (`interview-flow`, `ctv-docs`), **0 file**, 0 dòng `interview_flow_files`. Script `scripts/copy-storage.sh` + `copy-storage.mjs` vì vậy hiện chỉ báo 0 file. Chạy lại ngày D phòng có file mới. Script chạy cần `SB_URL` + `SB_SERVICE_KEY` (nhập vào terminal, không dán chat). Phần Docker (nạp vào volume `ta-tracker-gcp_storage_data`) chưa chạy thử thật trên VM.

## 6. Việc còn nợ trước khi dùng runbook này
Nạp thử dữ liệu production; đo tải; thử `rollback-to-supabase.sh check` trên Supabase thật; chốt ngày giờ + người giữ khóa; reset mật khẩu DB DEV.

## 7. Thử 5 hàm cần khóa Google/Gemini (`drive-check`, `files`, `sheet-backup`, `brief-ai`, `hr-form`)
Trước 08/12/2026 compose VM **không truyền** `GOOGLE_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN` và `GOOGLE_DRIVE_ROOT_FOLDER_ID` → 4 hàm sẽ báo "chưa cấu hình". Nay đã truyền (PR #104). Việc của người giữ khóa, **trên VM**:
1. Điền vào `NEW/gcp/.env` (tên biến có trong `.env.example`): `GEMINI_API_KEY`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN`, `GOOGLE_DRIVE_ROOT_FOLDER_ID`, `GOOGLE_BACKUP_SHEET_ID`, `BACKUP_SYNC_TOKEN`. Giá trị lấy từ nơi đang lưu secret của Supabase (Supabase không cho đọc lại secret). **Không dán vào chat.**
2. `docker compose up -d functions` (nạp lại biến).
3. Từ máy bạn (không cần VM), chỉ đọc/chẩn đoán:
   `API_BASE=https://gcp-test.ta-tracker.pages.dev ANON_KEY=<anon của bản thử> TEST_USER=Admin TEST_PASS=<mật khẩu> node gcp/scripts/check-google-fns.mjs`
   (trên PowerShell đặt biến bằng `$env:API_BASE='...'`). Mong đợi: health, đăng nhập, brief-ai có khóa, `drive-check` mọi bước ĐẠT, `files`/`sheet-backup` hàm sống.
4. Các bước có GHI, chỉ bật khi cần: `--ai-record=<id DEMO>` (gọi Gemini thật 1 lần), `--drive-folders` (tạo thư mục PIC trên Drive), `--hr-record=<id DEMO>` (đọc sheet trả lời form), `--backup-write` (**ghi đè** sheet sao lưu — chỉ khi `GOOGLE_BACKUP_SHEET_ID` là sheet thử hoặc đúng sheet sao lưu thật).
5. Thử thêm bằng giao diện: tải 1 file hồ sơ lên (Drive), nút AI viết brief, nút gửi form thông tin nhân viên.

## 8. Khi cập nhật code trên VM sau PR #104 (BẮT BUỘC làm trước mọi lệnh `docker compose`)
Compose giờ đọc chuỗi kết nối DB từ `.env` (`AUTH_DB_URL`, `REST_DB_URL`) thay vì ghi trong file compose. Trên VM, sau khi lấy code mới:
1. `cd NEW/gcp && bash scripts/add-db-urls.sh` — thêm 2 dòng vào `.env` từ mật khẩu có sẵn (không in giá trị, chạy lại không sao).
2. Rồi mới `docker compose up -d` (cả `auth`, `rest`). Thiếu bước 1 thì compose báo lỗi "Thiếu AUTH_DB_URL" và **mọi lệnh compose, kể cả backup đêm 02:30 UTC, sẽ lỗi** cho tới khi làm bước 1.
3. Kiểm tra: `docker compose ps` đủ 5 dịch vụ Up, `https://<api>/functions/v1/health` đủ 11 hàm.

## 9. Kết quả thử 5 hàm trên VM (08/12/2026) và bài học
Kết quả: đọc-chỉ **11 đạt, 0 lỗi**; có ghi: `--backup-write` đạt (100 hồ sơ), `--drive-folders` đạt, `--hr-record=3109` đạt, `--ai-record=3109` đạt (Gemini trả 217 ký tự). Đăng nhập Admin trên bản thử gcp-test đạt. **Cả 5 hàm Google chạy thật trên VM.**

Bài học cho ngày D:
- **Cổng nội bộ Caddy `:8001`** (PR #107): trên VM `CADDY_SITE` là tên miền nên Caddy không nghe `:8000`; hàm `functions` gọi xác thực qua `http://caddy:8001`. Thiếu thì `brief-ai`/`files` trả 401, `drive-check` trả 403. Khi kiểm cấu hình phải đặt `CADDY_SITE` là tên miền như VM.
- **`docker-compose.yml`**: thông báo trong `${VAR:?...}` không được chứa dấu hai chấm kèm khoảng trắng (làm YAML lỗi); đã đặt ngoặc kép.
- **Gemini 503 "high demand"** là quá tải tạm thời của Google, khóa vẫn đúng. Tên `gemini-2.5-flash` và `gemini-2.5-flash-lite` trả 404 với khóa này dù có trong danh sách model. Trên VM test đã đổi model sang `gemini-flash-lite-latest` (200, `app_settings.brief_ai.model`). Production vẫn `gemini-flash-latest`; nếu gặp 503 lặp lại lúc cutover, đổi bằng một lệnh SQL (xin phép người phụ trách trước).
- Mỗi lần `--ai-record` tốn 1 trong 20 lượt AI/ngày; đừng chạy lặp.


## 10. Đo tải chỉ đọc trên VM (08/12/2026, 7.525 hồ sơ, `gcp/scripts/load-read.mjs`)
- 1 người dùng: 0 lỗi, danh sách/tìm kiếm ~0,4–1 giây; thỉnh thoảng đột biến (1 lượt mở chi tiết 8,7 giây).
- 15 người dùng, nghỉ ~1,5 giây giữa thao tác (khắc nghiệt hơn đời thật): lỗi 7–13% (toàn 504), danh sách trang xa p50 50–67 giây. VM e2-micro (~0,25 lõi CPU ổn định) xếp hàng truy vấn nặng.
- 15 người dùng, nghỉ ~10 giây (gần thật): **0 lỗi**; trang 1 / tìm kiếm / sắp xếp / chi tiết p50 0,4–0,9 giây, p95 1,6–2,7 giây. **Điểm yếu: nhảy tới trang xa p50 14,6 giây, p95 38 giây** (`list_candidates` đếm toàn bảng + offset sâu).
- Hạn mức Cloudflare Pages Functions: ≈24.800 lượt/ngày nếu 15 người dùng liên tục 8 giờ (×2–3 dự phòng = 50–75k, sát ngưỡng 50%). Theo dõi Analytics Cloudflare trong tuần đầu sau cutover.
- Chưa có số `vmstat` (cột `st`/`wa`) nên nguyên nhân CPU bị bóp chỉ là giả thuyết.
