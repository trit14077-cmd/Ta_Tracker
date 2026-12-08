#!/usr/bin/env bash
# Dựng stack và áp migration. Dùng: bash scripts/up.sh [--continue]
set -u
cd "$(dirname "$0")/.."
CONT=0; [ "${1:-}" = "--continue" ] && CONT=1
[ -f .env ] || node scripts/gen-keys.mjs
bash scripts/add-db-urls.sh >/dev/null
set -a; . ./.env; set +a
DC="docker compose"
PSQL="$DC exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q"

$DC up -d db
until $DC exec -T db pg_isready -U postgres >/dev/null 2>&1; do sleep 2; done
# initdb chạy xong 2 lần khởi động (init rồi restart thật); chờ role tồn tại
until $PSQL -tAc "select 1 from pg_roles where rolname='authenticator'" 2>/dev/null | grep -q 1; do sleep 2; done

$PSQL -c "alter role authenticator password '$AUTHENTICATOR_PASSWORD'; alter role supabase_auth_admin password '$AUTH_ADMIN_PASSWORD';"
$DC up -d auth
echo "Chờ GoTrue tạo auth.users..."
for i in $(seq 1 60); do
  $PSQL -tAc "select to_regclass('auth.users')" 2>/dev/null | grep -q users && break; sleep 2
done
$PSQL -tAc "select to_regclass('auth.users')" | grep -q users || { echo "GoTrue không tạo được auth.users"; $DC logs auth | tail -20; exit 1; }

$DC exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q < scripts/auth_compat.sql || exit 1
mkdir -p logs; : > logs/migrate_fail.txt
$PSQL -c "create table if not exists public._migrations_applied(name text primary key, at timestamptz default now())"
for f in ../supabase/migrations/*.sql; do
  n=$(basename "$f")
  $PSQL -tAc "select 1 from public._migrations_applied where name='$n'" | grep -q 1 && continue
  if $DC exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q -1 < "$f" > "logs/$n.log" 2>&1; then
    $PSQL -c "insert into public._migrations_applied(name) values ('$n')"; echo "OK   $n"
  else
    echo "FAIL $n" | tee -a logs/migrate_fail.txt; head -3 "logs/$n.log"
    [ $CONT = 1 ] || exit 1
  fi
done
$DC exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q < sql/storage_authz.sql
$DC up -d rest caddy functions
echo "Xong. Lỗi migration: $(wc -l < logs/migrate_fail.txt)"
