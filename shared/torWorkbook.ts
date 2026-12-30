// File Excel báo cáo TOR theo mẫu TOR_TSC: TOR_byquarter, TOR_byquarter_TB, TOR_bymonth, Attrition list (nếu chọn), Notes & Assumptions.
// Số gốc chỉ nằm ở các dòng kho của TOR_bymonth; tổng, quý, YTD và %TOR là công thức. Ba sheet TOR cùng thứ tự dòng nên trỏ thẳng qua nhau.
import type { Borders, Cell, Fill, Workbook, Worksheet } from 'exceljs';
import { ATTRITION_FIELDS, sumSites, tenureOf, torPeriod, type SavedCase, type TorData, type TorPeriod } from './attrition.ts';
import { monthLabel, TOR_ALL, TOR_COLS, TOR_DEPTS, TOR_HIGH, torBlocks, torColumns, torViewMode, type TorCol, type TorRow, type TorView } from './torReport.ts';
import type { XlsxChart } from './xlsxCharts.ts';

export interface TorWorkbookData { data: TorData; year: number; asof: string; leavers: SavedCase[] | null; /** Nguồn headcount, ghi vào Notes. */ source?: string }

const SHEET: Record<TorView, string> = { quarter: 'TOR_byquarter', quarter_avg: 'TOR_byquarter_TB', month: 'TOR_bymonth' };
const COLORS: Record<string, string> = { 'Ambient FMCG': '1F77B4', 'Ambient Retail': 'E69138', Coolchain: '34A853', 'Head Office': '8E44AD', [TOR_ALL]: 'CC0000' };
const NAVY = 'FF073763', RED = 'FFCC0000';
const NUM = '#,##0;(#,##0);"-"';
const PCT = [4, 7, 8];
const FIRST = 5; // cột E
const STRIDE = TOR_COLS.length + 1; // 9 cột và 1 cột trống giữa hai kỳ
const WIDTH = [7, 7, 6, 7, 7.5, 6, 6.5, 9.5, 10.5];

const solid = (argb: string): Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const line = { style: 'thin' as const, color: { argb: 'FFB7C9DB' } };
const BOX: Partial<Borders> = { top: line, left: line, bottom: line, right: line };
const letter = (n: number): string => (n > 26 ? letter(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));
const at = (col: number, row: number) => `${letter(col)}${row}`;
const abs = (sheet: string, col: number, r1: number, r2: number) => `'${sheet}'!$${letter(col)}$${r1}:$${letter(col)}$${r2}`;

const TONE = {
  data: { fill: undefined, color: 'FF000000' }, region: { fill: 'FFCFE2F3', color: 'FF1C4587' },
  dept: { fill: NAVY, color: 'FFFFFFFF' }, grand: { fill: 'FF000000', color: 'FFFFFFFF' },
};

function paint(c: Cell, fill: string | undefined, color: string, size = 10, bold = true): void {
  c.font = { name: 'Arial', size, bold, color: { argb: color } };
  if (fill) c.fill = solid(fill);
  c.border = BOX;
}

/** %TOR trên 5%: nền đỏ nhạt, chữ đỏ. */
function redOver(ws: Worksheet, ref: string, first: string): void {
  ws.addConditionalFormatting({ ref, rules: [{
    type: 'expression', priority: 1, formulae: [`AND(ISNUMBER(${first}),${first}>${TOR_HIGH})`],
    style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFCE4E4' } }, font: { color: { argb: RED }, bold: true } },
  }] });
}

interface Placed { row: number; r: Exclude<TorRow, { kind: 'gap' }>; kids: number[] }

/** Điền workbook, trả về các biểu đồ để chèn sau khi exceljs ghi file. */
export function fillTorWorkbook(wb: Workbook, d: TorWorkbookData): XlsxChart[] {
  const { data, year } = d;
  const { months, hasRaw } = data;
  const blocks = torBlocks(data, year);

  // Vị trí dòng, giống nhau ở cả ba sheet. kids: các dòng cộng lại thành dòng tổng này.
  const heads: { row: number; title: string; heads: [string, string] }[] = [];
  const placed: Placed[] = [];
  let y = 2;
  for (const b of blocks) {
    heads.push({ row: y, title: b.title, heads: b.heads });
    y += 2;
    let open: number[] = [], totals: number[] = [], depts: number[] = [];
    for (const r of b.rows) {
      if (r.kind === 'gap') { y += 1; continue; }
      let kids: number[] = [];
      if (r.kind === 'data') open.push(y);
      else if (r.kind === 'region') { kids = open; open = []; totals.push(y); }
      else if (r.kind === 'dept') { kids = totals; totals = []; depts.push(y); }
      else { kids = depts; depts = []; }
      placed.push({ row: y, r, kids });
      y += 1;
    }
    y += 1;
  }
  // Dòng miền ở bảng tổng lấy từ dòng tổng miền của bảng từng khối.
  const detail = (dept: string, region: string) => {
    const block = blocks.findIndex((b) => b.key === dept);
    const from = heads[block].row, to = heads[block + 1]?.row ?? Infinity;
    return placed.find((p) => p.row > from && p.row < to && p.r.kind === 'region' && p.r.lead[0] === region)!.row;
  };
  for (const p of placed) if (p.row < (heads[1]?.row ?? 0) && p.r.kind === 'region') p.kids = [detail(p.r.lead[0], p.r.lead[1])];

  const names = [...TOR_DEPTS.filter((n) => blocks.some((b) => b.key === n)), TOR_ALL];
  const rowOf = (name: string) => placed.find((p) => p.r.key === (name === TOR_ALL ? 'all' : name))!;
  const charts: XlsxChart[] = [];
  const order: TorView[] = ['quarter', 'quarter_avg', 'month'];
  const col0 = (i: number) => FIRST + i * STRIDE;

  order.forEach((view, sheetAt) => {
    const cols = torColumns(months, year, view);
    const ws = wb.addWorksheet(SHEET[view], { views: [{ state: 'frozen', xSplit: 4, ySplit: 3, showGridLines: false }] });
    ws.getColumn(1).width = 2; ws.getColumn(2).width = 16; ws.getColumn(3).width = 25; ws.getColumn(4).width = 1.7;
    cols.forEach((_, i) => { WIDTH.forEach((w, k) => { ws.getColumn(col0(i) + k).width = w; }); ws.getColumn(col0(i) + 9).width = 1.7; });

    for (const h of heads) {
      ws.mergeCells(h.row, 2, h.row, 3);
      ws.getCell(h.row, 2).value = h.title;
      h.heads.forEach((t, i) => { ws.getCell(h.row + 1, 2 + i).value = t; });
      for (const c of [2, 3]) for (const r of [0, 1]) paint(ws.getCell(h.row + r, c), NAVY, 'FFFFFFFF');
      cols.forEach((c, i) => {
        ws.mergeCells(h.row, col0(i), h.row, col0(i) + 8);
        ws.getCell(h.row, col0(i)).value = c.label;
        TOR_COLS.forEach((t, k) => {
          paint(ws.getCell(h.row, col0(i) + k), NAVY, 'FFFFFFFF');
          const cell = ws.getCell(h.row + 1, col0(i) + k);
          cell.value = t;
          paint(cell, NAVY, 'FFFFFFFF');
          cell.alignment = { horizontal: 'center' };
        });
        ws.getCell(h.row, col0(i)).alignment = { horizontal: 'center' };
      });
    }

    const src = SHEET.month;
    for (const { row, r, kids } of placed) {
      const tone = TONE[r.kind];
      if (r.lead[1] === '') ws.mergeCells(row, 2, row, 3);
      r.lead.forEach((t, i) => { const c = ws.getCell(row, 2 + i); if (i === 0 || t) c.value = t; paint(c, tone.fill, tone.color); });
      const m = sumSites(r.sites, months.length);
      cols.forEach((c, i) => {
        const v: TorPeriod = torPeriod(m, c.idx, torViewMode(view));
        const base = col0(i);
        const cell = (k: number) => at(base + k, row);
        const put = (k: number, formula: string, result: number | null) => { ws.getCell(row, base + k).value = { formula, result: result ?? '' } as never; };
        const month = view === 'month' && c.key !== 'YTD';
        const all = [v.begin, v.end, v.ob, v.leavers, v.tor, v.voluntary, v.involuntary, v.torVol, v.torInv];
        if (month && r.kind === 'data') {
          for (const k of hasRaw ? [0, 1, 2, 3, 5] : [0, 1, 2, 3]) ws.getCell(row, base + k).value = all[k];
        } else {
          for (const k of hasRaw ? [0, 1, 2, 3, 5] : [0, 1, 2, 3]) {
            const ref = (j: number) => `${view === 'month' ? '' : `${src}!`}${at(col0(j) + k, row)}`;
            const f = month ? kids.map((q) => at(base + k, q)).join('+')
              : k === 0 ? ref(c.idx[0]) : k === 1 ? ref(c.idx[c.idx.length - 1]) : c.idx.map(ref).join('+');
            put(k, f, all[k]);
          }
        }
        if (hasRaw) put(6, `${cell(3)}-${cell(5)}`, v.involuntary);
        const rate = (k: number, top: number) => (view === 'quarter_avg'
          ? `IFERROR(AVERAGE(${c.idx.map((j) => `${src}!${at(col0(j) + k, row)}`).join(',')}),"")`
          : `IFERROR(${cell(top)}/AVERAGE(${cell(0)}:${cell(1)}),"")`);
        put(4, rate(4, 3), v.tor);
        if (hasRaw) { put(7, rate(7, 5), v.torVol); put(8, rate(8, 6), v.torInv); }
        TOR_COLS.forEach((_, k) => {
          const x = ws.getCell(row, base + k);
          paint(x, tone.fill, tone.color, PCT.includes(k) && r.kind !== 'data' ? 11 : 10);
          x.numFmt = PCT.includes(k) ? '0%' : NUM;
          x.alignment = { horizontal: 'right' };
        });
      });
    }
    const last = placed[placed.length - 1].row;
    cols.forEach((_, i) => PCT.forEach((k) => redOver(ws, `${at(col0(i) + k, 4)}:${at(col0(i) + k, last)}`, at(col0(i) + k, 4))));

    // Bên phải: bảng %TOR tổng hợp và biểu đồ đọc từ bảng đó.
    const left = col0(cols.length) + 1;
    ws.getColumn(left).width = 13;
    names.forEach((_, i) => [0, 1, 2].forEach((k) => { ws.getColumn(left + 1 + i * 3 + k).width = 9; }));
    const table = (top: number, title: string, head: string, items: { col: TorCol; label: string; sheet: TorView; pos: number }[]) => {
      ws.getCell(top, left).value = title;
      ws.getCell(top, left).font = { name: 'Arial', size: 11, bold: true, color: { argb: NAVY } };
      ws.mergeCells(top + 1, left, top + 2, left);
      ws.getCell(top + 1, left).value = head;
      paint(ws.getCell(top + 1, left), NAVY, 'FFFFFFFF', 9);
      ws.getCell(top + 1, left).alignment = { horizontal: 'center', vertical: 'middle' };
      names.forEach((n, i) => {
        const c = left + 1 + i * 3;
        ws.mergeCells(top + 1, c, top + 1, c + 2);
        ws.getCell(top + 1, c).value = n;
        ['%TOR', 'Vol', 'Invol'].forEach((t, k) => { ws.getCell(top + 2, c + k).value = t; for (const r of [1, 2]) { const x = ws.getCell(top + r, c + k); paint(x, NAVY, 'FFFFFFFF', 9); x.alignment = { horizontal: 'center' }; } });
      });
      items.forEach((it, j) => {
        const r = top + 3 + j;
        ws.getCell(r, left).value = it.label;
        paint(ws.getCell(r, left), undefined, 'FF000000', 9);
        names.forEach((n, i) => {
          const p = rowOf(n);
          const v = torPeriod(sumSites(p.r.sites, months.length), it.col.idx, torViewMode(it.sheet));
          [v.tor, v.torVol, v.torInv].forEach((res, k) => {
            const x = ws.getCell(r, left + 1 + i * 3 + k);
            if (k === 0 || hasRaw) x.value = { formula: `${it.sheet === view ? '' : `${SHEET[it.sheet]}!`}${at(col0(it.pos) + PCT[k], p.row)}`, result: res ?? '' } as never;
            paint(x, undefined, 'FF000000', 9, false);
            x.numFmt = '0.0%';
            x.alignment = { horizontal: 'center' };
          });
        });
      });
      const end = top + 2 + items.length;
      redOver(ws, `${at(left + 1, top + 3)}:${at(left + names.length * 3, end)}`, at(left + 1, top + 3));
      return end;
    };
    const chart = (kind: 'line' | 'bar', title: string, top: number, from: number, items: { col: TorCol; label: string; sheet: TorView }[]) => {
      const to = top + items.length - 1;
      charts.push({
        sheet: sheetAt + 1, kind, title, from: [left - 1, from], to: [left + 12, from + 19], catRef: abs(SHEET[view], left, top, to), cats: items.map((i) => i.label),
        series: names.map((n, i) => ({
          name: n, color: COLORS[n], bold: n === TOR_ALL, ref: abs(SHEET[view], left + 1 + i * 3, top, to),
          values: items.map((it) => torPeriod(sumSites(rowOf(n).r.sites, months.length), it.col.idx, torViewMode(it.sheet)).tor),
        })),
      });
    };

    const byMonth = torColumns(months, year, 'month').map((c, pos) => ({ col: c, pos, sheet: 'month' as TorView, label: c.key === 'YTD' ? `YTD'${String(year).slice(2)}` : c.label }));
    if (view === 'month') {
      const end = table(2, '%TOR theo tháng: Tổng | Vol | Invol', 'Tháng', byMonth);
      chart('line', `%TOR theo tháng ${year}`, 5, end + 1, byMonth.slice(0, -1));
      return;
    }
    const own = cols.map((c, pos) => ({ col: c, pos, sheet: view, label: c.key === 'YTD' ? `YTD'${String(year).slice(2)}` : c.label }));
    // YTD của bảng tháng lấy đúng cách tính của sheet này.
    const end1 = table(2, '%TOR theo tháng: Tổng | Vol | Invol', 'Tháng', [...byMonth.slice(0, -1), own[own.length - 1]]);
    const top2 = end1 + 3;
    const end2 = table(top2, '%TOR theo quý: Tổng | Vol | Invol', 'Quý', own);
    chart('line', `%TOR theo tháng ${year}`, 5, end2 + 1, byMonth.slice(0, -1));
    chart('bar', `%TOR theo quý ${year}${view === 'quarter_avg' ? ' (trung bình tháng)' : ''}`, top2 + 3, end2 + 22, own.slice(0, -1));
  });

  if (d.leavers) {
    const ws = wb.addWorksheet('Attrition list', { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = [...ATTRITION_FIELDS.map((f) => ({ header: f.label, key: f.key as string, width: 'date' in f && f.date ? 13 : 22 })), { header: 'Thâm niên', key: 'tenure', width: 11 }];
    for (const c of d.leavers) ws.addRow({ ...c, tenure: tenureOf(c) });
    ws.getRow(1).eachCell((c) => paint(c, NAVY, 'FFFFFFFF'));
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ATTRITION_FIELDS.length + 1 } };
  }

  const notes = wb.addWorksheet('Notes & Assumptions', { views: [{ showGridLines: false }] });
  notes.getColumn(1).width = 2; notes.getColumn(2).width = 26; notes.getColumn(3).width = 95;
  const checks = [
    ...data.unmapped.map((x) => ['Kho không khớp', `${x.site}: ${x.n} ca, chưa được tính.`]),
    ...data.noTitle.map((x) => ['Trống Chức danh', `${x.site}, ${monthLabel(x.month, year)}: ${x.n} ca, chưa được tính.`]),
  ];
  const text: string[][] = [
    [`GHI CHÚ BÁO CÁO TỶ LỆ NGHỈ VIỆC (TOR) ${year} – THE SUPRA`], [`Xuất từ TA Tracker ngày ${d.asof}. Số liệu các tháng: ${months.map((m) => monthLabel(m, year)).join(', ')}.`], [],
    ['CÁC SHEET'],
    ['TOR_byquarter', 'Theo quý và YTD, %TOR cộng dồn cả kỳ. Có biểu đồ.'],
    ['TOR_byquarter_TB', 'Bố cục như TOR_byquarter, %TOR quý/YTD là trung bình cộng %TOR các tháng.'],
    ['TOR_bymonth', 'Từng tháng và YTD, đến cấp kho. Số gốc nằm ở các dòng kho của sheet này; các ô còn lại là công thức.'],
    ...(d.leavers ? [['Attrition list', `Danh sách nhân viên nghỉ việc ${year}, gồm cả thực tập sinh. Có thông tin cá nhân.`]] : []), [],
    ['ĐỊNH NGHĨA CHỈ SỐ'],
    ['Begin / End', 'Số nhân sự tại ngày đầu kỳ / ngày cuối kỳ.'], ['OB', 'Số nhân sự mới vào làm trong kỳ.'],
    ...(d.source ? [['Nguồn headcount', d.source]] : []),
    ['Churn', hasRaw ? 'Số nhân sự nghỉ việc trong kỳ, không gồm thực tập sinh.' : 'Số nhân sự nghỉ việc trong kỳ, theo bảng headcount (chưa có Data raw nên chưa tách VOL / InVOL).'],
    ['InVOL', 'Phân loại là "công ty cho nghỉ", "bắt buộc thôi việc"; hoặc lý do là vi phạm quy định, sa thải, không đạt HĐ, xử lý kỷ luật.'],
    ['VOL', 'Các trường hợp nghỉ còn lại. VOL + InVOL = Churn.'],
    ['%TOR tháng', 'Churn ÷ trung bình (Begin, End).'], ['%TOR quý / YTD', 'Churn cả kỳ ÷ trung bình (Begin đầu kỳ, End cuối kỳ).'],
    ['%TOR TB tháng', 'Trung bình cộng %TOR các tháng trong kỳ, dùng để so ngang với %TOR tháng.'], ['Ô đỏ', '%TOR trên 5%.'],
    ...(checks.length ? [[], ['DỮ LIỆU CẦN KIỂM TRA'], ...checks] : []),
  ];
  text.forEach((t, i) => {
    t.forEach((v, k) => { const c = notes.getCell(i + 1, 2 + k); c.value = v; c.font = { name: 'Arial', size: i === 0 ? 13 : 10, bold: k === 0 && i !== 1 }; c.alignment = { wrapText: k > 0, vertical: 'top' }; });
    if (t.length === 1 && i > 1) for (const c of [2, 3]) { notes.getCell(i + 1, c).fill = solid(NAVY); notes.getCell(i + 1, c).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }; }
  });
  return charts;
}
