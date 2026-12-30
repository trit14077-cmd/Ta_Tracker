import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { ATTRITION_FIELDS, torData, type SavedCase } from '../../shared/attrition.ts';
import { parseChurnTable, type FfmChurnRow } from '../../shared/ffmChurn.ts';
import { torBlocks, torColumns } from '../../shared/torReport.ts';
import { fillTorWorkbook } from '../../shared/torWorkbook.ts';
import { addXlsxCharts } from '../../shared/xlsxCharts.ts';

const row = (month: number, dept: string, region: string, dc: string, b: number, e: number): FfmChurnRow => ({ month, dept, region, dc, ord: 1, actual_begin: b, actual_end: e, ob: 2, churn: 9 });
const rows = [1, 2, 3, 4].flatMap((m) => [
  row(m, 'Ambient Retail', 'Miền Bắc', 'Retail Hưng Yên', 100, 100), row(m, 'Ambient Retail', 'Miền Nam', 'Retail Cần Thơ', 50, 50), row(m, 'Head Office', 'Miền Nam', 'Head Office', 20, 20),
]);
const counts = [1, 2, 3, 4].map((month) => ({ month, site: 'Retail Hưng Yên', leavers: 10, voluntary: 8, interns: 0, no_title: 0 }));
const data = torData(rows, counts, 2026, new Date(2027, 0, 5));
type F = { formula: string; result: unknown };

describe('báo cáo TOR', () => {
  it('cột: quý có YTD ghi rõ khoảng tháng; tháng có thêm YTD', () => {
    expect(torColumns([1, 2, 3, 4], 2026, 'quarter').map((c) => c.label)).toEqual(["Q1'26", "Q2'26", "YTD'26 (Jan–Apr)"]);
    expect(torColumns([1, 2], 2026, 'month').map((c) => c.label)).toEqual(["Jan'26", "Feb'26", "YTD'26 (Jan–Feb)"]);
  });
  it('khối: bảng tổng trước, rồi từng Dept có số', () => {
    const b = torBlocks(data, 2026);
    expect(b.map((x) => x.title)).toEqual(['CHURN 2026', 'AMBIENT RETAIL', 'HEAD OFFICE']);
    expect(b[1].rows.map((r) => (r.kind === 'gap' ? '' : r.lead.join('/')))).toEqual(['North/Retail Hưng Yên', 'Total North/', 'South/Retail Cần Thơ', 'Total South/', 'Total Ambient Retail/']);
  });
  it('Excel: tổng và %TOR là công thức, kết quả đúng; biểu đồ được chèn; danh sách tên chỉ có khi chọn', async () => {
    const wb = new ExcelJS.Workbook();
    const charts = fillTorWorkbook(wb, { data, year: 2026, asof: '05/01/2027', leavers: null });
    expect(wb.worksheets.map((w) => w.name)).toEqual(['TOR_byquarter', 'TOR_byquarter_TB', 'TOR_bymonth', 'Notes & Assumptions']);
    const find = (s: string) => { const ws = wb.getWorksheet(s)!; let n = 0; ws.eachRow((r, i) => { if (r.getCell(2).value === 'Total Nation Wide') n = i; }); return ws.getRow(n); };
    const q = find('TOR_byquarter'), avg = find('TOR_byquarter_TB'), m = find('TOR_bymonth');
    expect((q.getCell(8).value as F).result).toBe(30);
    expect((q.getCell(9).value as F).result).toBeCloseTo(30 / 170);
    expect((q.getCell(11).value as F).result).toBe(6);
    expect((avg.getCell(9).value as F).formula).toContain('AVERAGE(TOR_bymonth!I');
    expect((avg.getCell(9).value as F).result).toBeCloseTo(10 / 170);
    expect((m.getCell(5).value as F).formula).toMatch(/^E\d+\+E\d+$/);
    expect(charts.map((c) => [c.sheet, c.kind])).toEqual([[1, 'line'], [1, 'bar'], [2, 'line'], [2, 'bar'], [3, 'line']]);
    const zip = await JSZip.loadAsync(await wb.xlsx.writeBuffer());
    await addXlsxCharts(zip, charts);
    expect(Object.keys(zip.files).filter((f) => /charts\/chart\d+\.xml$/.test(f))).toHaveLength(5);
    expect(await zip.file('xl/worksheets/sheet1.xml')!.async('string')).toContain('<drawing ');
    const again = new ExcelJS.Workbook();
    await again.xlsx.load(await zip.generateAsync({ type: 'arraybuffer' }));
    expect(again.worksheets).toHaveLength(4);

    const named = new ExcelJS.Workbook();
    const one = { id: 1, ...Object.fromEntries(ATTRITION_FIELDS.map((f) => [f.key, ''])), emp_code: 'T1', leave_date: '2026-02-01' } as unknown as SavedCase;
    fillTorWorkbook(named, { data, year: 2026, asof: '05/01/2027', leavers: [one] });
    expect(named.getWorksheet('Attrition list')!.getCell('A2').value).toBe('T1');
  });
  it('chưa có Data raw: không ghi VOL / InVOL', () => {
    const wb = new ExcelJS.Workbook();
    fillTorWorkbook(wb, { data: torData(rows, null, 2026, new Date(2027, 0, 5)), year: 2026, asof: '', leavers: null });
    const r = wb.getWorksheet('TOR_byquarter')!.getRow(4);
    expect([r.getCell(10).value, r.getCell(11).value, r.getCell(12).value]).toEqual([null, null, null]);
  });
  it('dán được tab TOR_bymonth của file TOR_TSC', () => {
    const t = parseChurnTable([['', 'CHURN 2026 _MoM', '', '', "Jan'26"], ['', 'Dept', 'Region', '', 'Begin', 'End', 'OB ', 'Churn '], ['', 'Ambient Retail', 'Total North', '', '9', '9', '9', '9'],
      ['', 'AMBIENT RETAIL', '', '', "Jan'26"], ['', 'Region', 'DC', '', 'Begin', 'End', 'OB ', 'Churn '], ['', 'North', 'DC Hưng Yên', '', '100', '98', '3', '5']]);
    expect(t).toMatchObject({ year: 2026, rows: [{ month: 1, dept: 'Ambient Retail', region: 'Miền Bắc', dc: 'Retail Hưng Yên', actual_begin: 100, actual_end: 98, ob: 3, churn: 5 }] });
  });
});
