#!/usr/bin/env bash
# Sao chép file đính kèm Supabase Storage → ổ Docker storage_data của VM (nơi functions/storage.ts đọc file).
# Chạy TRÊN VM (cần node ≥ 18 và docker). Chỉ đọc từ Supabase; chỉ thêm file vào VM, không xóa file có sẵn.
#   export SB_URL=https://<project-production>.supabase.co
#   read -rs SB_SERVICE_KEY && export SB_SERVICE_KEY      # gõ/dán khóa vào terminal rồi Enter (không hiện lên màn hình)
#   bash scripts/copy-storage.sh
# Hiện production có 0 file → script chạy nhanh, báo 0 file. Vẫn chạy lại ngay trước cutover phòng khi có file mới.
set -eu
cd "$(dirname "$0")/.."
STAGE="${STAGE_DIR:-$(mktemp -d)}"
VOL="${STORAGE_VOLUME:-ta-tracker-gcp_storage_data}"   # cùng tên volume mà vm/backup.sh dùng

echo "1/3 Tải từ Supabase về $STAGE ..."
node scripts/copy-storage.mjs "$STAGE"

echo "2/3 Nạp vào volume $VOL ..."
if [ -z "$(find "$STAGE" -type f ! -name '*.mime' -print -quit)" ]; then
  echo "Không có file nào để nạp."
else
  # Container functions chạy bằng user riêng (deno) → đặt đúng chủ sở hữu để xóa/ghi sau này không bị từ chối quyền.
  U=$(docker compose exec -T functions id -u | tr -d '\r'); G=$(docker compose exec -T functions id -g | tr -d '\r')
  # cp -n: không ghi đè file đã có trên VM.
  docker run --rm -v "$VOL":/data -v "$STAGE":/in:ro alpine sh -c "
    mkdir -p /data/.import-tmp && cp -a /in/. /data/.import-tmp/ &&
    chown -R $U:$G /data/.import-tmp && cp -an /data/.import-tmp/. /data/ && rm -rf /data/.import-tmp"
fi

echo "3/3 Đối chiếu số file trong volume (không tính .mime/.part):"
docker run --rm -v "$VOL":/data:ro alpine sh -c 'for b in interview-flow ctv-docs; do n=$(find /data/$b -type f ! -name "*.mime" ! -name "*.part" 2>/dev/null | wc -l); echo "  $b: $n file"; done'
echo "Xong. Dọn thư mục tạm: rm -rf $STAGE   (có thể chứa file cá nhân)"
