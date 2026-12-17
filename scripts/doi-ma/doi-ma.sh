#!/usr/bin/env bash
# Đổi mã ứng viên Sheet -> mã web. Chạy trên VM, SAU 26/12 khi đã tắt đồng bộ Sheet:
#   bash doi-ma.sh thu  : chạy thử, in số liệu rồi rollback, không ghi gì
#   bash doi-ma.sh that : sao lưu rồi đổi thật, xuất bảng mã cũ -> mã mới ra ~/
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
GCP="$HOME/Ta_Tracker/NEW/gcp"
D="docker"; $D ps >/dev/null 2>&1 || D="sudo docker"
DB_EXEC="$D compose --project-directory $GCP -f $GCP/docker-compose.yml exec -T db"
PSQL="$DB_EXEC psql -U postgres -d postgres -v ON_ERROR_STOP=1"

case "${1:-}" in
  thu)  end=rollback ;;
  that)
    end=commit
    if crontab -l 2>/dev/null | grep -q "sheet-sync.*run.sh"; then
      echo "DUNG: dong bo Sheet dang bat. Chay  bash ~/sheet-sync/run.sh tat  truoc."; exit 1
    fi
    B="$HOME/truoc-doi-ma-$(date +%Y%m%d-%H%M%S).sql.gz"
    echo "Dang sao luu..."
    $DB_EXEC pg_dump -U postgres -d postgres -n public < /dev/null | gzip > "$B"
    gzip -t "$B"
    echo "OK sao luu: $B" ;;
  *) echo "Dung: bash doi-ma.sh thu | that"; exit 1 ;;
esac

{ echo "begin;"; cat "$DIR/doi-ma.sql"; echo "$end;"; } | $PSQL
if [ "$end" = commit ]; then
  OUT="$HOME/doi-ma-$(date +%Y%m%d-%H%M%S).csv"
  ( umask 077; $DB_EXEC cat /tmp/doi-ma-map.csv < /dev/null > "$OUT" )
  echo "DA DOI. Bang ma cu -> ma moi: $OUT  (co ho ten, khong gui ra ngoai cong ty)"
else
  echo "CHAY THU XONG, khong ghi gi."
fi
$DB_EXEC rm -f /tmp/doi-ma-map.csv < /dev/null
