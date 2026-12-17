// Chạy trên máy: dựng mốc "web đang bằng Sheet nào" sau đợt bơm 17/12 -> etl-out/bom-1712/sync-moc.sql (có PII, gitignored).
//   npx tsx scripts/sheet-sync/seed.ts
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseSheet } from '../migrate/masterEtl.ts';
import { buildItems, indexRows } from './core.ts';

const XLSX = createRequire(import.meta.url)('xlsx');
const load = (path: string) => {
  const wb = XLSX.read(readFileSync(path), { dense: true, raw: true, sheets: ['Master'] });
  return parseSheet('Master', XLSX.utils.sheet_to_json(wb.Sheets.Master, { header: 1, raw: true, defval: '' }) as unknown[][]).rows;
};
const cur = load('D:/Ta_Tracker-main/Recruiment_The Supra (1).xlsx');
const old = load('D:/Ta_Tracker-main/Master.xlsx');
const web = new Set(readFileSync('C:/Users/ASUS/Downloads/ma-web-1712.csv', 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split(',')[0]));

const B = indexRows(cur), A = indexRows(old);
const now = buildItems(cur, [...B.values()]);
const before = new Map(buildItems(old, [...A.values()]).map((i) => [i.code, i]));

const state: { code: string; vals: Record<string, unknown> }[] = [];
let inserted = 0, existing = 0, waiting = 0;
for (const it of now) {
  if (!web.has(it.code)) {
    if (it.reject) { waiting++; continue; }   // chưa lên web -> không có mốc, sửa xong sẽ được thêm mới
    inserted++;
    state.push({ code: it.code, vals: it.vals });
  } else {
    existing++;
    const vals = { ...it.vals };
    const o = before.get(it.code);
    for (const f of it.bad) { // ô lỗi không được bơm -> web vẫn đang giữ giá trị của Sheet bản 17/11
      if (o && f in o.vals) vals[f] = o.vals[f]; else delete vals[f];
    }
    state.push({ code: it.code, vals });
  }
}

const lines = ['begin;'];
for (let i = 0; i < state.length; i += 500) {
  const j = JSON.stringify(state.slice(i, i + 500));
  if (j.includes('$mocjson$')) throw new Error('delimiter clash');
  lines.push(`insert into public.sheet_sync_state (code, vals) select x->>'code', x->'vals' from jsonb_array_elements($mocjson$${j}$mocjson$::jsonb) x on conflict (code) do nothing;`);
}
lines.push('commit;', "select count(*) as so_ma_trong_moc from public.sheet_sync_state;");
writeFileSync('D:/Ta_Tracker-main/NEW/etl-out/bom-1712/sync-moc.sql', lines.join('\n') + '\n');
console.log({ existing, inserted, waiting, state: state.length });
