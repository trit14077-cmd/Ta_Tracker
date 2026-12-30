// Tab Attrition: danh sách người nghỉ việc (migration 0130) và số đếm theo tháng cho %TOR.
import { supabase } from '../lib/supabase.ts';
import { ATTRITION_FIELDS, type AttritionField, type LeaverCount, type MergePlan, type SavedCase, type TorData } from '../../../shared/attrition.ts';
import { fillTorWorkbook } from '../../../shared/torWorkbook.ts';
import { addXlsxCharts } from '../../../shared/xlsxCharts.ts';
import { saveBlob } from './xlsxDownload.ts';

const PAGE = 1000;

export const attritionService = {
  /** Số đếm không có tên người. null: máy chủ chưa có migration 0130. */
  async counts(year: number): Promise<LeaverCount[] | null> {
    const { data, error } = await supabase.rpc('attrition_month_counts', { p_year: year });
    return error ? null : ((data ?? []) as LeaverCount[]);
  },

  async list(): Promise<SavedCase[]> {
    const cols = ['id', ...ATTRITION_FIELDS.map((f) => f.key)].join(',');
    const out: SavedCase[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase.from('attrition_cases').select(cols)
        .order('leave_date', { ascending: false }).order('id').range(from, from + PAGE - 1);
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as unknown as Record<string, string | number | null>[];
      out.push(...rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v ?? ''])) as unknown as SavedCase));
      if (rows.length < PAGE) return out;
    }
  },

  /** Đọc file Excel / CSV thành các ô. File nhiều tab thì lấy tab tên "Attrition", không có thì tab đầu. */
  async readFile(file: File): Promise<unknown[][]> {
    const XLSX = await import('xlsx');
    const buf = await file.arrayBuffer();
    const names = XLSX.read(buf, { type: 'array', bookSheets: true }).SheetNames;
    const name = names.find((n) => n.trim().toLowerCase() === 'attrition') ?? names[0];
    // CSV để nguyên chữ (raw), không thì ngày dd/mm bị đọc thành mm/dd.
    const book = XLSX.read(buf, { type: 'array', sheets: name, cellDates: false, raw: /\.csv$/i.test(file.name) });
    return XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1, defval: '', raw: true, blankrows: true });
  },

  async merge(plan: Pick<MergePlan, 'inserts' | 'fills'>): Promise<{ added: number; filled: number }> {
    const { data, error } = await supabase.rpc('attrition_merge', { p_inserts: plan.inserts, p_fills: plan.fills });
    if (error) throw new Error(error.message);
    return data as { added: number; filled: number };
  },

  /** Xuất báo cáo TOR ra Excel. names: kèm danh sách người nghỉ của năm (chỉ người có quyền Data raw đọc được). */
  async exportTor(data: TorData, year: number, names: boolean, source?: string): Promise<void> {
    const [{ default: ExcelJS }, { default: JSZip }, all] = await Promise.all([import('exceljs'), import('jszip'), names ? attritionService.list() : null]);
    const day = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    const wb = new ExcelJS.Workbook();
    const charts = fillTorWorkbook(wb, { data, year, source, asof: day.split('-').reverse().join('/'), leavers: all?.filter((c) => c.leave_date.startsWith(`${year}-`)) ?? null });
    const zip = await JSZip.loadAsync(await wb.xlsx.writeBuffer());
    await addXlsxCharts(zip, charts);
    saveBlob(`TOR_TSC_${year}_${day.replace(/-/g, '')}.xlsx`, await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' }));
  },

  async setField(id: number, field: AttritionField, value: string): Promise<void> {
    const { error } = await supabase.rpc('attrition_set', { p_id: id, p_field: field, p_value: value });
    if (error) throw new Error(error.message);
  },
};
