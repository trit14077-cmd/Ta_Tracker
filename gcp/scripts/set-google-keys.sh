#!/usr/bin/env bash
# Nhập khóa Google/Gemini vào gcp/.env bằng ô nhập ẩn (không hiện chữ, không vào lịch sử lệnh, không in giá trị).
# Chạy TRÊN VM:  cd NEW/gcp && bash scripts/set-google-keys.sh
# Với mỗi khóa: dán giá trị rồi Enter. Enter để trống = giữ nguyên giá trị đang có (hoặc bỏ qua nếu chưa có).
# Xong sẽ nhắc chạy: docker compose up -d functions
set -eu
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "Chưa có .env (chạy: node scripts/gen-keys.mjs)"; exit 1; }
umask 077
BAK=".env.bak-$(date +%Y%m%d-%H%M%S)"; cp .env "$BAK"; chmod 600 "$BAK"
VARS=(GEMINI_API_KEY GOOGLE_OAUTH_CLIENT_ID GOOGLE_OAUTH_CLIENT_SECRET GOOGLE_OAUTH_REFRESH_TOKEN GOOGLE_DRIVE_ROOT_FOLDER_ID GOOGLE_BACKUP_SHEET_ID BACKUP_SYNC_TOKEN)
[ -z "$(tail -c1 .env)" ] || echo >> .env

has() { grep -q "^$1=." .env; }
set_var() {   # $1 tên, $2 giá trị; thay dòng cũ nếu có, không thì thêm cuối
  local tmp; tmp=$(mktemp ./.env.tmp.XXXXXX); chmod 600 "$tmp"
  grep -v "^$1=" .env > "$tmp" || true
  printf '%s=%s\n' "$1" "$2" >> "$tmp"
  mv "$tmp" .env
}

echo "Dán từng khóa rồi Enter (không thấy chữ hiện ra là bình thường). Enter trống = giữ nguyên/bỏ qua."
for k in "${VARS[@]}"; do
  cur="chưa có"; has "$k" && cur="đã có"
  printf '%s [%s]: ' "$k" "$cur" >&2
  IFS= read -rs v || v=""; echo >&2
  v=${v%$'\r'}
  [ -n "$v" ] || { echo "  → giữ nguyên" >&2; continue; }
  if [[ "$v" =~ [[:space:]\"\'\$\#\] ]]; then
    echo "  → BỎ QUA: giá trị có khoảng trắng hoặc ký tự đặc biệt (\" ' \$ # \) mà compose không đọc đúng. Kiểm tra lại có dán thừa không." >&2; continue
  fi
  set_var "$k" "$v"; echo "  → đã lưu (${#v} ký tự)" >&2
done

echo
echo "Tình trạng sau khi nhập (chỉ cho biết có/chưa, không in giá trị):"
for k in "${VARS[@]}"; do has "$k" && echo "  có    $k" || echo "  CHƯA  $k"; done
echo "Bản sao lưu .env trước khi sửa: $BAK (chứa khóa; xóa khi đã chắc ổn: rm $BAK)"
echo "Bước tiếp: docker compose up -d functions"
