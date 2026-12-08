# Kế hoạch dời TA Tracker từ Supabase sang Google Cloud

Cập nhật: 07/12/2026. Trạng thái: **chưa bắt đầu làm kỹ thuật**. Mới tạo tài khoản Google Cloud (Free Trial).

## 1. Mục tiêu và ràng buộc
- Mục tiêu: chạy hệ thống trên Google Cloud với chi phí gần 0, không lo giới hạn 500MB của Supabase Free.
- Dùng **VM e2-micro miễn phí** (30GB ổ đĩa Standard, vùng Mỹ: us-central1 / us-west1 / us-east1).
- **Không đụng 800.000₫** đã trả trước. Chỉ dùng Welcome credit (₫7.750.351, 90 ngày, hết 08/03/2027). Không bấm Upgrade.
- Quy ước dự án: Claude chỉ code, build, test local. **Bạn là người tạo tài nguyên và deploy trên GCP.**

## 2. Hiện trạng (đo ngày 07/12/2026)
- Production (`trit14077-cmd's Project`, ap-southeast-2): DB **48MB**, 105 bảng, 14 user, 9.433 hồ sơ, `audit_logs` 18.413 dòng. Storage 0 byte.
- 73 migration, 10 edge function (`admin-users`, `apply`, `audit-purge`, `brief-ai`, `drive-check`, `files`, `hr-form`, `hr-info-save`, `records-import`, `records-save`, `sheet-backup`).
- Frontend gọi `supabase-js` khoảng 133 chỗ trong 24 service. Realtime không dùng. Storage dùng ở 2 chỗ: `ctvService.ts`, `interviewFlowService.ts`.
- DEV (`TA Tracker DEV`, ap-southeast-1): 16MB. Dùng làm nơi thử.

## 3. Kiến trúc đích (1 VM e2-micro)
| Thành phần | Thay cho | RAM ước tính |
|---|---|---|
| Postgres 17 (tinh chỉnh nhẹ) | Database | ~250MB |
| PostgREST | API `.from()` / `.rpc()` | ~30MB |
| GoTrue | Auth (chuyển 14 user + mật khẩu) | ~40MB |
| Caddy | Cổng vào, HTTPS | ~30MB |
| 1 tiến trình Deno gom 10 function | Edge functions | ~120MB |
| Google Cloud Storage (5GB free) | Supabase Storage | không tốn RAM VM |

Tổng ~700MB / 1GB, cần **swap 2GB**. Đây là ước lượng, **phải đo thật** ở giai đoạn 2.
Frontend vẫn ở Cloudflare, chỉ đổi biến môi trường trỏ sang domain VM.

## 4. Các giai đoạn

### Giai đoạn 0. Chuẩn bị (bạn làm)
- [ ] Cài Docker Desktop (bật WSL2) để test local.
- [ ] Quyết định **tên miền** cho API (cần để có HTTPS; không có domain thì Caddy không cấp chứng chỉ thật).
- [ ] Billing → Budgets & caps: tạo budget nhỏ (~1.000₫), cảnh báo 50% và 100%, tính sau khi trừ credit.
- [ ] Tạo project `ta-tracker`.
- [ ] Đặt nhắc lịch **đầu 03/2027** (xem mục 7).

### Giai đoạn 1. Dựng stack local (Claude làm) — XONG 07/12/2026
- [x] `docker-compose` trong `NEW/gcp/`: Postgres 17 + PostgREST v12.2.3 + GoTrue v2.158.1 + Caddy.
- [x] Restore 73 migration vào Postgres thường: **73/73 áp được, 0 lỗi**, 64 bảng + 155 hàm ở schema `public`.
- [x] Lớp tương thích: `initdb/00_roles_schemas.sql` (role, schema), `initdb/01_storage_stub.sql` (bảng `storage` rút gọn cho 0055/0058), `scripts/auth_compat.sql` (ghi đè `auth.uid/role/jwt`).
- [x] Smoke test qua Caddy: tạo user (GoTrue admin), đăng nhập, PostgREST thấy đúng `auth.uid()`, anon bị từ chối (0050), RPC `report_totals` trả 200.
- RAM đo lúc rảnh (chưa có tải): db 58MB, auth 8MB, rest 8MB, caddy 11MB.

**Phụ thuộc Supabase thực tế (ít hơn dự kiến):** `auth.uid()` (101 chỗ), 3 role, `auth.users` (2 FK: 0001, 0061), `storage.buckets/objects` (0055, 0058), extension `pg_trgm` + `unaccent` ở schema `extensions`. Không dùng `pg_cron`, `pg_net`, `vault`.

**Cách chạy local:** `cd NEW/gcp && bash scripts/up.sh` (tự tạo `.env` bằng `node scripts/gen-keys.mjs`; `.env` bị gitignore). API ở `http://localhost:8000` (`/rest/v1`, `/auth/v1`).

**Lưu ý kỹ thuật cần nhớ:**
- PostgREST ≥ 10 chỉ đặt `request.jwt.claims`, trong khi `auth.uid()` mặc định của GoTrue đọc `request.jwt.claim.sub` → luôn trả null. Đã ghi đè trong `auth_compat.sql`, chạy **sau** GoTrue.
- Dữ liệu local hiện **rỗng** (chỉ schema + 1 user thử `smoke@example.test`). Dữ liệu thật nạp ở giai đoạn 2/4.
- Chưa kiểm tra: RLS theo từng vai trò với dữ liệu thật, các RPC ghi, `records-import`.

### Giai đoạn 2. Chạy thử app local (Claude làm, bạn click test) — ĐANG LÀM, 07/12/2026
- [x] Test SQL của repo trên stack local: **35/35 đạt** (RLS, RPC, parity, bonus, import…; `perf_test` bỏ qua vì cần `perf_seed`). Chạy: `bash scripts/run-tests.sh`.
- [x] Gom edge function vào 1 tiến trình Deno (`gcp/functions/main.ts`, không sửa mã function): 11 function nạp được, cổng JWT HS256 thay cổng Supabase (`apply` public). **RAM ~65MB** (ước tính ban đầu 120MB).
- [x] Smoke test bảo mật có sẵn của repo (`scripts/security/smoke.ts`) chạy vào local: **29 đạt, 0 lỗi**.
- [x] E2E (`node scripts/e2e.mjs`): đăng nhập, `admin-users` tạo TA, `records-save` create/patch, xung đột phiên bản 409, RLS (TA2 không thấy hồ sơ TA1), RPC báo cáo, audit: **13/13 đạt**.
- [x] Chuyển user: hash bcrypt của Supabase chép nguyên sang `auth.users` là đăng nhập được (đã thử). Cần `GOTRUE_JWT_AUD=authenticated` (đã đặt), nếu không user cũ không tìm thấy.
- [x] CORS: GoTrue không tự trả CORS, đã xử lý ở Caddy (chỉ cho origin `SITE_URL`).
- [x] Script nạp dữ liệu `scripts/restore-data.sh` (dump data-only public + auth.users/identities); đã thử vòng dump → nạp lại, số dòng khớp.
- [x] Frontend trỏ local: `node gcp/scripts/frontend-env.mjs` rồi `cd frontend && npm run dev:gcp` (dùng `.env.gcp`, không đụng `.env.local`).
- [x] **Storage trên ổ VM** (chốt 07/12): handler `gcp/functions/storage.ts` (upload, xóa, link ký HMAC có hạn, chống thoát thư mục, giới hạn loại/kích thước như bucket cũ), quyền kiểm bằng RPC `public.storage_can` (`gcp/sql/storage_authz.sql`, chỉ áp cho GCP, lặp lại policy 0055/0058). Frontend: `lib/fileStorage.ts` chọn Supabase hoặc VM theo `VITE_STORAGE_MODE=vm`; 2 service chỉ đổi tên hàm. 15 kiểm thử Storage trong `e2e.mjs`, tổng **28/28 đạt**; vitest ctv + interview 70/70; `tsc` sạch. File nằm ở volume `storage_data` (cần đưa vào backup ở giai đoạn 3). Đổi sang GCS sau này chỉ sửa `storage.ts`.
- [ ] Nạp dữ liệu DEV (cần bạn chạy `pg_dump`, xem đầu `restore-data.sh`) rồi bạn click test: danh sách, lưu hồ sơ, import, báo cáo, bonus, checklist WD, Interview Flow, FFM.
- [x] `records-import` lô lớn (07/12/2026, `scripts/bench-import.mjs`, dữ liệu giả, đã rollback dọn): **9.500 dòng / 7 chunk (1.500 dòng) trong 66,7 giây (~142 dòng/s), 0 dòng bị từ chối**; chunk chậm nhất 14,0s. Chạy với db + functions giới hạn 0,25 CPU (giả lập e2-micro; chỉ suy ra từ log, chưa xác nhận cờ `docker update --cpus`). Đỉnh RAM: db 381MB (trần 400MB), functions 105MB, rest 100MB (chạm trần 100MB), caddy 20MB, auth 10MB; tổng cộng dồn ~616MB (các đỉnh không cùng lúc nên thực tế thấp hơn). CPU đỉnh db 28%, functions 15%.
  - Kết luận: import cả kho hồ sơ production (~9.4k) mất khoảng 1 phút, chấp nhận được. Chunk 14s nằm xa mốc timeout 100s của Cloudflare nếu có proxy.
  - Việc cần làm: (1) **tăng `mem_limit` của `rest` lên ~160MB** (đang chạm trần, có nguy cơ bị OOM kill khi cả team dùng); (2) db đã sát trần 400MB (shared_buffers 128MB), trên VM thật cần swap 2GB và theo dõi; (3) đo lại ở giai đoạn 4 trên VM thật vì e2-micro bị giới hạn CPU burst theo tín dụng, import liên tục nhiều lần có thể chậm hơn.
- [ ] `drive-check`, `files`, `sheet-backup`, `brief-ai`, `hr-form`: chưa thử vì cần khóa Google/Gemini.

### Giai đoạn 3. Dựng VM (bạn làm theo hướng dẫn Claude soạn) — XONG 07/12/2026
- [x] Compute Engine → e2-micro, us-central1-a, Debian 12, **Standard persistent disk 30GB**, cho phép HTTP/HTTPS. IP tĩnh gắn VM.
- [x] DNS `ta-api.thesupra-masangroup.vn` → IP VM.
- [x] Swap 2GB, Docker, `up.sh`: 73 migration, 0 lỗi; 5 dịch vụ Up; HTTPS tự cấp; `/functions/v1/health` trả đủ 11 hàm. RAM lúc rảnh: dùng 696/969MB, swap 110MB.
- [x] Backup `pg_dump` + file Storage lên `gs://ta-tracker-backup-2026` (xóa sau 30 ngày), cron 02:30 UTC. Đã **thử restore**: số dòng khớp, 0 lỗi.
- [x] Firewall: SSH chỉ cho `35.235.240.0/20`; HTTP/HTTPS mở.
- [ ] Còn: IT duyệt subdomain `ta-api`; giữ bản sao `.env` ở nơi an toàn.
- Lưu ý: file đóng gói từ Windows có CRLF, trên VM phải `sed -i 's/\r$//'` (lần sau đổi sang LF trước khi đóng gói).

### Giai đoạn 4. Thử trên bản sao (bạn + team) — ĐANG LÀM, 07/12/2026
- [x] Nạp dữ liệu **DEV** lên VM (dump chạy trên VM vì mạng cá nhân chặn cổng 5432): 1 user, 100 hồ sơ, 1 profile, 25 audit log; các bảng danh mục khớp DEV. Lưu ý: `pg_dump` bỏ `--schema` khi có `--table` → phải dump 2 lần rồi ghép. Đã xóa file dump.
- [x] Giao diện chạy ở `localhost:5173` (`npm run dev:gcp`) trỏ vào VM, đăng nhập được; `SITE_URL` trên VM đang là `http://localhost:5173` (đổi lại khi dùng preview).
- [ ] Click test đầy đủ (hồ sơ, import, báo cáo, upload file, tạo user); một số trang trống vì DEV không có dữ liệu.
- **Phát hiện 07/12/2026: mạng công ty (Skyhigh Secure Web Gateway) chặn `ta-api.thesupra-masangroup.vn`** (mã `VCM-CategoriesBlocked`; tên miền mới + IP Google Cloud). Production không bị vì chỉ gọi Cloudflare + `supabase.co`. Ngoài ra CSP trong `public/_headers` chỉ cho `connect-src 'self' https://*.supabase.co`, nên gọi thẳng `ta-api` từ bản Pages cũng bị chặn.
- **Quyết định: cho API đi cùng tên miền với giao diện** (`VITE_SUPABASE_URL=self`). Cloudflare Pages Functions (`frontend/functions/{auth,rest,functions}/v1/[[path]].ts` + `_lib/proxy.ts`) chuyển tiếp sang VM theo biến `VM_ORIGIN`; không đặt biến thì trả 404 (production hiện tại không ảnh hưởng). Trình duyệt chỉ thấy tên miền `tracker`, không cần IT mở tên miền mới, không CORS. Link ký file của VM được đổi sang cùng tên miền ở `fileStorage.ts`. Đã thử local bằng `wrangler pages dev` + máy chủ giả: giữ đúng method, đường dẫn, query, header, body; không có `VM_ORIGIN` → 404.
  - Cần đo: giới hạn 100.000 lượt gọi/ngày của Pages Functions (gói Free), độ trễ thêm 1 chặng, upload file lớn và `records-import` 9.500 dòng (~67s) qua proxy.
  - 07/12: biến `VM_ORIGIN` đặt ở dashboard KHÔNG được áp cho bản preview đẩy bằng `wrangler` (proxy trả 404 "Not found" → giao diện báo "Unexpected token 'N'"). Đã thêm địa chỉ mặc định trong `_lib/proxy.ts` chỉ cho host `gcp-test.*`; tên miền khác vẫn 404 nếu không có `VM_ORIGIN`.
  - Khi dùng: build rồi deploy nhánh `gcp-test` (không cần biến dashboard); build bằng `VITE_SUPABASE_URL=self npx vite build --mode gcp --outDir dist-gcp`; `SITE_URL` trên VM = địa chỉ preview (header Origin được chuyển tiếp nguyên vẹn).
- [ ] Frontend bản thử trỏ vào VM. 2–3 người dùng thử vài ngày.
- [ ] Đo: thời gian phản hồi từ Việt Nam, RAM/CPU khi 15 người dùng, thời gian chạy `records-import`.
- [ ] Nếu chậm hoặc hết RAM: quay lại quyết định (xem mục 6).

### Giai đoạn 5. Cutover (bạn làm, chọn giờ ít người dùng)
- [ ] Thông báo team, tạm dừng nhập liệu.
- [ ] Xuất dump production lần cuối, restore lên VM, đối chiếu số dòng từng bảng.
- [ ] Đổi biến môi trường frontend ở Cloudflare, deploy.
- [ ] Click test theo checklist giai đoạn 2.
- [ ] **Giữ Supabase production ở trạng thái pause ít nhất 30 ngày** làm đường lui.

### Giai đoạn 6. Sau dời
- [ ] Theo dõi RAM, đĩa, backup hằng tuần trong tháng đầu.
- [ ] Giữ `audit_logs` 12 tháng gần nhất.
- [ ] Cập nhật tài liệu dự án (README, CLAUDE.md, memory) sang hạ tầng mới.

## 5. Rủi ro
| Rủi ro | Mức | Cách giảm |
|---|---|---|
| 1GB RAM không đủ khi cả team dùng | Cao | Đo ở giai đoạn 2 và 4, có swap, giới hạn RAM từng dịch vụ |
| Chậm do VM ở Mỹ (hiện đang ở Sydney) | Trung bình | Đo từ Việt Nam ở giai đoạn 4; Cloudflare cache phần tĩnh |
| `records-import` chậm vì 0,25 vCPU | Trung bình | Chia nhỏ lô import |
| Migration phụ thuộc Supabase | Trung bình | Phát hiện sớm ở giai đoạn 1 |
| Mất dữ liệu do VM hỏng, tự quản backup | Cao | Backup hằng đêm lên Cloud Storage, thử restore thật |
| Hết Free Trial thì VM dừng | **Chắc chắn xảy ra** | Xem mục 7 |
| Lộ khóa, cấu hình bảo mật sai | Cao | Chỉ mở 80/443, đổi toàn bộ khóa JWT/service key, không commit `.env` |

## 6. Điểm dừng và đường lui
- Nếu giai đoạn 1 hoặc 2 phát hiện chi phí sửa quá lớn → dừng, giữ Supabase.
- Nếu giai đoạn 4 đo thấy VM quá yếu → đổi sang VM trả phí cỡ nhỏ (khoảng vài chục USD/tháng, chưa tính chính xác), hoặc nâng Supabase Pro ($25/tháng, 8GB).
- Sau cutover vẫn còn Supabase pause trong 30 ngày để quay lại.

## 7. Mốc 08/03/2027 (hết Free Trial)
Hết 90 ngày thì mọi tài nguyên tạo trong trial **bị dừng**, hệ thống team sẽ ngừng. Trước mốc này phải chọn một:
1. Nâng cấp lên tài khoản trả phí (khi đó VM e2-micro trong hạn mức vẫn miễn phí, phần vượt mức bị tính tiền; khoản trả trước 800.000₫ sẽ được dùng đến).
2. Dời lại Supabase (Pro).

Nhắc lịch: 01/03/2027.

## 8. Việc chưa biết (cần xác nhận)
- **Storage:** đã chọn lưu trên ổ VM (xong). Có thể đổi sang GCS sau nếu file nhiều.
- Domain nào dùng cho API?
- Production Supabase đang ở gói Free hay Pro? (Claude không xem được gói từ công cụ.)
- 800.000₫ có nằm trong Payment overview / Transactions không, và có bị trừ khi nâng cấp không?
- Mức dùng thực của team (số thao tác/ngày), để dự báo lại dung lượng và CPU.
