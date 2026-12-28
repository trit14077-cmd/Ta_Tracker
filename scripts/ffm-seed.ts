// Tạo file SQL nạp tab FFM của một năm từ file Excel (bố cục FFM_2027), và so công thức của app với số Excel đã tính.
//   npx tsx scripts/ffm-seed.ts <file.xlsx> <năm> <file.sql>
// Chỉ đọc sheet "FFM"; không đụng các sheet có tên nhân viên. File SQL thay toàn bộ dòng của năm đó, chạy sau migration 0115.
import { readFileSync, writeFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import { parseFfmTable } from '../shared/ffm.ts';
import { recalcPatch } from '../shared/ffmEdit.ts';

const [file, yearArg, out] = process.argv.slice(2);
const year = Number(yearArg);
if (!file || !out || !(year >= 2000 && year <= 2100)) throw new Error('Dùng: npx tsx scripts/ffm-seed.ts <file.xlsx> <năm> <file.sql>');

const ws = XLSX.read(readFileSync(file), { sheets: 'FFM' }).Sheets.FFM;
const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: '' }).map((r) => r.map((c) => String(c ?? '').normalize('NFC')));
const positions = parseFfmTable(rows);
if (!positions.length) throw new Error('Không đọc được vị trí nào.');

// Cột "Thuyên chuyển" không lưu: app ghi từng ca ở bảng ffm_transfers. Có số thì dừng để khỏi mất.
(rows[2] ?? []).forEach((h, c) => {
  if (/^Thuyên chuyển/.test(h) && rows.slice(3).some((r) => Number(r[c]))) throw new Error(`Cột "${h}" có số: cần ghi thành ca thuyên chuyển trên app trước.`);
});

let checked = 0;
const wrong: string[] = [];
for (const p of positions) {
  for (const [w, v] of Object.entries(p.weeks)) {
    const calc = recalcPatch(p, { weeks: { [w]: { actual_begin: v.actual_begin ?? null, ob: v.ob ?? null, request: v.request ?? null } } }).weeks![w];
    for (const f of ['actual_end', 'ffm_ap', 'ffm_rq', 'gap', 'gap_needs'] as const) {
      checked += 1;
      if (Math.abs(Number(calc[f]) - Number(v[f])) > 1e-9 || v[f] === null) wrong.push(`${p.site} · ${p.position} W${w} ${f}: app ${calc[f]}, Excel ${v[f]}`);
    }
  }
}
console.log(`Công thức: so ${checked} ô, lệch ${wrong.length}`);
if (wrong.length) { console.log(wrong.slice(0, 10).join('\n')); process.exit(1); }

const slim = positions.map((p) => ({ ...p, weeks: Object.fromEntries(Object.entries(p.weeks).map(([w, v]) => [w, Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null))])) }));
const json = JSON.stringify(slim);
if (json.includes('$j$')) throw new Error('Dữ liệu có chuỗi $j$.');
writeFileSync(out, `-- FFM ${year}: ${positions.length} vị trí, tạo bằng scripts/ffm-seed.ts. Thay toàn bộ dòng của năm ${year}. Chạy sau migration 0115, trong một giao dịch.
delete from public.ffm_positions where year = ${year};
insert into public.ffm_positions (year, dept, region, site, "position", line, location, sub_dept, pic, "rank", ap, weeks)
select ${year}, x.dept, x.region, x.site, x."position", x.line, x.location, x.sub_dept, x.pic, x."rank", x.ap, x.weeks
from jsonb_to_recordset($j$${json}$j$::jsonb)
  as x(dept text, region text, site text, "position" text, line int, location text, sub_dept text, pic text, "rank" text, ap int, weeks jsonb);
do $$ begin
  if (select count(*) from public.ffm_positions where year = ${year}) <> ${positions.length} then raise exception 'FFM ${year}: sai số dòng'; end if;
end $$;
`);
const w1 = Object.keys(positions[0].weeks);
console.log(`Vị trí: ${positions.length}, tuần: ${w1[0]}–${w1[w1.length - 1]}, Actual Begin tuần đầu: ${positions.reduce((s, p) => s + Number(p.weeks[w1[0]].actual_begin ?? 0), 0)}, dòng trùng: ${positions.filter((p) => p.line).length}`);
