#!/usr/bin/env bash
# Chạy toàn bộ supabase/tests/*_test.sql trên bản sao DB (ci_test) của stack local.
# Dùng: bash scripts/run-tests.sh
set -u
export MSYS_NO_PATHCONV=1  # Git Bash trên Windows không được đổi /work thành C:/...
cd "$(dirname "$0")/.."
DC="docker compose -f docker-compose.yml -f docker-compose.test.yml"
$DC up -d db >/dev/null 2>&1; sleep 3
P="$DC exec -T db psql -U postgres"
$P -d postgres -q -c "drop database if exists ci_test with (force)" -c "create database ci_test" || exit 1
$DC exec -T db pg_dump -U postgres -d postgres | $P -d ci_test -q -v ON_ERROR_STOP=0 >/dev/null 2>logs/clone.err
mkdir -p logs/tests; pass=0; fail=0; : > logs/tests/_failed.txt
for f in ../supabase/tests/*_test.sql; do
  case "$f" in *perf_test*) continue;; esac  # perf_test cần perf_seed, chạy riêng
  n=$(basename "$f" .sql)
  if $DC exec -T -w /work db psql -U postgres -d ci_test -v ON_ERROR_STOP=1 -f "supabase/tests/$n.sql" > "logs/tests/$n.log" 2>&1; then pass=$((pass+1)); else fail=$((fail+1)); echo "$n" >> logs/tests/_failed.txt; fi
done
echo "PASS=$pass FAIL=$fail"; cat logs/tests/_failed.txt
