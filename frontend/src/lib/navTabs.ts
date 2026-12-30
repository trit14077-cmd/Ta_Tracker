// Quyền xem tab (migration 0083) và hạn chế của Intern.
// Không import authService: file này được test ở gốc repo, nơi chưa có kiểu của Vite và Supabase.
interface TabUser { role: 'admin' | 'pic'; pic_code?: string | null; allowed_tabs?: string[] | null }

/** Các tab Admin có thể tick cho TA/Intern. Tab chỉ dành cho Admin (Nhập Excel, DC Hub, Drop-list, Tài khoản, Không tuyển lại) không nằm ở đây. */
export const SELECTABLE_TABS: { id: string; label: string }[] = [
  { id: 'overview', label: 'Tổng quan' },
  { id: 'candidates', label: 'Ứng viên' },
  { id: 'tasks', label: 'Công việc' },
  { id: 'calendar', label: 'Lịch' },
  { id: 'targets', label: 'Chỉ tiêu' },
  { id: 'hiring_requests', label: 'Yêu cầu tuyển dụng' },
  { id: 'hr_profiles', label: 'Hồ sơ nhân sự' },
  { id: 'reports', label: 'Báo cáo' },
  { id: 'follow_wd', label: 'Theo dõi WD' },
  { id: 'seat_codes', label: 'Mã ghế' },
  { id: 'cnb_ob', label: 'Chốt OB / CnB' },
  { id: 'bonus', label: 'Bonus' },
  { id: 'interview_flow', label: 'Interview Flow' },
  { id: 'hiring_operation', label: 'Hiring Operation' },
  { id: 'ctv', label: 'CTV' },
  { id: 'ffm', label: 'FFM' },
  { id: 'audit', label: 'Nhật ký' },
];

/** Quyền riêng, mặc định không ai có: phải tick mới thấy, kể cả khi tài khoản dùng tab mặc định. Máy chủ cũng chặn (0130, 0134). */
export const EXTRA_RIGHTS: { id: string; label: string }[] = [
  { id: 'attrition_raw', label: 'Attrition: Data raw' },
  { id: 'jd_pages', label: 'Trang tuyển dụng (JD)' }, // tab riêng trên menu
];

/** Mã PIC của Intern, ví dụ "Intern23-NM.Linh" (giống INTERN_PIC_RE ở Edge admin-users). */
const INTERN_PIC_RE = /^Intern\d+-/;

export type StaffKind = 'admin' | 'ta' | 'intern';
export const staffKind = (u: Pick<TabUser, 'role' | 'pic_code'>): StaffKind =>
  u.role === 'admin' ? 'admin' : INTERN_PIC_RE.test(u.pic_code ?? '') ? 'intern' : 'ta';
export const STAFF_LABEL: Record<StaffKind, string> = { admin: 'Admin', ta: 'TA', intern: 'Intern' };

/** Tab của Intern khi Admin chưa tick riêng. */
export const INTERN_DEFAULT_TABS: readonly string[] = ['overview', 'candidates', 'tasks', 'calendar', 'interview_flow'];

/** Tab được xem khi allowed_tabs là NULL: TA thấy hết, Intern chỉ bộ cơ bản. */
export const defaultTabs = (u: Pick<TabUser, 'role' | 'pic_code'>): string[] =>
  staffKind(u) === 'intern' ? [...INTERN_DEFAULT_TABS] : SELECTABLE_TABS.map((t) => t.id);

/** Tab có được hiện cho tài khoản này không. Admin thấy hết; Hướng dẫn và Góp ý luôn hiện. */
export function canSeeTab(u: TabUser, id: string): boolean {
  if (u.role === 'admin' || id === 'guide' || id === 'help') return true;
  if (EXTRA_RIGHTS.some((r) => r.id === id)) return u.allowed_tabs?.includes(id) ?? false;
  return (u.allowed_tabs ?? defaultTabs(u)).includes(id);
}
