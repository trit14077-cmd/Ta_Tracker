#!/usr/bin/env bash
# ĐƯỜNG LUI MUỘN: chép dữ liệu từ VM ngược về Supabase (sau khi đã cutover sang VM một thời gian).
# Chạy TRÊN VM (cần docker). Dữ liệu trên Supabase đích sẽ bị GHI ĐÈ bằng dữ liệu VM → dùng đúng lúc, đọc kỹ docs/RUNBOOK_CUTOVER_GCP.md mục 4.
#
# Chuẩn bị (KHÔNG dán vào chat):
#   1. Supabase production đang Pause → bấm Restore project, chờ chạy lại.
#   2. Lấy chuỗi kết nối "Session pooler" (IPv4; VM không chắc có IPv6 nên đừng dùng Direct). Mật khẩu DB: reset trong Supabase nếu quên.
#   3. export TARGET_DB_URL='<chuỗi Session pooler đã điền mật khẩu DB, dạng postgresql://postgres.<ref>... .pooler.supabase.com:5432/postgres>'
#   4. Trong lúc chạy: nhóm NGỪNG nhập liệu trên VM (nên dừng functions: docker compose stop functions).
#
# Dùng:
#   bash scripts/rollback-to-supabase.sh check     # CHỈ ĐỌC cả hai bên: so cấu trúc, số dòng, độ mới. Không sửa gì.
#   bash scripts/rollback-to-supabase.sh apply     # sao lưu đích → ghi đè public + auth.users/identities bằng dữ liệu VM, trong 1 giao dịch
#   bash scripts/rollback-to-supabase.sh files     # đẩy file đính kèm từ VM lên Supabase Storage (cần SB_URL + SB_SERVICE_KEY)
# Sau apply: đổi VITE_SUPABASE_URL ở Cloudflare về URL Supabase, deploy lại; mọi người đăng nhập lại (mật khẩu giữ nguyên).
set -eu
cd "$(dirname "$0")/.."
MODE="${1:-check}"
: "${TARGET_DB_URL:?Chưa đặt TARGET_DB_URL (xem hướng dẫn đầu file)}"
export PGURL="$TARGET_DB_URL"
OUT="${OUT_DIR:-$HOME/rollback-$(date +%Y%m%d-%H%M%S)}"; umask 077; mkdir -p "$OUT"
export LC_ALL=C
IMG=postgres:17
VMSQL() { docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
TGSQL() { docker run --rm -i -e PGURL -v "$OUT":/out "$IMG" sh -c 'exec psql "$PGURL" -v ON_ERROR_STOP=1 -q "$@"' _ "$@"; }

# Bảng cơ bản cần chép: public (trừ bảng đánh dấu migration của VM) + auth.users + auth.identities
SCOPE="((table_schema='public' and table_name<>'_migrations_applied') or (table_schema='auth' and table_name in ('users','identities'))) and table_type='BASE TABLE'"
Q_COLS="select table_schema||'.'||table_name||'.'||column_name from information_schema.columns where (table_schema,table_name) in (select table_schema,table_name from information_schema.tables where $SCOPE) order by 1"
Q_CNT="select table_schema||'.'||table_name||'|'||(xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text from information_schema.tables where $SCOPE order by 1"
Q_TABLES="select table_schema||'.'||table_name from information_schema.tables where $SCOPE order by 1"
Q_LAST="select coalesce(extract(epoch from max(at)),0)::bigint from public.audit_logs"

check() {
  echo "== 1. Kết nối"
  TGSQL -tAc "select 'đích OK, Postgres ' || current_setting('server_version')" || { echo "KHÔNG kết nối được đích (đã Restore project chưa? dùng Session pooler?)"; return 1; }
  VMSQL -tAc "select 'VM OK, Postgres ' || current_setting('server_version')"

  echo "== 2. Cấu trúc (cột của VM phải có đủ trên Supabase)"
  VMSQL -tAc "$Q_COLS" | tr -d '\r' | sort > "$OUT/cols.vm"; TGSQL -tAc "$Q_COLS" | tr -d '\r' | sort > "$OUT/cols.tg"
  comm -23 "$OUT/cols.vm" "$OUT/cols.tg" > "$OUT/cols.vm_only"
  comm -13 "$OUT/cols.vm" "$OUT/cols.tg" > "$OUT/cols.tg_only"
  NBAD=$(wc -l < "$OUT/cols.vm_only")
  echo "   Cột chỉ có ở VM (BLOCK nếu > 0): $NBAD"; head -20 "$OUT/cols.vm_only" | sed 's/^/     /'
  echo "   Cột chỉ có ở Supabase (nhận giá trị mặc định, chỉ để biết): $(wc -l < "$OUT/cols.tg_only")"
  VMSQL -tAc "$Q_TABLES" | tr -d '\r' | sort > "$OUT/tbl.vm"; TGSQL -tAc "$Q_TABLES" | tr -d '\r' | sort > "$OUT/tbl.tg"
  comm -12 "$OUT/tbl.vm" "$OUT/tbl.tg" > "$OUT/tbl.both"
  echo "   Bảng chỉ có ở Supabase (giữ nguyên, KHÔNG bị xóa/ghi đè): $(comm -13 "$OUT/tbl.vm" "$OUT/tbl.tg" | wc -l)"
  echo "   Bảng chỉ có ở VM (sẽ KHÔNG được chép; BLOCK nếu có): $(comm -23 "$OUT/tbl.vm" "$OUT/tbl.tg" | wc -l)"
  comm -23 "$OUT/tbl.vm" "$OUT/tbl.tg" | head -10 | sed 's/^/     /'

  echo "== 3. Số dòng (VM | Supabase) — chỉ in bảng có khác biệt"
  VMSQL -tAc "$Q_CNT" | tr -d '\r' | sort > "$OUT/cnt.vm"; TGSQL -tAc "$Q_CNT" | tr -d '\r' | sort > "$OUT/cnt.tg"
  awk -F'|' 'NR==FNR{a[$1]=$2;next}{b[$1]=$2} END{for(k in a) if(!(k in b)||a[k]!=b[k]) printf "     %-45s VM=%s  Supabase=%s\n",k,a[k],(k in b?b[k]:"(không có)")}' "$OUT/cnt.vm" "$OUT/cnt.tg" | sort | head -40
  echo "   (Chênh lệch là bình thường nếu VM đã nhận dữ liệu mới sau cutover.)"

  echo "== 4. Độ mới (audit_logs): Supabase không được MỚI hơn VM"
  LV=$(VMSQL -tAc "$Q_LAST" | tr -d '\r'); LT=$(TGSQL -tAc "$Q_LAST" | tr -d '\r')
  echo "   VM=$LV  Supabase=$LT (giây epoch)"
  if awk -v t="$LT" -v v="$LV" 'BEGIN{exit !(t>v)}'; then echo "   BLOCK: Supabase có log mới hơn VM → có người đã ghi vào Supabase sau cutover!"; return 1; fi
  [ "$NBAD" = 0 ] || { echo "BLOCK: cấu trúc lệch (xem $OUT/cols.vm_only)"; return 1; }
  [ -z "$(comm -23 "$OUT/tbl.vm" "$OUT/tbl.tg")" ] || { echo "BLOCK: có bảng chỉ có ở VM"; return 1; }
  echo "== KIỂM TRA ĐẠT. Thư mục làm việc: $OUT"
}

apply() {
  check
  REF=$(printf '%s' "$TARGET_DB_URL" | sed -nE 's#^[a-z]+://postgres\.([a-z0-9]+):.*#\1#p')
  [ -n "$REF" ] || REF=$(printf '%s' "$TARGET_DB_URL" | sed -nE 's#.*@db\.([a-z0-9]+)\.supabase\.co.*#\1#p')
  [ -n "$REF" ] || { echo "Không đọc được mã project từ TARGET_DB_URL"; exit 1; }
  echo; echo "SẮP GHI ĐÈ public + auth.users/identities của project Supabase '$REF' bằng dữ liệu hiện tại của VM."
  echo "Production là ksxolswxegukfttsumoq. Gõ lại mã project để xác nhận (hoặc Enter để hủy):"
  read -r ANS; [ "$ANS" = "$REF" ] || { echo "Hủy."; exit 1; }

  echo "== Sao lưu đích trước khi ghi đè → $OUT/supabase-before.dump"
  docker run --rm -e PGURL -v "$OUT":/out "$IMG" sh -c 'exec pg_dump "$PGURL" --format=custom --schema=public --schema=auth -f /out/supabase-before.dump'
  test -s "$OUT/supabase-before.dump"

  echo "== Lấy dữ liệu từ VM (dump 2 lần vì pg_dump bỏ --schema khi có --table)"
  docker compose exec -T db pg_dump -U postgres -d postgres --data-only --no-owner --no-privileges \
    --table=auth.users --table=auth.identities > "$OUT/auth.sql"
  docker compose exec -T db pg_dump -U postgres -d postgres --data-only --no-owner --no-privileges \
    --schema=public --exclude-table=public._migrations_applied > "$OUT/public.sql"
  test -s "$OUT/public.sql" && test -s "$OUT/auth.sql"
  sed -i 's/\r$//' "$OUT/auth.sql" "$OUT/public.sql"

  # Chỉ làm rỗng các bảng public có ở CẢ hai bên (bảng chỉ có ở Supabase được giữ nguyên).
  TRUNC=$(grep '^public\.' "$OUT/tbl.both" | sed -E 's/^public\.(.*)$/public."\1"/' | paste -sd, -)
  {
    echo "begin;"
    echo "truncate table $TRUNC restart identity;"
    echo "delete from auth.identities; delete from auth.users;"
    echo "set local session_replication_role = replica;"
    cat "$OUT/auth.sql" "$OUT/public.sql"
    cat <<'SQL'
do $$ declare r record; begin
  for r in select n.nspname s, c.relname t, a.attname col, pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname) seq
           from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_attribute a on a.attrelid=c.oid
           where n.nspname='public' and c.relkind='r' and a.attnum>0 and not a.attisdropped loop
    if r.seq is not null then
      execute format('select setval(%L, coalesce((select max(%I) from %I.%I),0)+1, false)', r.seq, r.col, r.s, r.t);
    end if;
  end loop;
end $$;
commit;
SQL
  } > "$OUT/apply.sql"
  echo "== Ghi vào Supabase (1 giao dịch: lỗi ở đâu thì không đổi gì)"
  docker run --rm -i -e PGURL "$IMG" sh -c 'exec psql "$PGURL" -v ON_ERROR_STOP=1 -q' < "$OUT/apply.sql"

  echo "== Đối chiếu sau khi ghi (phải KHÔNG còn dòng lệch)"
  TGSQL -tAc "$Q_CNT" | tr -d '\r' | sort > "$OUT/cnt.tg2"
  awk -F'|' 'NR==FNR{a[$1]=$2;next}{b[$1]=$2} END{n=0; for(k in a) if(a[k]!=b[k]){printf "   LỆCH %s VM=%s Supabase=%s\n",k,a[k],b[k]; n++} print (n? "CÒN "n" BẢNG LỆCH — xem lại!" : "KHỚP 100% số dòng")}' "$OUT/cnt.vm" "$OUT/cnt.tg2"
  echo "Xong. Việc kế tiếp: bước 'files', đổi VITE_SUPABASE_URL về Supabase, deploy Cloudflare, báo nhóm đăng nhập lại."
  echo "Bản sao lưu đích: $OUT/supabase-before.dump (hoàn tác = pg_restore --clean). Thư mục $OUT chứa dữ liệu cá nhân → xóa khi chắc chắn ổn: rm -rf $OUT"
}

files() {
  : "${SB_URL:?Cần SB_URL=https://<project>.supabase.co}"; : "${SB_SERVICE_KEY:?Cần SB_SERVICE_KEY (read -rs)}"
  VOL="${STORAGE_VOLUME:-ta-tracker-gcp_storage_data}"; ST="$OUT/storage"; mkdir -p "$ST"
  docker run --rm -v "$VOL":/data:ro -v "$ST":/out alpine sh -c 'cp -a /data/. /out/'
  node scripts/copy-storage-back.mjs "$ST"
}

case "$MODE" in check) check ;; apply) apply ;; files) files ;; *) echo "Dùng: check | apply | files"; exit 2 ;; esac
