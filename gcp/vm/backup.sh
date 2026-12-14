#!/usr/bin/env bash
# Backup hằng đêm: pg_dump (đầy đủ, gồm auth) + file Storage → /var/backups/ta-tracker, rồi đẩy lên Cloud Storage.
# Cài lịch (crontab -e):  30 2 * * * /bin/bash $HOME/Ta_Tracker/NEW/gcp/vm/backup.sh >> $HOME/backup.log 2>&1
# Biến: BACKUP_BUCKET=gs://ten-bucket (đặt trong NEW/gcp/.env hoặc môi trường cron). Không có thì chỉ giữ bản local.
set -eu
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
DIR=/var/backups/ta-tracker; [ -w "$DIR" ] || { sudo mkdir -p "$DIR"; sudo chown "$(id -un)" "$DIR"; }
TS=$(date +%Y%m%d-%H%M%S)

echo "[$TS] pg_dump..."
docker compose exec -T db pg_dump -U postgres -d postgres --format=custom --compress=6 > "$DIR/db-$TS.dump"
echo "[$TS] storage..."
docker run --rm -v ta-tracker-gcp_storage_data:/data:ro -v "$DIR":/out alpine tar czf "/out/storage-$TS.tgz" -C /data .
test -s "$DIR/db-$TS.dump"   # dump rỗng thì dừng, không xóa bản cũ
# Giữ 14 bản local gần nhất
ls -1t "$DIR"/db-*.dump | tail -n +15 | xargs -r rm -f
ls -1t "$DIR"/storage-*.tgz | tail -n +15 | xargs -r rm -f

if [ -n "${BACKUP_BUCKET:-}" ]; then
  gcloud storage cp "$DIR/db-$TS.dump" "$DIR/storage-$TS.tgz" "$BACKUP_BUCKET/"
  echo "[$TS] đã đẩy lên $BACKUP_BUCKET"
fi
echo "[$TS] xong: $(du -h "$DIR/db-$TS.dump" | cut -f1) db, $(du -h "$DIR/storage-$TS.tgz" | cut -f1) storage"
