// Tab Attrition: danh sách người nghỉ việc (migration 0130) và số đếm theo tháng cho %TOR.
import { supabase } from '../lib/supabase.ts';
import { ATTRITION_FIELDS, type AttritionField, type LeaverCount, type MergePlan, type SavedCase } from '../../../shared/attrition.ts';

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

  async setField(id: number, field: AttritionField, value: string): Promise<void> {
    const { error } = await supabase.rpc('attrition_set', { p_id: id, p_field: field, p_value: value });
    if (error) throw new Error(error.message);
  },
};
