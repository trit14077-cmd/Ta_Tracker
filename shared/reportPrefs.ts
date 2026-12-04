// Task "Cho mỗi người tự chọn chỉ số muốn xem trong báo cáo" (migration 0073).
// Lưu danh sách mục BỊ ẨN (không lưu mục hiện) để chỉ số mới thêm sau này mặc định vẫn hiện.
// Lưu ở user_preferences.report = {"hidden": ["att", "loss", ...]}, theo tài khoản.

export interface ReportItem {
  id: string;
  label: string;
}

/** 8 thẻ chỉ số đầu trang báo cáo (cùng id với thẻ trong OverviewDashboard). */
export const REPORT_CARDS: ReportItem[] = [
  { id: 'leads', label: 'Leads' },
  { id: 'r1', label: 'Screening Passed (R1)' },
  { id: 'lu', label: 'Line Up (LU)' },
  { id: 'su', label: 'Show Up (SU)' },
  { id: 'r2', label: 'Pass Interview (R2)' },
  { id: 'ob', label: 'Onboard (OB)' },
  { id: 'er', label: 'Joined & Active (ER)' },
  { id: 'att', label: 'Tỷ lệ nghỉ việc (ATT)' },
];

/** Các khối biểu đồ / bảng bên dưới. */
export const REPORT_SECTIONS: ReportItem[] = [
  { id: 'loss', label: 'Lý do mất ứng viên' },
  { id: 'donuts', label: 'Tỷ lệ qua từng bước (biểu đồ tròn)' },
  { id: 'ta', label: 'Biểu đồ theo TA và xu hướng theo tháng' },
  { id: 'perf', label: 'Hiệu suất tuyển dụng theo tháng' },
];

const KNOWN = new Set([...REPORT_CARDS, ...REPORT_SECTIONS].map((i) => i.id));

export interface ReportPrefs {
  hidden: string[];
}

export const DEFAULT_REPORT_PREFS: ReportPrefs = { hidden: [] };

/** Làm sạch dữ liệu đọc từ DB / trình duyệt: chỉ giữ id đã biết, bỏ trùng. Sai kiểu thì về mặc định (hiện tất cả). */
export function cleanReportPrefs(raw: unknown): ReportPrefs {
  if (!raw || typeof raw !== 'object') return { hidden: [] };
  const h = (raw as { hidden?: unknown }).hidden;
  if (!Array.isArray(h)) return { hidden: [] };
  const out: string[] = [];
  for (const v of h) {
    if (typeof v === 'string' && KNOWN.has(v) && !out.includes(v)) out.push(v);
  }
  return { hidden: out };
}

/** Bật/tắt một mục; trả bản mới (không sửa bản cũ). */
export function toggleReportItem(prefs: ReportPrefs, id: string): ReportPrefs {
  if (!KNOWN.has(id)) return prefs;
  return prefs.hidden.includes(id) ? { hidden: prefs.hidden.filter((x) => x !== id) } : { hidden: [...prefs.hidden, id] };
}

export function isShown(prefs: ReportPrefs, id: string): boolean {
  return !prefs.hidden.includes(id);
}
