#!/usr/bin/env bash
# Áp các migration CHƯA áp lên database trên VM (production). Chạy TRÊN VM, trong thư mục gcp:
#   bash scripts/apply-migrations.sh            # áp tất cả migration còn thiếu, theo thứ tự số
#   bash scripts/apply-migrations.sh --dry-run  # chỉ liệt kê file sẽ áp, không đổi gì
# Dùng cùng bảng theo dõi public._migrations_applied như up.sh. Mỗi file chạy trong MỘT giao dịch
# (lỗi là hoàn tác cả file) và dừng ở file lỗi đầu tiên. Biến MIGRATIONS_DIR (mặc định ../supabase/migrations).
set -u
cd "$(dirname "$0")/.."
DRY=0; [ "${1:-}" = "--dry-run" ] && DRY=1
DIR="${MIGRATIONS_DIR:-../supabase/migrations}"
[ -d "$DIR" ] || { echo "Không thấy thư mục migration: $DIR"; exit 1; }
set -a; . ./.env; set +a
PSQL="docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q"

# Chốt an toàn: bảng theo dõi phải có và không rỗng, nếu không script sẽ áp lại TOÀN BỘ migration lên dữ liệu thật.
N=$($PSQL -tAc "select count(*) from public._migrations_applied" 2>/dev/null | tr -d '[:space:]')
if [ -z "$N" ] || [ "$N" = "0" ]; then
  echo "DỪNG: public._migrations_applied không có hoặc rỗng. Không áp gì để tránh chạy lại các migration cũ."
  exit 2
fi
echo "Đã áp trước đó: $N migration."

mkdir -p logs
PENDING=0
for f in "$DIR"/*.sql; do
  n=$(basename "$f")
  $PSQL -tAc "select 1 from public._migrations_applied where name='$n'" | grep -q 1 && continue
  PENDING=$((PENDING+1))
  if [ $DRY = 1 ]; then echo "SẼ ÁP $n"; continue; fi
  if docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q -1 < "$f" > "logs/$n.log" 2>&1; then
    $PSQL -c "insert into public._migrations_applied(name) values ('$n')"
    echo "OK   $n"
  else
    echo "LỖI  $n (đã hoàn tác file này, dừng lại):"; head -5 "logs/$n.log"
    exit 1
  fi
done
[ $PENDING = 0 ] && echo "Không có migration mới." && exit 0
[ $DRY = 1 ] && exit 0
# Cho PostgREST nạp lại schema để thấy hàm/bảng mới.
$PSQL -c "notify pgrst, 'reload schema'" >/dev/null
echo "Xong: đã áp $PENDING migration."
