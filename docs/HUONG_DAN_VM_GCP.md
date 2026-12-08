# Hướng dẫn giai đoạn 3: dựng VM trên Google Cloud

Cập nhật: 07/12/2026. Đi kèm [KE_HOACH_DOI_GCP.md](KE_HOACH_DOI_GCP.md). Các file cấu hình nằm ở `NEW/gcp/` và `NEW/gcp/vm/`.

**Nguyên tắc:** bạn là người tạo tài nguyên và bấm nút trên GCP Console. Mọi lệnh bên dưới đều chạy được lại nhiều lần mà không phá gì (trừ khi có cảnh báo). **Không bấm Upgrade** tài khoản, không đụng khoản trả trước 800.000₫.

> Chưa có tên miền thì dừng ở Bước 0. Caddy cần tên miền thật để cấp HTTPS.

---

## Bước 0. Chuẩn bị (10 phút)
1. **Tên miền cho API**, ví dụ `api.tenmien.com` (bản ghi A sẽ trỏ về VM ở Bước 4). Tên miền của frontend ở Cloudflare giữ nguyên, ví dụ `app.tenmien.com`.
2. **Budget cảnh báo:** Console → Billing → Budgets & alerts → Create budget. Tên `canh-bao`, số tiền 1.000₫, ngưỡng 50% và 100%. Chọn *Include credits*: không tick (tính trên chi phí trước credit để báo sớm) hoặc tick tùy bạn; điều quan trọng là có email cảnh báo.
3. **Tạo project:** góc trên → New project → tên `ta-tracker`. Chọn project này cho mọi bước sau.
4. Bật API: Compute Engine API, Cloud Storage (tự bật khi dùng lần đầu).

## Bước 1. Bucket backup
Console → Cloud Storage → Create:
- Tên: `ta-tracker-backup-<chuỗi-ngẫu-nhiên>` (tên phải toàn cầu duy nhất).
- Location type: **Region**, chọn **us-central1** (cùng vùng với VM, nằm trong hạn mức 5GB miễn phí).
- Storage class: **Standard**. Bật *Enforce public access prevention*. Access control: Uniform.
- Sau khi tạo: tab *Lifecycle* → Add rule → Delete object, Age **30 ngày** (tự xóa backup cũ).

## Bước 2. Tạo VM
Console → Compute Engine → VM instances → Create instance:
| Mục | Giá trị |
|---|---|
| Name | `ta-tracker` |
| Region / Zone | **us-central1** / us-central1-a (hoặc us-west1, us-east1: chỉ 3 vùng này được miễn phí) |
| Machine | Series **E2**, type **e2-micro** (0,25 vCPU, 1GB RAM) |
| Boot disk | Debian 12, **Standard persistent disk**, **30 GB** (đừng chọn Balanced/SSD, vì chỉ Standard 30GB được miễn phí) |
| Identity and API access | *Set access for each API* → **Storage: Read Write** (để VM đẩy backup lên bucket). Không cần gì thêm |
| Firewall | Tick **Allow HTTP traffic** và **Allow HTTPS traffic** |

Kiểm tra mục giá ở bên phải: dòng e2-micro phải có chú thích *free tier*. Nếu giá hiện đáng kể, bạn chọn nhầm vùng hoặc loại ổ.

> **IP:** địa chỉ IPv4 ngoài có thể bị tính phí riêng (khoảng vài USD/tháng, **chưa xác minh**, kiểm tra ở trang giá Compute Engine). Credit trial 7,75 triệu ₫ đủ trả. Đừng giữ IP tĩnh không gắn vào VM.

## Bước 3. Cố định IP và trỏ tên miền
1. VPC network → IP addresses → dòng IP của VM → **Reserve** (chuyển từ ephemeral thành static), để IP không đổi khi VM khởi động lại.
2. Ở nơi quản lý DNS: thêm bản ghi **A**: `api` → IP của VM. Nếu DNS ở Cloudflare: để **DNS only (mây xám)**, không bật proxy, để Caddy cấp được chứng chỉ.
3. Chờ vài phút rồi kiểm tra: `nslookup api.tenmien.com` ra đúng IP.

## Bước 4. Khóa firewall
VPC network → Firewall:
- Quy tắc `default-allow-ssh` đang mở SSH cho cả thế giới. Sửa *Source IPv4 ranges* thành **IP nhà bạn/32**, hoặc `35.235.240.0/20` (dải của IAP, dùng với nút SSH trên trình duyệt).
- `default-allow-http`, `default-allow-https`: giữ nguyên (80/443).
- Không mở thêm cổng nào (không mở 5432, 8000, 9000).

## Bước 5. Cài máy chủ
Nút **SSH** ở dòng VM (mở cửa sổ trình duyệt). Trong đó:
```bash
git clone <URL-repo-GitHub-của-dự-án> Ta_Tracker
cd Ta_Tracker/NEW
bash gcp/vm/setup.sh          # tạo swap 2GB, cài Docker, giới hạn log
exit                          # đăng xuất rồi SSH lại để dùng docker không cần sudo
```
Kiểm tra sau khi SSH lại: `free -h` (thấy Swap 2.0G) và `docker run --rm hello-world`.

> Nếu repo là private, dùng Personal Access Token hoặc deploy key. Hoặc từ máy bạn nén `NEW/` (không kèm `node_modules`, `etl-out`) rồi tải lên bằng nút *Upload file* của cửa sổ SSH.

## Bước 6. Tạo cấu hình bí mật và chạy stack
```bash
cd ~/Ta_Tracker/NEW/gcp
API_DOMAIN=api.tenmien.com SITE_URL=https://app.tenmien.com node scripts/gen-keys.mjs
echo 'COMPOSE_FILE=docker-compose.yml:vm/docker-compose.vm.yml' >> .env
echo 'BACKUP_BUCKET=gs://ten-bucket-cua-ban' >> .env
chmod 600 .env
bash scripts/up.sh
```
`up.sh` dựng Postgres, GoTrue, áp 73 migration rồi bật PostgREST, Caddy, functions. Lần đầu mất vài phút (kéo ảnh Docker).

**Rất quan trọng:** sao chép file `.env` vào trình quản lý mật khẩu của bạn (lưu như ghi chú bảo mật). Mất `JWT_SECRET` thì mọi khóa `ANON_KEY`/`SERVICE_ROLE_KEY` và phiên đăng nhập hiện có đều vô hiệu. **Không commit `.env`, không dán vào chat.**

Kiểm tra từ máy bạn:
```
curl https://api.tenmien.com/functions/v1/health
```
Phải thấy `{"ok":true,"functions":[...]}`. Nếu Caddy báo lỗi chứng chỉ: kiểm tra DNS đã trỏ đúng và cổng 80/443 mở (`docker compose logs caddy`).

## Bước 7. Kiểm tra bằng bản sao dữ liệu (đây là giai đoạn 4)
Chỉ dùng **DEV** hoặc dump production đã che dữ liệu cá nhân. Từ máy bạn (cần Docker), lấy dump rồi tải lên VM (nút *Upload file* của cửa sổ SSH):
```
docker run --rm postgres:17 pg_dump "<CHUỖI KẾT NỐI DEV>" --data-only --no-owner --no-privileges --schema=public > dump.sql
docker run --rm postgres:17 pg_dump "<CHUỖI KẾT NỐI DEV>" --data-only --no-owner --no-privileges --table=auth.users --table=auth.identities >> dump.sql
```
Trên VM: `bash scripts/restore-data.sh ~/dump.sql` (xóa dữ liệu hiện có trên VM trước khi nạp), rồi **xóa `dump.sql`** khỏi VM.

Frontend bản thử: ở Cloudflare Pages tạo một **preview deployment/branch riêng** (không đổi biến của bản production) với:
```
VITE_SUPABASE_URL=https://api.tenmien.com
VITE_SUPABASE_ANON_KEY=<ANON_KEY trong .env trên VM>
VITE_STORAGE_MODE=vm
```
`SITE_URL` trong `.env` phải đúng địa chỉ của bản thử đó (đổi `SITE_URL` thì chạy `docker compose up -d caddy auth functions`: cả 3 dịch vụ đều đọc biến này, bỏ sót `functions` thì các hàm trả `Access-Control-Allow-Origin` rỗng và mọi lời gọi `/functions/v1/*` bị chặn CORS), nếu không trình duyệt báo lỗi CORS.

## Bước 8. Backup hằng đêm
```bash
cd ~/Ta_Tracker/NEW/gcp
bash vm/backup.sh                                  # chạy tay lần đầu, xem có lỗi không
gcloud storage ls $BACKUP_BUCKET                  # thấy file db-*.dump và storage-*.tgz
crontab -e                                         # thêm dòng:
# 30 2 * * * /bin/bash $HOME/Ta_Tracker/NEW/gcp/vm/backup.sh >> $HOME/backup.log 2>&1
```
**Thử khôi phục ít nhất một lần:** `bash vm/restore-drill.sh /var/backups/ta-tracker/db-<...>.dump`. Hai khối số đếm dòng phải giống nhau. Backup chưa từng thử khôi phục thì chưa tính là có backup.

## Bước 9. Đo trên VM thật (đầu vào quyết định ở mục 6 của kế hoạch)
- RAM: `free -h` và `docker stats --no-stream` lúc rảnh và lúc 2–3 người dùng cùng lúc.
- Tốc độ từ Việt Nam: mở app bản thử, thao tác danh sách, lưu hồ sơ, báo cáo; ghi cảm nhận hoặc đo bằng tab Network (F12).
- `records-import`: `node scripts/bench-import.mjs 9500` (cần user `e2e_admin`, tạo bằng `node scripts/e2e.mjs`; **chỉ chạy trên bản thử, rồi xóa 2 user e2e**). Kết quả local giả lập 0,25 CPU là 66,7s cho 9.500 dòng; e2-micro bị giảm tốc sau khi hết tín dụng CPU nên có thể chậm hơn.
- Quan sát swap: nếu `swapon --show` cho thấy dùng nhiều thường xuyên, VM quá yếu → xem mục 6 của kế hoạch.

## Việc bạn cần ghi lại để tôi xử lý tiếp
- Kết quả `curl .../health`, `free -h` sau khi stack chạy.
- Số đo ở Bước 9.
- Mọi lỗi (dán log, **che khóa/mật khẩu**).

## Cutover (giai đoạn 5) và đường lui
Làm theo mục 4 của kế hoạch. Đường lui: giữ Supabase production ở trạng thái pause ít nhất 30 ngày; nếu có sự cố thì đổi biến Cloudflare về Supabase và deploy lại.

## Nhắc lịch
**01/03/2027:** quyết định nâng cấp GCP hay quay lại Supabase. **08/03/2027:** hết Free Trial, VM dừng.
