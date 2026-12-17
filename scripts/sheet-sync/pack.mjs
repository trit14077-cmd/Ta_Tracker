// Gói file cài cho VM -> etl-out/bom-1712/cai-sync.sh (chứa mốc có PII: gitignored, xóa trên VM sau khi cài).
//   npx tsx scripts/sheet-sync/seed.ts  &&  node scripts/sheet-sync/pack.mjs
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const root = new URL('../../', import.meta.url);
const path = (p) => new URL(p, root);
const out = 'etl-out/bom-1712';
execFileSync(process.execPath, ['node_modules/tsx/node_modules/esbuild/bin/esbuild', 'scripts/sheet-sync/sync.ts',
  '--bundle', '--format=esm', '--platform=node', `--outfile=${out}/sync.mjs`, '--log-level=warning'], { cwd: root, stdio: 'inherit' });

const b64 = (p) => gzipSync(Buffer.from(readFileSync(path(p), 'utf8').replace(/\r/g, ''), 'utf8'), { level: 9 }).toString('base64').replace(/(.{120})/g, '$1\n');
const part = (name, p) => `unpack_${name}() { base64 -d <<'PAYLOAD_${name}' | gunzip\n${b64(p)}\nPAYLOAD_${name}\n}\n`;

const sh = `#!/usr/bin/env bash
# Cài đồng bộ Master -> web rồi chạy XEM TRƯỚC. Chưa bật tự động, chưa sửa hồ sơ nào.
set -euo pipefail
${part('migration', 'supabase/migrations/0089_sheet_sync.sql')}
${part('moc', `${out}/sync-moc.sql`)}
${part('sync', `${out}/sync.mjs`)}
${part('run', 'scripts/sheet-sync/run.sh')}
D="docker"; $D ps >/dev/null 2>&1 || D="sudo docker"
GCP="$HOME/Ta_Tracker/NEW/gcp"
DB_EXEC="\${DB_EXEC:-$D compose --project-directory $GCP -f $GCP/docker-compose.yml exec -T db}"
export DB_EXEC
PSQL="$DB_EXEC psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q"

if [ "$($PSQL -tAc "select to_regclass('public.sheet_sync_state') is not null" < /dev/null)" = "t" ]; then
  echo "1/3 bang dong bo: da co"
else
  unpack_migration | $PSQL -1
  $PSQL -c "insert into public._migrations_applied(name) values ('0089_sheet_sync.sql') on conflict do nothing" < /dev/null || true
  $PSQL -c "notify pgrst, 'reload schema'" < /dev/null
  echo "1/3 bang dong bo: da tao"
  sleep 4
fi
n=$($PSQL -tAc "select count(*) from public.sheet_sync_state" < /dev/null)
if [ "$n" = "0" ]; then
  unpack_moc | $PSQL > /dev/null
  n=$($PSQL -tAc "select count(*) from public.sheet_sync_state" < /dev/null)
fi
echo "2/3 moc 17/12: $n ma"
mkdir -p "$HOME/sheet-sync"
unpack_sync > "$HOME/sheet-sync/sync.mjs"
unpack_run > "$HOME/sheet-sync/run.sh"
echo "3/3 xem truoc (doc Google Sheet that, khoang 1 phut)..."
bash "$HOME/sheet-sync/run.sh" thu
echo "CAI XONG. Chua bat tu dong. Chup man hinh gui lai."
`;
writeFileSync(path(`${out}/cai-sync.sh`), sh.replace(/\r/g, ''));
console.log(`da ghi ${out}/cai-sync.sh (${Math.round(sh.length / 1024)} KB)`);
