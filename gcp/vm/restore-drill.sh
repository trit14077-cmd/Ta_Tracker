#!/usr/bin/env bash
# Thử khôi phục bản backup vào DB tạm `restore_drill` (KHÔNG đụng DB chính) và đếm dòng để đối chiếu.
# Dùng: bash gcp/vm/restore-drill.sh /var/backups/ta-tracker/db-YYYYMMDD-HHMMSS.dump
set -eu
cd "$(dirname "$0")/.."
F="${1:?Cần đường dẫn file .dump}"
P="docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists restore_drill with (force)" -c "create database restore_drill"
docker compose exec -T db pg_restore -U postgres -d restore_drill --no-owner < "$F" 2>/tmp/restore.err || true
echo "Cảnh báo/lỗi khi restore: $(grep -c . /tmp/restore.err) dòng (xem /tmp/restore.err)"
for DB in postgres restore_drill; do
  echo "== $DB"
  $P -d "$DB" -tAc "select 'auth.users', count(*) from auth.users union all select 'recruitment_records', count(*) from public.recruitment_records union all select 'profiles', count(*) from public.profiles union all select 'audit_logs', count(*) from public.audit_logs"
done
$P -d postgres -c "drop database restore_drill with (force)"
echo "Hai khối số trên phải giống nhau (nếu backup mới nhất)."
