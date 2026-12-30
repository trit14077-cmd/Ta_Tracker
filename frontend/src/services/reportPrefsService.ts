// Task "tự chọn chỉ số báo cáo" (0073): lưu danh sách thẻ / khối bị ẩn ở user_preferences.report, theo tài khoản.
// Giống cột hiển thị bảng ứng viên: bản sao trong trình duyệt để hiện ngay, đọc DB rồi cập nhật lại.
import { supabase } from '../lib/supabase.ts';
import { cleanReportPrefs, DEFAULT_REPORT_PREFS, type ReportPrefs } from '../../../shared/reportPrefs.ts';

const KEY = 'ta_report_prefs_v1';
const SYNCED_KEY = 'ta_report_prefs_synced';

export const reportPrefsService = {
  /** Bản sao trong trình duyệt (đọc đồng bộ để không nháy khi mở màn hình). */
  peek(): ReportPrefs {
    try {
      const v = localStorage.getItem(KEY);
      return v ? cleanReportPrefs(JSON.parse(v)) : DEFAULT_REPORT_PREFS;
    } catch {
      return DEFAULT_REPORT_PREFS;
    }
  },

  async get(): Promise<ReportPrefs> {
    const { data, error } = await supabase.from('user_preferences').select('report').maybeSingle();
    // DB chưa có cột (chưa áp 0073) hoặc lỗi mạng: dùng bản trong trình duyệt
    if (error) return this.peek();
    const local = this.peek();
    const prefs = data ? cleanReportPrefs(data.report) : local;
    try {
      // Bản cũ chỉ ghi được vào trình duyệt: lần đầu, tài khoản chưa có lựa chọn thì đưa bản trong trình duyệt lên.
      if (localStorage.getItem(SYNCED_KEY) !== '1' && local.hidden.length > 0 && prefs.hidden.length === 0) {
        this.set(local);
        return local;
      }
      localStorage.setItem(SYNCED_KEY, '1');
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
      // trình duyệt chặn lưu trữ: chỉ không nhớ bản sao
    }
    return prefs;
  },

  /** Lưu ngay bản sao, ghi DB phía sau. */
  set(prefs: ReportPrefs): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
      localStorage.setItem(SYNCED_KEY, '1');
    } catch {
      // bỏ qua
    }
    // Phải await: câu lệnh supabase-js chỉ gửi đi khi được await / then.
    void (async () => {
      const { data } = await supabase.auth.getUser();
      if (data.user) await supabase.from('user_preferences').upsert({ user_id: data.user.id, report: prefs });
    })().catch(() => undefined);
  },
};
