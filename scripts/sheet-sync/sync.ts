/* eslint-disable @typescript-eslint/no-explicit-any -- dữ liệu Sheet/seed không có kiểu, giống script bơm 17/12 */
// Chạy trên VM (Deno, đã bundle): đọc tab Master của Google Sheet -> RPC sheet_sync_apply.
//   sync.mjs thu   : xem trước, không ghi gì
//   sync.mjs that  : ghi thật (tự dừng nếu số thay đổi lớn bất thường)
//   sync.mjs force : ghi thật, bỏ qua ngưỡng bất thường
import process from 'node:process';
import { parseSheet } from '../migrate/masterEtl.ts';
import { buildItems, indexRows, rowHash, type Item } from './core.ts';
import { collectCv, readCvSheets } from './cv.ts';
import { parseWd, readWd } from './wd.ts';

const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error(`Thiếu biến ${k}`); return v; };
const mode = process.argv[2];
if (!['thu', 'that', 'force'].includes(mode)) throw new Error('Dùng: thu | that | force');
const SHEET_ID = process.env.SYNC_SHEET_ID || '13SBX6UAwrlxkTim05lyDBFMafHB_IUi7Br0D4JHbfAo';
const TAB = 'Master';
const MAX_NEW = 300, MAX_CELLS = 3000, MAX_CV = 500, CHUNK = 300;

const api = env('SUPABASE_URL') + '/rest/v1';
const key = env('SUPABASE_SERVICE_ROLE_KEY');
const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
const now = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');

async function googleToken(): Promise<string> {
  const tr = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: env('GOOGLE_OAUTH_CLIENT_ID'), client_secret: env('GOOGLE_OAUTH_CLIENT_SECRET'), refresh_token: env('GOOGLE_OAUTH_REFRESH_TOKEN'), grant_type: 'refresh_token' }),
  });
  const t: any = await tr.json();
  if (!t.access_token) throw new Error(`Google từ chối token: ${t.error}`);
  return t.access_token;
}

async function readMaster(): Promise<unknown[][]> {
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${TAB}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`,
    { headers: { Authorization: `Bearer ${await googleToken()}` } });
  if (!r.ok) throw new Error(`Không đọc được Sheet: HTTP ${r.status}`);
  return ((await r.json()) as any).values ?? [];
}

async function loadHashes(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  let last = '';
  for (;;) {
    const q = new URLSearchParams({ select: 'code,hash', order: 'code.asc', limit: '1000' });
    if (last) q.set('code', `gt.${last}`);
    const r = await fetch(`${api}/sheet_sync_state?${q}`, { headers });
    if (!r.ok) throw new Error(`Không đọc được sheet_sync_state: HTTP ${r.status} ${await r.text()}`);
    const rows: { code: string; hash: string }[] = await r.json();
    if (!rows.length) return out;
    for (const x of rows) out.set(x.code, x.hash);
    last = rows[rows.length - 1].code;
  }
}

async function apply(items: Item[], dry: boolean) {
  const sum = { new: 0, cells: 0, kept: 0, fields: {} as Record<string, number>, issues: {} as Record<string, number> };
  for (let i = 0; i < items.length; i += CHUNK) {
    const r = await fetch(`${api}/rpc/sheet_sync_apply`, { method: 'POST', headers, body: JSON.stringify({ p_items: items.slice(i, i + CHUNK), p_dry: dry }) });
    if (!r.ok) throw new Error(`sheet_sync_apply lỗi: HTTP ${r.status} ${(await r.text()).slice(0, 500)}`);
    const x: any = await r.json();
    sum.new += x.new; sum.cells += x.cells; sum.kept += x.kept;
    for (const g of ['fields', 'issues'] as const) for (const [k, n] of Object.entries(x[g])) sum[g][k] = (sum[g][k] ?? 0) + (n as number);
  }
  return sum;
}

const ISSUE: Record<string, string> = {
  loi: 'dong loi, cho TA sua', lech: 'o web va Sheet cung sua (giu web)', trung_ma: 'ma trung voi ho so tao tren web',
  doi_nguoi: 'ma doi sang nguoi khac (khong dung)', mat_tren_web: 'da xoa tren web',
};

// Lỗi ở bước link CV không được làm hỏng đồng bộ chính.
async function syncCv() {
  try {
    const { items, perTab } = collectCv(await readCvSheets(SHEET_ID, await googleToken()));
    const call = async (dry: boolean): Promise<number> => {
      const r = await fetch(`${api}/rpc/sheet_sync_cv`, { method: 'POST', headers, body: JSON.stringify({ p_items: items, p_dry: dry }) });
      if (!r.ok) throw new Error(`sheet_sync_cv lỗi: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
      return ((await r.json()) as any).filled;
    };
    let n = await call(true);
    console.log('link CV doc duoc: ' + Object.entries(perTab).map(([k, x]) => `${k} ${x}`).join(', '));
    if (mode === 'that' && n > MAX_CV) { console.log(`  DUNG link CV: ${n} ho so, nhieu bat thuong, chua dien`); return; }
    if (mode !== 'thu') n = await call(false);
    console.log(`link CV ${mode === 'thu' ? 'se dien' : 'da dien'}: ${n}`);
  } catch (e) {
    console.log('  LOI link CV (dong bo chinh khong bi anh huong): ' + (e as Error).message);
  }
}

// Lỗi ở bước Follow WD cũng không được làm hỏng đồng bộ chính.
async function syncWd() {
  try {
    const { items, unknownSteps } = parseWd(await readWd(SHEET_ID, await googleToken()));
    const r = await fetch(`${api}/rpc/sheet_sync_wd`, { method: 'POST', headers, body: JSON.stringify({ p_items: items, p_dry: mode === 'thu' }) });
    if (!r.ok) throw new Error(`sheet_sync_wd lỗi: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
    const x: any = await r.json();
    const will = mode === 'thu' ? 'se' : 'da';
    console.log(`Follow WD: ${items.length} nguoi ben Sheet, khop web ${x.matched}`);
    console.log(`  ${will} tick checklist: ${x.ticks} nguoi | ${will} dien: ${x.cells} o`);
    const list = (label: string, a: string[]) => { if (a.length) console.log(`  ${label}: ${a.length} (MNV ${a.slice(0, 12).join(', ')}${a.length > 12 ? '...' : ''})`); };
    list('giu nguyen theo web', x.kept);
    list('khong thay tren web (MNV hoac ten khong khop)', x.missing);
    list('NGHI LECH DONG, bo qua', x.shifted);
    if (unknownSteps.length) console.log('  buoc la, khong tick rieng: ' + unknownSteps.join(' ; '));
    if (mode === 'thu') for (const it of items.filter((i) => i.steps.some((s) => s.status === 'In-Progress')).slice(0, 5)) {
      console.log(`  vi du: MNV ${it.emp} (dong ${it.row}) -> ${it.steps.map((s) => `${s.key} ${s.status}${s.pending ? ', cho ' + s.pending : ''}`).join('; ')}`);
    }
  } catch (e) {
    console.log('  LOI Follow WD (dong bo chinh khong bi anh huong): ' + (e as Error).message);
  }
}

const parsed = parseSheet(TAB, await readMaster());
if (!parsed.info) throw new Error('Không nhận ra dòng tiêu đề của tab Master.');
const hashes = await loadHashes();
if (!hashes.size) throw new Error('sheet_sync_state đang rỗng: chưa nạp mốc 17/12, không chạy.');
const byCode = indexRows(parsed.rows);
if (byCode.size < hashes.size * 0.9) throw new Error(`Master chỉ có ${byCode.size} mã, mốc có ${hashes.size}. Nghi Sheet bị xóa/lọc, không chạy.`);

const picked = [...byCode].filter(([c, r]) => hashes.get(c) !== rowHash(r)).map(([, r]) => r);
const items = picked.length ? buildItems(parsed.rows, picked) : [];
const plan = await apply(items, true);

const show = (title: string, s: typeof plan) => {
  console.log(`===== ${now()}  ${title} =====`);
  console.log(`ma trong Master: ${byCode.size} | dong can xem: ${items.length}`);
  console.log(`ung vien moi: ${s.new} | o cap nhat: ${s.cells}`);
  for (const [k, n] of Object.entries(s.issues)) console.log(`  ${ISSUE[k] ?? k}: ${n}`);
  const top = Object.entries(s.fields).sort((a, b) => b[1] - a[1]).slice(0, 15);
  if (top.length) console.log('  cot doi nhieu nhat: ' + top.map(([k, n]) => `${k} ${n}`).join(', '));
};

if (mode === 'thu') { show('XEM TRUOC (chua ghi gi)', plan); }
else if (mode === 'that' && (plan.new > MAX_NEW || plan.cells > MAX_CELLS)) {
  show('DUNG: thay doi lon bat thuong, chua ghi gi', plan);
  process.exit(2);
} else show('DA DONG BO', await apply(items, false));
await syncCv();
await syncWd();
