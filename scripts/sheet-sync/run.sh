#!/usr/bin/env bash
# Đồng bộ Master (Google Sheet) -> web. Chạy trên VM:
#   thu : xem trước, không ghi      that : đồng bộ một lần
#   bat : sao lưu, đồng bộ lần đầu, bật tự động 15 phút/lần
#   tat : tắt tự động               xem  : lịch chạy gần đây + việc cần TA xử lý
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
GCP="$HOME/Ta_Tracker/NEW/gcp"
D="docker"; $D ps >/dev/null 2>&1 || D="sudo docker"
DB_EXEC="${DB_EXEC:-$D compose --project-directory $GCP -f $GCP/docker-compose.yml exec -T db}"
PSQL="$DB_EXEC psql -U postgres -d postgres -v ON_ERROR_STOP=1"
LINE="*/15 * * * * flock -n /tmp/sheet-sync.lock bash $DIR/run.sh that >> $DIR/log.txt 2>&1"

sync_once() {
  local cid net envf rc=0
  cid="${FN_CID:-$($D compose --project-directory "$GCP" -f "$GCP/docker-compose.yml" ps -q functions)}"
  [ -n "$cid" ] || { echo "LOI: khong thay container functions."; return 1; }
  net=$($D inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}{{end}}' "$cid")
  envf=$(mktemp)
  $D inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$cid" | grep -E '^(SUPABASE_URL|SUPABASE_SERVICE_ROLE_KEY|GOOGLE_OAUTH_[A-Z_]+)=' > "$envf"
  $D run --rm --network "$net" --memory=450m --env-file "$envf" -v "$DIR":/t:ro denoland/deno:alpine-2.1.4 run -A --no-lock /t/sync.mjs "$1" || rc=$?
  rm -f -- "$envf"
  return $rc
}

case "${1:-}" in
  thu)  sync_once thu ;;
  that) sync_once that ;;
  bat)
    B="$HOME/truoc-sync-$(date +%Y%m%d-%H%M%S).sql.gz"
    echo "Dang sao luu..."
    $DB_EXEC pg_dump -U postgres -d postgres -n public < /dev/null | gzip > "$B"
    gzip -t "$B"
    echo "OK sao luu: $B"
    sync_once that | tee -a "$DIR/log.txt"
    { crontab -l 2>/dev/null | grep -vF "$DIR/run.sh" || true; echo "$LINE"; } | crontab -
    echo "DA BAT: tu dong dong bo 15 phut/lan." ;;
  tat)
    { crontab -l 2>/dev/null | grep -vF "$DIR/run.sh" || true; } | crontab -
    echo "DA TAT dong bo tu dong." ;;
  xem)
    if crontab -l 2>/dev/null | grep -qF "$DIR/run.sh"; then echo "Tu dong: DANG BAT"; else echo "Tu dong: DANG TAT"; fi
    tail -n 25 "$DIR/log.txt" 2>/dev/null || echo "Chua co log."
    echo "----- viec can xem (trong 1 gio qua)"
    $PSQL -P pager=off -c "select kind as loai, count(distinct code) as so_ma from public.sheet_sync_issues where last_seen > now() - interval '1 hour' or kind = 'lech' group by 1 order by 2 desc" ;;
  *) echo "Dung: bash run.sh thu | that | bat | tat | xem"; exit 1 ;;
esac
