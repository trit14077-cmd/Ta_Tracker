#!/usr/bin/env bash
# Nạp dump DỮ LIỆU (data-only) của Supabase vào DB local: bảng public + auth.users + auth.identities (giữ nguyên hash bcrypt).
# Lấy dump (không cần cài pg_dump, dùng Docker; thay <CHUỖI KẾT NỐI> bằng Session pooler/Direct của project, KHÔNG dán vào chat):
# LƯU Ý: pg_dump bỏ qua --schema khi có --table, nên phải dump 2 lần rồi ghép (bản cũ chỉ ra ~2KB, thiếu bảng public):
#   docker run --rm -v "$PWD:/out" postgres:17 pg_dump "<CHUỖI KẾT NỐI>" --data-only --no-owner --no-privileges \
#     --table=auth.users --table=auth.identities -f /out/auth.sql
#   docker run --rm -v "$PWD:/out" postgres:17 pg_dump "<CHUỖI KẾT NỐI>" --data-only --no-owner --no-privileges \
#     --schema=public --exclude-table=public._migrations_applied -f /out/public.sql
#   cat auth.sql public.sql > dump.sql
# Nếu mạng chặn cổng 5432 thì chạy các lệnh trên ngay trên VM.
# Chạy:  bash scripts/restore-data.sh dump.sql
# Cảnh báo: XÓA toàn bộ dữ liệu public + auth.users hiện có trong DB local trước khi nạp.
set -eu
cd "$(dirname "$0")/.."
F="${1:?Cần đường dẫn file dump.sql}"
[ -f "$F" ] || { echo "Không thấy $F"; exit 1; }
P="docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q"
echo "Xóa dữ liệu cũ (local)..."
$P <<'SQL'
do $$ declare t text; begin
  for t in select quote_ident(tablename) from pg_tables where schemaname='public' and tablename <> '_migrations_applied' loop
    execute 'truncate table public.' || t || ' restart identity cascade';
  end loop;
end $$;
truncate auth.identities, auth.users cascade;
SQL
echo "Nạp dump..."
{ echo "set session_replication_role = replica;"; cat "$F"; echo "set session_replication_role = default;"; } | $P
echo "Đồng bộ lại sequence..."
$P <<'SQL'
do $$ declare r record; begin
  for r in select n.nspname s, c.relname t, a.attname col, pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname) seq
           from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_attribute a on a.attrelid=c.oid
           where n.nspname='public' and c.relkind='r' and a.attnum>0 and not a.attisdropped loop
    if r.seq is not null then
      execute format('select setval(%L, coalesce((select max(%I) from %I.%I),0)+1, false)', r.seq, r.col, r.s, r.t);
    end if;
  end loop;
end $$;
SQL
echo "Xong. Đối chiếu số dòng:"
$P -c "select 'auth.users' t, count(*) from auth.users union all select 'recruitment_records', count(*) from public.recruitment_records union all select 'profiles', count(*) from public.profiles union all select 'audit_logs', count(*) from public.audit_logs"
