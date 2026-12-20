/**
 * Task #10 (2) – file Excel TA Credit đúng bố cục mẫu "TA_Credit_Bonus_<Mon><YY>.xlsx": 9 sheet, màu, viền, công thức.
 *   Summary → <Mon>'<YY> Bonus → Simulation <tháng tính> → ob_list_<tháng tính> → settings.
 * Công thức luôn kèm sẵn kết quả (số web tính) để mở ở đâu cũng thấy số.
 * Khác mẫu: GETPIVOTDATA thay bằng SUMIFS (thư viện không tạo pivot); sheet settings không có danh mục vị trí ở cột A:G.
 */
import type { Borders, Cell, Fill, Workbook, Worksheet } from 'exceljs';
import { periodShort } from './period.ts';
import { TA_LEVELS, rankKey, type TaCreditConfig, type TaCreditOb, type TaCreditRow, type TaRegion, type TaLevel } from './taCredit.ts';
import type { OnsiteRow } from './onsite.ts';
import type { FreelancerLineView } from './freelancer.ts';

export interface TaWorkbookData {
  period: string;
  perfMonth: string;
  /** Ngày chốt 'YYYY-MM-DD' – dùng tính Working_Days. */
  asof: string;
  rows: TaCreditRow[];
  obs: TaCreditOb[];
  cfg: TaCreditConfig;
  onsite: OnsiteRow[];
  onsiteRate: number;
  freelancers: FreelancerLineView[];
}

// Màu lấy từ theme của file mẫu.
const NAVY = 'FF074F69', GREEN = 'FF4EA72E', LIGHT_BLUE = 'FFDCEAF7', LIGHT_GREEN = 'FFDAF2D0', DARK_GREEN = 'FF196B24';
const DK2 = 'FF0E2841', ORANGE = 'FFE97132', BLUE = 'FF215F9A', PALE = 'FFDDEBF7', WHITE = 'FFFFFFFF';

interface St { fill?: string; color?: string; bold?: boolean; italic?: boolean; fmt?: string; wrap?: boolean; align?: 'left' | 'center' | 'right'; border?: boolean; font?: string; size?: number }
type Val = string | number | Date | null | { formula: string; result: string | number };

const thin: Partial<Borders> = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
const solid = (argb: string): Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

function put(ws: Worksheet, addr: string, value: Val, st: St = {}): Cell {
  const c = ws.getCell(addr);
  c.value = value;
  c.font = { name: st.font ?? 'Aptos Narrow', size: st.size ?? 11, bold: st.bold, italic: st.italic, color: { argb: st.color ?? 'FF000000' } };
  if (st.fill) c.fill = solid(st.fill);
  if (st.fmt) c.numFmt = st.fmt;
  if (st.border !== false) c.border = thin;
  c.alignment = { vertical: 'middle', wrapText: st.wrap, horizontal: st.align };
  return c;
}

const HEAD: St = { fill: NAVY, color: WHITE, bold: true, wrap: true };
const colName = (n: number): string => (n > 26 ? colName(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));
const colNo = (s: string): number => [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const widths = (ws: Worksheet, w: Record<string, number>) => { for (const [k, v] of Object.entries(w)) ws.getColumn(k).width = v; };
const sheetRef = (name: string) => `'${name.replace(/'/g, "''")}'`;
const f = (formula: string, result: string | number) => ({ formula, result });
const r2 = (n: number) => Math.round(n * 100) / 100;
/** Tổng một cột. Không có dòng nào thì ghi 0: SUM(G4:G3) sẽ ôm cả ô tổng → lỗi tham chiếu vòng. */
const sumCol = (col: string, from: number, to: number, result: number): Val => (to < from ? 0 : f(`SUM(${col}${from}:${col}${to})`, result));
const utc = (iso: string | null | undefined): Date | null => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00Z`) : null);

const RANK_KEYS = ['6', '5', '5BO', '4', '4BO', '3', '3BO', '2'] as const;
const RANK_LABELS = ['Rank 6', 'Rank 5 - Operation', 'Rank 5 - Back Office', 'Rank 4 - Operation', 'Rank 4 - Back Office', 'Rank 3 - Operation', 'Rank 3 - Back Office', 'Rank 2'];
const rankValue = (cfg: TaCreditConfig, region: TaRegion, key: string): number =>
  cfg.rankCredits[region][key] ?? cfg.rankCredits[region][key.replace('BO', '')] ?? 0;
const LEVEL_HEAD: Record<TaLevel, string> = { Senior: 'Senior (5A,16-17)', Middle: 'Middle (5B, 10-15)', Junior: 'Junior (6A, 7-10)', Intern: 'Intern (6C, 3)' };

/** 4 khung của một level: ['15', '16-30', '31-40', '41-60'] (dạng chữ như mẫu). */
function tierRanges(cfg: TaCreditConfig, region: TaRegion, level: TaLevel): [number, string, string, string] {
  const [b, t, o] = cfg.tiers[region][level];
  return [b, `${b + 1}-${t}`, `${t + 1}-${o}`, `${o + 1}-${region === 'North' ? 60 : 70}`];
}

export function fillTaCreditWorkbook(wb: Workbook, d: TaWorkbookData): void {
  const { cfg } = d;
  const mon = periodShort(d.period);
  const perf = periodShort(d.perfMonth);
  const perfShort = perf.slice(0, 3);
  const names = {
    summary: `Summary ${mon}`, bonus: `${mon} Bonus`, onsite: 'Onsite Allowance', fl: 'Freelancer Bonus',
    sim: `Simulation ${perfShort}`, ob: `ob_list_${perf}`, scheme: 'TA scheme', settings: 'settings', notes: 'Notes',
  };
  // Tạo trước để giữ đúng thứ tự sheet như mẫu.
  const ws = Object.fromEntries(Object.entries(names).map(([k, n]) => [k, wb.addWorksheet(n.slice(0, 31))])) as Record<keyof typeof names, Worksheet>;
  for (const k of ['summary', 'onsite', 'scheme', 'notes'] as const) ws[k].views = [{ showGridLines: false }];

  const paid = d.rows.filter((r) => !r.problem);
  const obs = paid.flatMap((r) => r.obs.filter((o) => !o.skip));
  const obCredits = (pic: string) => r2(obs.filter((o) => o.pic === pic).reduce((s, o) => s + o.credits, 0));
  const lastOb = Math.max(2, obs.length + 1);

  // ---------------- settings: bảng credit theo rank (I:M) + TA → Region, Level (O:R) ----------------
  const st = ws.settings;
  widths(st, { I: 20, J: 9, K: 11, L: 18, M: 34, N: 3, O: 28, P: 12, Q: 10, R: 40 });
  ['Ranking', 'for index', 'Miền Bắc', 'Miền Nam/Trung', 'Note'].forEach((h, i) => put(st, `${colName(9 + i)}1`, h, { fill: BLUE, color: WHITE, bold: true }));
  RANK_KEYS.forEach((k, i) => {
    const n = i + 2;
    put(st, `I${n}`, RANK_LABELS[i], { bold: true });
    put(st, `J${n}`, Number(k.replace('BO', '')));
    put(st, `K${n}`, rankValue(cfg, 'North', k));
    put(st, `L${n}`, rankValue(cfg, 'South', k));
    put(st, `M${n}`, k.endsWith('BO') ? `Vị trí ${RANK_LABELS[i].slice(0, 6)} khối Văn phòng` : `Vị trí ${RANK_LABELS[i].slice(0, 6)}`);
  });
  paid.forEach((r, i) => {
    const n = i + 1;
    put(st, `O${n}`, r.pic);
    put(st, `P${n}`, r.profile?.region ?? '');
    put(st, `Q${n}`, r.profile?.level ?? '');
    put(st, `R${n}`, r.profile?.title ?? '');
  });

  // ---------------- ob_list ----------------
  const ob = ws.ob;
  const obHeads = ['No.', 'PIC', 'Timestamp', 'Name', 'Position', 'Rank', 'for index', 'credit points', 'Region', 'Location', 'Unit', 'Dept', 'Site', 'OBD', 'OB Status', 'Emp_ID', 'Emp_STT', 'Attrition_Date', 'Working_Days'];
  widths(ob, { A: 12, B: 16, C: 15, D: 28, E: 38, F: 8, G: 9, H: 15, I: 14, J: 16, K: 18, L: 18, M: 28, N: 14, O: 13, P: 11, Q: 9, R: 15, S: 13 });
  obHeads.forEach((h, i) => put(ob, `${colName(i + 1)}1`, h, { font: 'Arial', size: 9, bold: true, fill: WHITE }));
  obs.forEach((o, i) => {
    const n = i + 2;
    const rk = RANK_KEYS.indexOf(rankKey(o.rank, o.unit, cfg) as (typeof RANK_KEYS)[number]);
    const siteCredit = cfg.creditSites[o.site.trim()];
    const byRank = rk < 0 ? String(o.credits) : `IF(I${n}=settings!$K$1,settings!$K$${rk + 2},settings!$L$${rk + 2})`;
    const sites = Object.keys(cfg.creditSites).map((s) => `M${n}="${s}"`).join(',');
    const creditF = siteCredit != null || !sites ? `IF(OR(${sites || 'TRUE'}),${siteCredit ?? o.credits},${byRank})` : `IF(OR(${sites}),3,${byRank})`;
    const vals: Val[] = [o.candidate_code, o.pic ?? '', utc(o.created_at), o.full_name, o.position ?? '', o.rank,
      f(`IFERROR(VALUE(LEFT(F${n},1)),"")`, Number(String(o.rank).charAt(0)) || ''), f(creditF, o.credits),
      o.region, o.location ?? '', o.unit, o.dept ?? '', o.site, utc(o.ob_date), o.ob_status, Number(o.emp_id) || o.emp_id,
      o.emp_status || 'Active', utc(o.attrition_date), f(`IF(R${n}="",DATEVALUE("${d.asof}")-N${n},R${n}-N${n})`, o.days)];
    vals.forEach((v, k) => put(ob, `${colName(k + 1)}${n}`, v, { fmt: [2, 13, 17].includes(k) ? 'dd/mm/yyyy' : k === 18 ? '#,##0' : undefined }));
  });

  // ---------------- Simulation: bảng quy tắc bên trái + một khối cho mỗi TA ----------------
  const sim = ws.sim;
  widths(sim, { A: 10, B: 6, C: 5, D: 25, E: 18, F: 18, G: 18, H: 16, I: 13, J: 2, K: 18, L: 6, M: 9, N: 2, O: 3, P: 24, Q: 17, R: 18, S: 11, T: 11, U: 13, V: 12, W: 11, X: 2, Y: 24, Z: 17, AA: 18, AB: 11, AC: 11, AD: 13, AE: 12, AF: 11 });
  const secHead: St = { fill: ORANGE, color: WHITE, bold: true };
  const colHead: St = { fill: BLUE, color: WHITE, bold: true };
  put(sim, 'C2', 'Credit/Rank', secHead);
  ['No', 'Ranking', 'North', 'South/Central', 'Remark'].forEach((h, i) => put(sim, `${colName(3 + i)}3`, h, colHead));
  RANK_KEYS.forEach((k, i) => {
    const n = i + 4;
    put(sim, `C${n}`, i + 1, { bold: true });
    put(sim, `D${n}`, RANK_LABELS[i], { bold: true });
    put(sim, `E${n}`, f(`settings!K${i + 2}`, rankValue(cfg, 'North', k)));
    put(sim, `F${n}`, f(`settings!L${i + 2}`, rankValue(cfg, 'South', k)));
    put(sim, `G${n}`, `${RANK_LABELS[i]} positions`);
  });
  put(sim, 'C13', 'BONUS SIMULATIONS', secHead);
  sim.mergeCells('C13:I13');
  const tierNames = ['Base', 'Target', 'Outperformance', 'Outstanding'];
  const tierTable = (top: number, region: TaRegion) => {
    put(sim, `C${top}`, 'No', colHead);
    put(sim, `D${top}`, 'Level Achievement (credit)', colHead);
    put(sim, `E${top}`, `Credit Range (${region})`, colHead);
    sim.mergeCells(`E${top}:I${top}`);
    put(sim, `D${top + 1}`, region === 'North' ? 'NORTH' : 'SOUTH & CENTRAL', { bold: true });
    put(sim, `C${top + 1}`, null);
    TA_LEVELS.forEach((lv, i) => put(sim, `${colName(5 + i)}${top + 1}`, LEVEL_HEAD[lv], { bold: true, align: 'center' }));
    put(sim, `I${top + 1}`, 'Bonus/Credit', { bold: true });
    tierNames.forEach((t, i) => {
      const n = top + 2 + i;
      put(sim, `C${n}`, i + 1);
      put(sim, `D${n}`, t);
      TA_LEVELS.forEach((lv, k) => put(sim, `${colName(5 + k)}${n}`, tierRanges(cfg, region, lv)[i], { align: 'center' }));
      put(sim, `I${n}`, cfg.rates[i], { fmt: '#,##0' });
    });
  };
  tierTable(14, 'North');
  tierTable(21, 'South');

  ['PIC', 'OB', 'Credits'].forEach((h, i) => put(sim, `${colName(11 + i)}13`, h, colHead));
  paid.forEach((r, i) => {
    const n = 14 + i;
    put(sim, `K${n}`, r.pic);
    put(sim, `L${n}`, f(`COUNTIFS(${sheetRef(names.ob)}!$B:$B,K${n})`, r.eligible));
    put(sim, `M${n}`, f(`SUMIFS(${sheetRef(names.ob)}!$H:$H,${sheetRef(names.ob)}!$B:$B,K${n})`, obCredits(r.pic)));
  });
  const gt = 14 + paid.length;
  put(sim, `K${gt}`, 'Grand Total', { bold: true });
  put(sim, `L${gt}`, sumCol('L', 14, gt - 1, obs.length), { bold: true });
  put(sim, `M${gt}`, sumCol('M', 14, gt - 1, r2(paid.reduce((s, r) => s + r.credits, 0))), { bold: true });

  /** Ô của mỗi TA để sheet Bonus trỏ sang. */
  const block = new Map<string, { eligible: string; credits: string; bonus: string }>();
  const nextTop: Record<TaRegion, number> = { North: 13, South: 13 };
  for (const r of paid) {
    const region = r.profile!.region as TaRegion;
    const level = r.profile!.level as TaLevel;
    const top = nextTop[region];
    nextTop[region] += 7;
    const c0 = colNo(region === 'North' ? 'P' : 'Y');
    const at = (k: number, row: number) => `${colName(c0 + k)}${row}`;
    const tableTop = region === 'North' ? 14 : 21;
    const lvCol = colName(5 + TA_LEVELS.indexOf(level));
    const range = tierRanges(cfg, region, level);
    put(sim, at(0, top), `${perf} - Performance`, secHead);
    put(sim, at(1, top), r.pic, secHead);
    put(sim, at(2, top), region, secHead);
    put(sim, at(3, top), level, secHead);
    const h = top + 1, v = top + 2, rate = top + 3, sub = top + 4, tot = top + 5;
    put(sim, at(0, h), 'Level Achievement', colHead);
    put(sim, at(1, h), 'Passed 07 days', colHead);
    put(sim, at(2, h), 'Credits Achievement', colHead);
    range.forEach((x, i) => put(sim, at(3 + i, h), f(`${lvCol}${tableTop + 2 + i}`, x), { ...colHead, align: 'center' }));
    const upper = (k: number) => `VALUE(MID(${at(3 + k, h)},FIND("-",${at(3 + k, h)})+1,9))`;
    const base = at(3, h), cr = at(2, v);
    put(sim, at(0, v), f(`IF(${cr}<=${base},"Base",IF(${cr}<=${upper(1)},"Target",IF(${cr}<=${upper(2)},"Outperformance","Outstanding")))`, r.tier), { bold: true });
    put(sim, at(1, v), f(`COUNTIFS(${sheetRef(names.ob)}!$B:$B,${at(1, top)})`, r.eligible));
    put(sim, cr, f(`SUMIFS(${sheetRef(names.ob)}!$H:$H,${sheetRef(names.ob)}!$B:$B,${at(1, top)})`, r.credits));
    const parts = [`MIN(${cr},${base})`, `MAX(0,MIN(${cr},${upper(1)})-${base})`, `MAX(0,MIN(${cr},${upper(2)})-${upper(1)})`, `MAX(0,${cr}-${upper(2)})`];
    put(sim, at(0, rate), 'Bonus/Credit', { bold: true });
    put(sim, at(0, sub), 'Sub Total Bonus', { bold: true });
    put(sim, at(0, tot), 'Total Bonus', { bold: true, fill: LIGHT_BLUE });
    parts.forEach((p, i) => {
      const t = r.tiers[i] ?? { credits: 0, rate: 0, amount: 0 };
      put(sim, at(3 + i, v), f(p, t.credits));
      const rateRef = `$I$${tableTop + 2 + i}`;
      const rateVal: Val = i === 0 && level === 'Intern' && cfg.internBaseRate > 0
        ? (cfg.internBaseRate === cfg.rates[1] ? f(`$I$${tableTop + 3}`, t.rate) : cfg.internBaseRate)
        : f(rateRef, t.rate);
      put(sim, at(3 + i, rate), rateVal, { fmt: '#,##0' });
      put(sim, at(3 + i, sub), f(`${at(3 + i, v)}*${at(3 + i, rate)}`, t.amount), { fmt: '#,##0' });
    });
    put(sim, at(7, v), f(`SUM(${at(3, v)}:${at(6, v)})`, r.credits));
    put(sim, at(3, tot), f(`SUM(${at(3, sub)}:${at(6, sub)})`, r.amount), { fmt: '#,##0', bold: true, fill: LIGHT_BLUE });
    block.set(r.pic, { eligible: at(1, v), credits: cr, bonus: at(3, tot) });
  }

  // ---------------- <Mon>'<YY> Bonus ----------------
  const bn = ws.bonus;
  widths(bn, { B: 5, C: 26, D: 12, E: 52, F: 14, G: 13, H: 18, I: 17, J: 15 });
  ['No', 'TA Name', 'Region', 'Title/Scope', 'Employee ID', 'Onboarding', 'Eligible for Bonus', 'Credits Achieved', 'Bonus']
    .forEach((h, i) => put(bn, `${colName(2 + i)}3`, h, HEAD));
  const bonusRow = new Map<string, number>();
  paid.forEach((r, i) => {
    const n = 4 + i;
    const b = block.get(r.pic)!;
    const simRef = (a: string) => `${sheetRef(names.sim)}!${a}`;
    bonusRow.set(r.pic, n);
    put(bn, `B${n}`, i + 1);
    put(bn, `C${n}`, r.profile?.name ?? '');
    put(bn, `D${n}`, r.profile?.region ?? '');
    put(bn, `E${n}`, r.profile?.title ?? '');
    put(bn, `F${n}`, Number(r.profile?.emp_id) || (r.profile?.emp_id ?? ''), { italic: true, align: 'left' });
    put(bn, `G${n}`, r.onboarded, { bold: true, align: 'left' });
    put(bn, `H${n}`, f(simRef(b.eligible), r.eligible), { bold: true, align: 'left' });
    put(bn, `I${n}`, f(simRef(b.credits), r.credits), { bold: true, fmt: '0.0', align: 'left' });
    put(bn, `J${n}`, f(simRef(b.bonus), r.amount), { bold: true, fmt: '#,##0', fill: LIGHT_BLUE, color: DK2, align: 'left' });
  });
  const bt = 4 + paid.length;
  const sumBonus = paid.reduce((s, r) => s + r.amount, 0);
  const total: St = { fill: NAVY, color: WHITE, bold: true, align: 'left' };
  put(bn, `F${bt}`, 'Total', total);
  put(bn, `G${bt}`, sumCol('G', 4, bt - 1, paid.reduce((s, r) => s + r.onboarded, 0)), total);
  put(bn, `H${bt}`, sumCol('H', 4, bt - 1, paid.reduce((s, r) => s + r.eligible, 0)), total);
  put(bn, `I${bt}`, sumCol('I', 4, bt - 1, r2(paid.reduce((s, r) => s + r.credits, 0))), { ...total, fmt: '0.0' });
  put(bn, `J${bt}`, sumCol('J', 4, bt - 1, sumBonus), { ...total, fmt: '#,##0' });

  // ---------------- Onsite Allowance ----------------
  const on = ws.onsite;
  const onsite = d.onsite.filter((r) => r.count > 0 && !r.problem);
  const days = [...new Set(onsite.flatMap((r) => r.days))].sort();
  const onHead: St = { fill: 'FF1F4E78', color: WHITE, bold: true, wrap: true, font: 'Calibri', align: 'center' };
  widths(on, { B: 22, C: 16 });
  put(on, 'B2', 'Onsite Date', onHead);
  put(on, 'C2', 'Week day', onHead);
  onsite.forEach((r, i) => {
    const c = colName(4 + i);
    on.getColumn(c).width = 26;
    const scope = /\(([^)]*)\)/.exec(r.profile?.title ?? '')?.[1] ?? '';
    put(on, `${c}2`, scope ? `${r.profile?.name ?? r.pic}\n(${scope})` : (r.profile?.name ?? r.pic), onHead);
  });
  on.getRow(2).height = 32;
  days.forEach((day, i) => {
    const n = 3 + i;
    put(on, `B${n}`, utc(day), { fmt: 'dd/mm/yyyy', align: 'center' });
    put(on, `C${n}`, f(`IF(B${n}="","",TEXT(B${n},"ddd"))`, new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(utc(day)!)), { align: 'center' });
    onsite.forEach((r, k) => put(on, `${colName(4 + k)}${n}`, r.days.includes(day) ? 1 : null, { align: 'center' }));
  });
  const last = Math.max(3, 2 + days.length);
  const t1 = last + 1, t2 = last + 2, t3 = last + 3;
  const onsiteTotal = onsite.reduce((s, r) => s + r.amount, 0);
  put(on, `B${t1}`, 'Total Onsite Date', { bold: true });
  put(on, `B${t2}`, 'Onsite Allowance per day', { bold: true });
  put(on, `B${t3}`, 'Total Onsite Allowance', { bold: true });
  onsite.forEach((r, k) => {
    const c = colName(4 + k);
    put(on, `${c}${t1}`, f(`SUM(${c}3:${c}${last})`, r.count), { bold: true, align: 'center' });
    put(on, `${c}${t2}`, d.onsiteRate, { fmt: '#,##0', align: 'center' });
    put(on, `${c}${t3}`, f(`${c}${t1}*${c}${t2}`, r.amount), { fmt: '#,##0', bold: true, align: 'center', fill: LIGHT_BLUE });
  });
  put(on, `C${t1}`, onsite.length ? f(`SUM(D${t3}:${colName(3 + onsite.length)}${t3})`, onsiteTotal) : 0, { fmt: '#,##0', bold: true, align: 'center' });
  on.mergeCells(`C${t1}:C${t3}`);

  // ---------------- Freelancer Bonus ----------------
  const fl = ws.fl;
  widths(fl, { A: 6, B: 23, C: 28, D: 21, E: 24, F: 17, G: 24, H: 16, I: 15, J: 13, K: 12, L: 10, O: 24, P: 32 });
  const flHead: St = { fill: 'FF1C4587', color: WHITE, font: 'Arial', size: 10, wrap: true, align: 'center' };
  const flCell: St = { font: 'Arial', size: 10 };
  ['Freelancer Name', 'Referred Candidate Name', 'Employee ID\n(Referred Candidate)', 'Working Status', 'DC', 'Position', 'OBD', 'Bonus Amount', 'PIT deduction', 'Net Amount', 'Pay Period']
    .forEach((h, i) => put(fl, `${colName(2 + i)}2`, h, flHead));
  d.freelancers.forEach((v, i) => {
    const n = 3 + i;
    [v.freelancer_name, v.full_name, Number(v.cand_emp_id) || v.cand_emp_id, v.emp_status || 'Active', v.site, v.position].forEach((x, k) => put(fl, `${colName(2 + k)}${n}`, x, flCell));
    put(fl, `H${n}`, utc(v.ob_date), { ...flCell, fmt: 'dd/mm/yyyy' });
    put(fl, `I${n}`, v.amount, { ...flCell, fmt: '#,##0', bold: true });
    put(fl, `J${n}`, v.pit, { ...flCell, fmt: '#,##0' });
    put(fl, `K${n}`, v.net, { ...flCell, fmt: '#,##0' });
    put(fl, `L${n}`, mon, flCell);
  });
  const flNames = [...new Set(d.freelancers.map((v) => v.freelancer_name))];
  const flSum = (name: string) => d.freelancers.filter((v) => v.freelancer_name === name).reduce((s, v) => s + v.amount, 0);
  const flTotal = d.freelancers.reduce((s, v) => s + v.amount, 0);
  put(fl, 'O2', 'Row Labels', { bold: true, fill: PALE });
  put(fl, 'P2', 'Sum of Số tiền chi trả cho CTV', { bold: true, fill: PALE });
  flNames.forEach((name, i) => {
    put(fl, `O${3 + i}`, name);
    put(fl, `P${3 + i}`, f(`SUMIFS($I:$I,$B:$B,O${3 + i})`, flSum(name)), { fmt: '#,##0' });
  });
  put(fl, `O${3 + flNames.length}`, 'Grand Total', { bold: true, fill: PALE });
  put(fl, `P${3 + flNames.length}`, flNames.length ? f(`SUM(P3:P${2 + flNames.length})`, flTotal) : 0, { bold: true, fill: PALE, fmt: '#,##0' });

  // ---------------- Summary ----------------
  const sm = ws.summary;
  widths(sm, { B: 6, C: 26, D: 9, E: 52, F: 13, G: 19, H: 31, I: 22, J: 25 });
  ['No', 'TA Name', 'Region', 'Title/Scope', 'Employee ID', '(2) Bonus\n(TA Credit Scheme)', `(3) Onsite Allowance\n(Total Onsite days x ${d.onsiteRate / 1000}k per day)`, '(4) Recruitment Bonus\n(For Freelancer only)', `(1) Total Payout - ${mon}\n(2) + (3) + (4)`]
    .forEach((h, i) => put(sm, `${colName(2 + i)}2`, h, i === 8 ? { ...HEAD, fill: GREEN } : HEAD));
  sm.getRow(2).height = 32;
  interface SumRow { name: string; region: string; title: string; emp: string | number; bonus?: [string, number]; onsite?: [string, number]; freelancer?: number }
  const onsiteCol = new Map(onsite.map((r, k) => [r.pic, colName(4 + k)]));
  const person = (pic: string, name: string, region: string, title: string, emp: string): SumRow => {
    const bRow = bonusRow.get(pic);
    const paidRow = paid.find((r) => r.pic === pic);
    const o = onsite.find((r) => r.pic === pic);
    return {
      name, region, title, emp: Number(emp) || emp,
      bonus: bRow ? [`${sheetRef(names.bonus)}!J${bRow}`, paidRow!.amount] : undefined,
      onsite: o ? [`${sheetRef(names.onsite)}!${onsiteCol.get(pic)}${t3}`, o.amount] : undefined,
    };
  };
  const list: SumRow[] = [
    ...paid.map((r) => person(r.pic, r.profile!.name, r.profile!.region, r.profile!.title, r.profile!.emp_id)),
    ...onsite.filter((r) => !bonusRow.has(r.pic)).map((r) => person(r.pic, r.profile?.name ?? r.pic, r.profile?.region ?? '', r.profile?.title ?? '', r.profile?.emp_id ?? '')),
    ...flNames.map((name) => ({ name, region: d.freelancers.find((v) => v.freelancer_name === name)!.region, title: 'Recruitment Freelance', emp: '', freelancer: flSum(name) })),
  ];
  list.forEach((p, i) => {
    const n = 3 + i;
    const money: St = { fmt: '#,##0', fill: LIGHT_BLUE, color: DK2 };
    put(sm, `B${n}`, i + 1);
    put(sm, `C${n}`, p.name, { bold: true });
    put(sm, `D${n}`, p.region);
    put(sm, `E${n}`, p.title);
    put(sm, `F${n}`, p.emp, { italic: true, align: 'left' });
    put(sm, `G${n}`, p.bonus ? f(p.bonus[0], p.bonus[1]) : null, money);
    put(sm, `H${n}`, p.onsite ? f(p.onsite[0], p.onsite[1]) : null, money);
    put(sm, `I${n}`, p.freelancer != null ? f(`SUMIFS(${sheetRef(names.fl)}!$I:$I,${sheetRef(names.fl)}!$B:$B,C${n})`, p.freelancer) : null, money);
    put(sm, `J${n}`, f(`SUM(G${n}:I${n})`, (p.bonus?.[1] ?? 0) + (p.onsite?.[1] ?? 0) + (p.freelancer ?? 0)), { fmt: '#,##0', fill: LIGHT_GREEN, color: DARK_GREEN, bold: true });
  });
  const sEnd = 3 + list.length;
  const smTotals: [string, number][] = [['G', sumBonus], ['H', onsiteTotal], ['I', flTotal], ['J', sumBonus + onsiteTotal + flTotal]];
  put(sm, `F${sEnd}`, 'Total', total);
  for (const [c, v] of smTotals) put(sm, `${c}${sEnd}`, sumCol(c, 3, sEnd - 1, v), { ...total, fmt: '#,##0', ...(c === 'J' ? { fill: GREEN } : {}) });

  // ---------------- TA scheme ----------------
  const sc = ws.scheme;
  widths(sc, { A: 2, B: 5, C: 35, D: 14, E: 17, F: 60, G: 5, H: 5, I: 22, J: 18, K: 18, L: 18, M: 18, N: 18, O: 18, P: 18, Q: 18, R: 14, S: 90 });
  put(sc, 'B2', 'Table 1: CREDIT RULE', secHead);
  sc.mergeCells('B2:F2');
  ['No', 'Ranking', 'Credit/OB\n(North)', 'Credit/OB \n(South/Central)', 'Note'].forEach((h, i) => put(sc, `${colName(2 + i)}3`, h, colHead));
  RANK_KEYS.forEach((k, i) => {
    const n = 4 + i;
    put(sc, `B${n}`, i + 1);
    put(sc, `C${n}`, RANK_LABELS[i]);
    put(sc, `D${n}`, f(`settings!K${i + 2}`, rankValue(cfg, 'North', k)), { align: 'center' });
    put(sc, `E${n}`, f(`settings!L${i + 2}`, rankValue(cfg, 'South', k)), { align: 'center' });
    put(sc, `F${n}`, i === 0 ? `${Object.keys(cfg.creditSites).join(', ')}: tính theo credit riêng của site` : `${RANK_LABELS[i]} Positions`, { wrap: true });
  });
  put(sc, 'H2', 'Table 2: BONUS CALCULATION TABLE', secHead);
  put(sc, 'H3', 'No', colHead); put(sc, 'I3', 'Level Achievement', colHead);
  put(sc, 'J3', 'Credit Range (North)', colHead); sc.mergeCells('J3:M3');
  put(sc, 'N3', 'Credit Range (South)', colHead); sc.mergeCells('N3:Q3');
  put(sc, 'R3', 'Bonus/Credit', { ...colHead, fill: GREEN }); sc.mergeCells('R3:R4');
  put(sc, 'S3', 'Remark', colHead); sc.mergeCells('S3:S4');
  put(sc, 'H4', null); put(sc, 'I4', null);
  const remarks = ['Minimum Credits to be achieved within the month', 'Bonus Tier 1: Based on Level & Region', 'Bonus Tier 2: Based on Level & Region', 'Bonus Tier 3: Based on Level & Region'];
  (['North', 'South'] as TaRegion[]).forEach((region, g) => TA_LEVELS.forEach((lv, k) => {
    const c = colName(10 + g * 4 + k);
    put(sc, `${c}4`, LEVEL_HEAD[lv], { bold: true, align: 'center' });
    tierRanges(cfg, region, lv).forEach((x, i) => put(sc, `${c}${5 + i}`, x, { align: 'center' }));
  }));
  tierNames.forEach((t, i) => {
    put(sc, `H${5 + i}`, i + 1);
    put(sc, `I${5 + i}`, t);
    put(sc, `R${5 + i}`, cfg.rates[i], { fmt: '#,##0' });
    put(sc, `S${5 + i}`, i === 0 && cfg.internBaseRate > 0 ? `${remarks[i]} (Intern: ${cfg.internBaseRate.toLocaleString('en-US')}/credit)` : remarks[i]);
  });
  put(sc, 'B13', 'Table 3: SCHEME NOTES', secHead);
  const rules: [string, string][] = [
    ['Bonus/Credit', 'Bonus amount per credit'],
    ['Level Achievement', 'Base: minimum threshold to be met | Target: bonus tier 1 | Outperformance: bonus tier 2 | Peak performance: bonus tier 3'],
    ['Credits Achievement', 'Actual number of Credit Points achieved'],
    ['TA with 3 consecutive months < Base', 'Performance review conducted => decision made to retain or terminate employment'],
    ['Eligible Candidate', `Candidate joins and completes ${String(cfg.minDays).padStart(2, '0')} working days`],
    ['Performance Calculation Period', 'From the 1st to the last day of the month'],
    ['Bonus Payout Period', 'Bonus for Month N is paid out during the payroll cycle for Month N+1'],
  ];
  put(sc, 'B14', 'No', colHead); put(sc, 'C14', 'Definition/Rule', colHead); put(sc, 'D14', 'Remarks', colHead); sc.mergeCells('D14:F14');
  rules.forEach(([a, b], i) => {
    const n = 15 + i;
    put(sc, `B${n}`, i + 1); put(sc, `C${n}`, a); put(sc, `D${n}`, b, { wrap: true }); sc.mergeCells(`D${n}:F${n}`);
    sc.getRow(n).height = 30;
  });

  // ---------------- Notes ----------------
  const nt = ws.notes;
  widths(nt, { A: 30, B: 62, C: 70 });
  let line = 1;
  const text = (s: string, o: St = {}) => {
    put(nt, `A${line}`, s, { font: 'Arial', size: 10, border: false, wrap: true, ...o });
    nt.mergeCells(`A${line}:C${line}`);
    if (s.length > 130) nt.getRow(line).height = 14 * Math.ceil(s.length / 130);
    line += 1;
  };
  const head = (s: string) => { line += 1; text(s, { bold: true, fill: PALE }); };
  text(`NOTES – TA Credit Bonus ${mon}`, { size: 14, bold: true, color: 'FF1F4E79' });
  text(`Kỳ tính: performance ${perf} · Trả trong kỳ lương ${mon}`, { italic: true, color: 'FF595959' });
  head('1. TỔNG QUAN');
  text(`Tổng chi trả ${mon} của mỗi TA = Bonus (TA Credit Scheme) + Onsite Allowance + Recruitment Bonus (chỉ freelancer).`);
  text(`Bonus tháng N trả trong kỳ lương tháng N+1: '${names.bonus}' lấy performance ${perf}, trỏ vào '${names.sim}' và ${names.ob}.`);
  head('2. CẤU TRÚC FILE');
  const sheetsNote: [string, string][] = [
    [names.summary, 'Tổng chi trả từng người (Bonus + Onsite Allowance + Recruitment Bonus).'],
    [names.bonus, 'Kết quả credit scheme từng TA. Onboarding là số đếm từ hệ thống; các cột còn lại là công thức.'],
    [names.sim, 'Tính bonus từng TA: đếm OB, cộng credit, chia theo khung, nhân bonus/credit.'],
    [names.ob, `Danh sách OB đủ điều kiện của ${perf} theo PIC.`],
    [names.scheme, 'Quy tắc scheme: credit/OB, bonus theo level, định nghĩa.'],
    [names.onsite, 'Ngày onsite của TA (1 = có onsite) × đơn giá/ngày.'],
    [names.fl, 'Ứng viên do CTV giới thiệu: chi trả, khấu trừ TNCN, thực nhận.'],
    [names.settings, 'Bảng tra: credit/OB theo Rank, TA → Region + Level.'],
  ];
  for (const [a, b] of sheetsNote) {
    put(nt, `A${line}`, a, { font: 'Arial', size: 10, bold: true, fill: PALE });
    put(nt, `B${line}`, b, { font: 'Arial', size: 10, wrap: true });
    nt.mergeCells(`B${line}:C${line}`);
    line += 1;
  }
  head('3. CÁCH TÍNH CREDIT / OB');
  text(`Site ${Object.entries(cfg.creditSites).map(([s, c]) => `${s} (${c})`).join(', ')} tính credit riêng cho mọi Rank. Site khác tra theo Rank và Region của OB (sheet settings).`);
  head('4. CÁCH TÍNH BONUS');
  text(`Tính lũy tiến theo khung level: Base ${cfg.rates[0].toLocaleString('en-US')}, Target ${cfg.rates[1].toLocaleString('en-US')}, Outperformance ${cfg.rates[2].toLocaleString('en-US')}, Outstanding ${cfg.rates[3].toLocaleString('en-US')} / credit.${cfg.internBaseRate > 0 ? ` Intern được trả phần Base ${cfg.internBaseRate.toLocaleString('en-US')}/credit.` : ''}`);
  head('5. ONSITE ALLOWANCE');
  text(`Số ngày onsite × ${d.onsiteRate.toLocaleString('en-US')} mỗi ngày. ${mon}: ${onsite.reduce((s, r) => s + r.count, 0)} ngày = ${onsiteTotal.toLocaleString('en-US')}.`);
  head('6. RECRUITMENT BONUS (FREELANCER)');
  text(`Summary cột I cộng từ sheet ${names.fl} theo tên CTV (số gross, chưa trừ TNCN). ${mon}: ${flTotal.toLocaleString('en-US')}.`);
  head('7. QUY TẮC SCHEME');
  text(`Eligible candidate: ứng viên join và hoàn thành ${cfg.minDays} working days. Kỳ tính từ ngày 1 đến ngày cuối tháng. TA 3 tháng liên tiếp dưới Base: review performance.`);
}
