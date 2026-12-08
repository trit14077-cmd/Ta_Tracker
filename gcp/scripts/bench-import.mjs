// Đo records-import với lô lớn bằng dữ liệu GIẢ (mã BENCH…, SĐT ngẫu nhiên). Cuối cùng rollback lô để dọn.
// Dùng: node scripts/bench-import.mjs [tổng_dòng=9500] [kích_thước_chunk=1500]
import { readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n').filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const B = env.API_EXTERNAL_URL, ANON = env.ANON_KEY;
const TOTAL = Number(process.argv[2] ?? 9500), CHUNK = Math.min(Number(process.argv[3] ?? 1500), 1500);
const cwd = new URL('..', import.meta.url);
const post = async (path, token, body) => { const t0 = performance.now(); const r = await fetch(B + path, { method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => null); return { s: r.status, j, ms: performance.now() - t0 }; };
const login = async (e, p) => (await (await fetch(B + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: ANON, 'content-type': 'application/json' }, body: JSON.stringify({ email: e, password: p }) })).json()).access_token;
const adm = await login('e2e_admin@ta.supra.internal', 'E2e-Admin-Pass-1');
if (!adm) { console.error('Chưa có e2e_admin: chạy node scripts/e2e.mjs trước.'); process.exit(1); }

// lấy mẫu RAM/CPU liên tục
const peak = {}; let sampling = true;
const sample = () => new Promise((res) => execFile('docker', ['stats', '--no-stream', '--format', '{{.Name}}|{{.MemUsage}}|{{.CPUPerc}}'], { cwd, encoding: 'utf8' }, (_e, out) => {
  for (const l of (out ?? '').trim().split('\n')) {
    const [n, m, c] = l.split('|'); if (!n) continue;
    const mb = parseFloat(m) * (m.includes('GiB') ? 1024 : 1), cpu = parseFloat(c);
    const k = n.replace('ta-tracker-gcp-', '').replace('-1', '');
    peak[k] ??= { mem: 0, cpu: 0 }; peak[k].mem = Math.max(peak[k].mem, mb); peak[k].cpu = Math.max(peak[k].cpu, cpu);
  }
  res();
}));
const loop = (async () => { while (sampling) await sample(); })();

const tag = Date.now().toString().slice(-6), pics = ['TA1-Phat', 'TA2-Hien', 'TA3-Thang'];
const mk = (i) => ({
  candidate_code: `BENCH${tag}${String(i).padStart(6, '0')}`, full_name: `Bench Ứng viên ${i}`,
  phone: '09' + String(10000000 + ((i * 7919 + Number(tag)) % 89999999)).padStart(8, '0'),
  pic: pics[i % 3], position: 'Nhân viên Kho', site: 'DC Hưng Yên', sub_source: 'Facebook Ads',
  gender: i % 2 ? 'Nam' : 'Nữ', birth: `${1 + (i % 28)}/0${1 + (i % 9)}/${1985 + (i % 20)}`, region: 'Miền Bắc', location: 'Hưng Yên',
});
const t0 = performance.now(); let batch = null, imported = 0, rejectedN = 0, firstRej = null; const times = [];
for (let off = 0; off < TOTAL; off += CHUNK) {
  const n = Math.min(CHUNK, TOTAL - off), rows = Array.from({ length: n }, (_, k) => mk(off + k));
  const r = await post('/functions/v1/records-import', adm, { op: 'chunk', batch_id: batch, file_name: `bench-${tag}.xlsx`, rows, meta: rows.map((_, k) => ({ sheet: 'Bench', rowNumber: off + k + 2 })) });
  if (r.s !== 200) { console.log(`chunk @${off}: HTTP ${r.s} ${JSON.stringify(r.j).slice(0, 200)}`); break; }
  batch = r.j.batch_id; imported += r.j.imported; rejectedN += r.j.rejected.length; firstRej ??= r.j.rejected[0]; times.push(r.ms);
  console.log(`chunk ${times.length}: ${n} dòng → nhập ${r.j.imported}, từ chối ${r.j.rejected.length}, ${(r.ms / 1000).toFixed(1)}s`);
}
const total = performance.now() - t0;
if (batch) await post('/functions/v1/records-import', adm, { op: 'finish', batch_id: batch, file_name: `bench-${tag}.xlsx`, imported, invalid: 0, duplicates: 0, rejected: rejectedN });
console.log(`\nTổng: ${imported}/${TOTAL} dòng, ${(total / 1000).toFixed(1)}s (${(imported / (total / 1000)).toFixed(0)} dòng/s); chunk chậm nhất ${times.length ? (Math.max(...times) / 1000).toFixed(1) : '-'}s`);
if (firstRej) console.log('Dòng bị từ chối đầu tiên:', JSON.stringify(firstRej).slice(0, 250));
if (batch) { const rb = await post('/functions/v1/records-import', adm, { op: 'rollback', batch_id: batch, dry_run: false }); console.log('Rollback dọn lô:', rb.s, JSON.stringify(rb.j).slice(0, 150)); }
sampling = false; await loop;
console.log('\nĐỉnh RAM/CPU (MB, %):');
for (const [k, v] of Object.entries(peak)) console.log(`  ${k.padEnd(10)} ${v.mem.toFixed(0).padStart(5)} MB  ${v.cpu.toFixed(0).padStart(4)}%`);
