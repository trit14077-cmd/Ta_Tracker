#!/usr/bin/env bash
# Thêm AUTH_DB_URL và REST_DB_URL vào .env từ mật khẩu có sẵn (compose đọc chuỗi kết nối từ .env, không ghi mật khẩu trong file compose).
# Chạy lại nhiều lần được (đã có thì bỏ qua). Không in giá trị ra màn hình. Chạy TRƯỚC mọi lệnh docker compose sau khi cập nhật code.
set -eu
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "Chưa có .env (chạy: node scripts/gen-keys.mjs)"; exit 1; }
set -a; . ./.env; set +a
: "${AUTH_ADMIN_PASSWORD:?thiếu AUTH_ADMIN_PASSWORD trong .env}" "${AUTHENTICATOR_PASSWORD:?thiếu AUTHENTICATOR_PASSWORD trong .env}"
[ -z "$(tail -c1 .env)" ] || echo >> .env     # bảo đảm dòng cuối có xuống dòng
add() { grep -q "^$1=" .env && echo "  $1: đã có" || { printf '%s=%s\n' "$1" "$2" >> .env; echo "  $1: đã thêm"; }; }
add AUTH_DB_URL "$(printf 'postgres://supabase_auth_admin:%s@db:5432/postgres?search_path=auth' "$AUTH_ADMIN_PASSWORD")"
add REST_DB_URL "$(printf 'postgres://authenticator:%s@db:5432/postgres' "$AUTHENTICATOR_PASSWORD")"
