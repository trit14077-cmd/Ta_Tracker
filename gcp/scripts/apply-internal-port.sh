#!/usr/bin/env bash
# Sửa lỗi functions không gọi được auth/rest trên VM (Caddy không nghe :8000 khi dùng tên miền).
# Thêm cổng NỘI BỘ :8001 vào Caddyfile, trỏ SUPABASE_URL của functions vào đó.
# Chạy TRÊN VM:  bash apply-internal-port.sh
# Tự sao lưu, tự kiểm tra Caddyfile trước khi áp, tự khôi phục nếu lỗi. Không đọc/in khóa.
set -u
DIR="${GCP_DIR:-$HOME/Ta_Tracker/NEW/gcp}"
cd "$DIR" || { echo "KHÔNG thấy thư mục $DIR"; exit 1; }
TS=$(date +%Y%m%d-%H%M%S)
cp Caddyfile "Caddyfile.bak-$TS"; cp docker-compose.yml "docker-compose.yml.bak-$TS"
echo "== 1. Đã sao lưu: Caddyfile.bak-$TS, docker-compose.yml.bak-$TS"

restore() {
  echo "!! LỖI → khôi phục bản cũ"
  cp "Caddyfile.bak-$TS" Caddyfile; cp "docker-compose.yml.bak-$TS" docker-compose.yml
  docker compose up -d functions >/dev/null 2>&1; docker compose restart caddy >/dev/null 2>&1
  echo "Đã khôi phục. Chụp màn hình dòng lỗi phía trên gửi Claude."
  exit 1
}

cat > Caddyfile.new <<'CADDYEOF'
# Cổng :8001 chỉ dùng NỘI BỘ giữa các container; không publish ra ngoài.
# Cần vì trên VM CADDY_SITE là tên miền nên Caddy không nghe :8000.
(api_routes) {
  encode gzip
  handle_path /rest/v1/* {
    reverse_proxy rest:3000
  }
  handle_path /auth/v1/* {
    @preflight method OPTIONS
    handle @preflight {
      header Access-Control-Allow-Origin "{$SITE_URL}"
      header Access-Control-Allow-Methods "GET, POST, PUT, PATCH, DELETE, OPTIONS"
      header Access-Control-Allow-Headers "authorization, apikey, content-type, x-client-info, x-supabase-api-version"
      header Access-Control-Max-Age "86400"
      header Vary Origin
      respond 204
    }
    header Access-Control-Allow-Origin "{$SITE_URL}"
    header Vary Origin
    reverse_proxy auth:9999 {
      header_down -Access-Control-Allow-Origin
    }
  }
  handle /functions/v1/* {
    reverse_proxy functions:9000
  }
  respond "ta-tracker api" 200
}

{$CADDY_SITE::8000} {
  import api_routes
}

http://:8001 {
  import api_routes
}
CADDYEOF

echo "== 2. Kiểm tra Caddyfile mới (chưa áp)"
OUTV=$(docker run --rm -v "$PWD/Caddyfile.new:/etc/caddy/Caddyfile:ro" -e SITE_URL=https://x.example -e CADDY_SITE=api.example.com caddy:2 caddy validate --config /etc/caddy/Caddyfile 2>&1 | tail -3)
echo "$OUTV"
echo "$OUTV" | grep -q "Valid configuration" || { echo "!! Caddyfile mới KHÔNG hợp lệ, chưa đổi gì."; rm -f Caddyfile.new; exit 1; }
mv Caddyfile.new Caddyfile

echo "== 3. Đổi SUPABASE_URL của functions sang :8001"
sed -i 's#SUPABASE_URL: http://caddy:8000#SUPABASE_URL: http://caddy:8001#' docker-compose.yml
grep -n 'SUPABASE_URL: http' docker-compose.yml
grep -q 'SUPABASE_URL: http://caddy:8001' docker-compose.yml || { echo "!! Không đổi được compose"; restore; }
docker compose config -q || { echo "!! compose không hợp lệ"; restore; }

echo "== 4. Áp dụng (trang gcp-test gián đoạn vài giây)"
docker compose up -d functions || restore
docker compose restart caddy || restore
sleep 8
docker compose ps --format '{{.Name}}  {{.Status}}'

echo "== 5. Kiểm tra functions gọi được auth qua cổng nội bộ"
R=$(docker compose exec -T functions deno eval "const r=await fetch('http://caddy:8001/auth/v1/health');console.log(r.status)" 2>&1 | tail -1)
echo "   /auth/v1/health → HTTP $R (mong đợi 200)"
[ "$R" = "200" ] || { echo "!! functions vẫn không gọi được auth"; restore; }
echo "XONG. Chạy lại bài thử check-google-fns.mjs từ PowerShell."
