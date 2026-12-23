// Task 37 (phần 4): Thông báo + Đơn ứng tuyển online trên điện thoại – phần tính toán thuần (test được).
// Thông báo lấy đúng các nguồn của chuông bản máy tính (AlertsBell) + đơn ứng tuyển mới; không có bảng thông báo riêng.
import type { QuickAddValues, SiteOption } from './quickAddLogic.ts';

export type NoticeTone = 'red' | 'amber' | 'blue' | 'green' | 'slate';
export type NoticeAction =
  | { kind: 'stuck' }
  | { kind: 'applications' }
  | { kind: 'approvals' }
  | { kind: 'candidate'; id: number }
  | { kind: 'desktop' }
  | { kind: 'none' };

export interface Notice {
  /** Khóa ổn định: đã đọc = khóa nằm trong danh sách đã xem của máy này. Nội dung đổi (số mới, trạng thái mới) thì khóa đổi. */
  key: string;
  tone: NoticeTone;
  title: string;
  sub: string;
  time: string;
  action: NoticeAction;
}

interface TaskIn {
  id: number;
  title: string;
  due: string;
  due_time: string;
  candidate_id: number | null;
  candidate_code: string;
}
export interface NoticesInput {
  now: Date;
  alerts: {
    counts: { overdue: number; due_soon: number; passed_no_hr: number; missing_docs: number };
    overdue: TaskIn[];
    due_soon: TaskIn[];
  } | null;
  stuck: { today: string; stuck: number; items: { full_name: string; candidate_code: string; state: string; days: number }[] } | null;
  stuckLabel: (state: string) => string;
  rehire: { pending: number; reviewed: { id: number; record_id: number | null; candidate_code: string; full_name: string; status: 'active' | 'rejected'; review_note: string; reviewed_at: string }[] } | null;
  apps: { id: number; full_name: string; created_at: string }[] | null;
  /** Lượt "Nhắc việc" của quản lý nhóm / Admin (0103). */
  nudges?: { id: number; from: string; overdue: number; stuck: number; created_at: string }[];
  /** Admin: đề xuất chờ duyệt mở mục Duyệt. */
  isAdmin: boolean;
}

const ddmm = (iso: string) => (iso ? iso.slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '');

/** "Vừa xong", "12 phút trước", "3 giờ trước", "Hôm qua", "02/12" (theo giờ máy). */
export function timeAgo(iso: string, now: Date): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return '';
  const mins = Math.floor((now.getTime() - d.getTime()) / 60000);
  if (mins < 1) return 'Vừa xong';
  if (mins < 60) return `${mins} phút trước`;
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return `${Math.floor(mins / 60)} giờ trước`;
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Hôm qua';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Danh sách thông báo, việc gấp trước. */
export function buildNotices(x: NoticesInput): Notice[] {
  const out: Notice[] = [];
  for (const g of x.nudges || []) {
    out.push({
      key: `nudge:${g.id}`,
      tone: 'red',
      title: `${g.from} nhắc bạn xử lý công việc`,
      sub: `Việc quá hạn: ${g.overdue} · Hồ sơ kẹt: ${g.stuck}`,
      time: timeAgo(g.created_at, x.now),
      action: g.stuck > 0 ? { kind: 'stuck' } : { kind: 'desktop' },
    });
  }
  if (x.stuck && x.stuck.stuck > 0) {
    const top = x.stuck.items[0];
    out.push({
      key: `stuck:${x.stuck.today}:${x.stuck.stuck}`,
      tone: 'amber',
      title: `${x.stuck.stuck} hồ sơ đang kẹt quá ngưỡng`,
      sub: top ? `Lâu nhất: ${top.full_name || top.candidate_code}, ${x.stuckLabel(top.state)} ${top.days} ngày` : '',
      time: '',
      action: { kind: 'stuck' },
    });
  }
  for (const t of x.alerts?.overdue || []) {
    out.push({
      key: `task:${t.id}:overdue`,
      tone: 'red',
      title: t.title,
      sub: `Quá hạn ${ddmm(t.due)}${t.candidate_code ? ` · ${t.candidate_code}` : ''}`,
      time: ddmm(t.due),
      action: t.candidate_id ? { kind: 'candidate', id: t.candidate_id } : { kind: 'desktop' },
    });
  }
  for (const t of x.alerts?.due_soon || []) {
    out.push({
      key: `task:${t.id}:soon`,
      tone: 'blue',
      title: t.title,
      sub: `Hạn ${ddmm(t.due)}${t.due_time ? ` ${t.due_time}` : ''}${t.candidate_code ? ` · ${t.candidate_code}` : ''}`,
      time: t.due_time || ddmm(t.due),
      action: t.candidate_id ? { kind: 'candidate', id: t.candidate_id } : { kind: 'desktop' },
    });
  }
  const apps = x.apps || [];
  if (apps.length > 0) {
    const newest = apps.reduce((a, b) => (b.created_at > a.created_at ? b : a));
    const maxId = Math.max(...apps.map((a) => a.id));
    const names = apps.slice(0, 2).map((a) => a.full_name).join(', ');
    out.push({
      key: `apps:${maxId}:${apps.length}`,
      tone: 'blue',
      title: `${apps.length} đơn ứng tuyển mới`,
      sub: apps.length > 2 ? `${names}, …` : names,
      time: timeAgo(newest.created_at, x.now),
      action: { kind: 'applications' },
    });
  }
  if (x.rehire && x.rehire.pending > 0) {
    out.push({
      key: `rehire-pending:${x.rehire.pending}`,
      tone: 'red',
      title: `${x.rehire.pending} đề xuất không tuyển lại chờ duyệt`,
      sub: x.isAdmin ? 'Bấm để mở mục Duyệt' : 'Đang chờ Admin duyệt',
      time: '',
      action: x.isAdmin ? { kind: 'approvals' } : { kind: 'none' },
    });
  }
  for (const r of x.rehire?.reviewed || []) {
    out.push({
      key: `rehire:${r.id}:${r.status}`,
      tone: r.status === 'active' ? 'green' : 'slate',
      title: r.status === 'active' ? 'Đề xuất không tuyển lại đã được duyệt' : 'Đề xuất không tuyển lại bị từ chối',
      sub: `${r.full_name}${r.candidate_code ? ` · ${r.candidate_code}` : ''}${r.status === 'rejected' && r.review_note ? ` · ${r.review_note}` : ''}`,
      time: timeAgo(r.reviewed_at, x.now),
      action: r.record_id ? { kind: 'candidate', id: r.record_id } : { kind: 'none' },
    });
  }
  const c = x.alerts?.counts;
  const todo = c ? c.passed_no_hr + c.missing_docs : 0;
  if (c && todo > 0) {
    out.push({
      key: `todo:${c.missing_docs}:${c.passed_no_hr}`,
      tone: 'slate',
      title: `${todo} hồ sơ cần xử lý`,
      sub: `${c.missing_docs} Offer thiếu giấy tờ, ${c.passed_no_hr} đạt R2 chưa có thông tin nhân sự`,
      time: '',
      action: { kind: 'desktop' },
    });
  }
  return out;
}

export function unreadCount(items: Notice[], seen: ReadonlySet<string>): number {
  return items.filter((n) => !seen.has(n.key)).length;
}

/** Thêm khóa đã đọc, giữ tối đa `max` khóa mới nhất (không phình localStorage). */
export function addSeen(seen: readonly string[], keys: readonly string[], max = 300): string[] {
  const set = new Set(seen);
  const out = [...seen];
  for (const k of keys) {
    if (!set.has(k)) {
      set.add(k);
      out.push(k);
    }
  }
  return out.slice(-max);
}

// ---- Đơn ứng tuyển → Thêm nhanh
export interface AppPrefillIn {
  full_name: string;
  phone: string;
  email: string;
  area: string;
  position: string;
  note: string;
}

/**
 * Điền sẵn màn Thêm nhanh từ đơn: tên, SĐT; Vị trí nếu đúng tên trong danh mục; Site nếu "Khu vực mong muốn" trùng tên
 * Site, hoặc trùng Tỉnh mà Tỉnh đó chỉ có 1 Site. Email + ghi chú gửi kèm (không có ô trên điện thoại).
 */
export function applicationPrefill(a: AppPrefillIn, sites: SiteOption[], positions: string[]): { values: Partial<QuickAddValues>; extra: Record<string, string> } {
  const values: Partial<QuickAddValues> = { full_name: a.full_name, phone: a.phone };
  const pos = positions.find((p) => p.toLowerCase() === a.position.trim().toLowerCase());
  if (pos) values.position = pos;
  const area = a.area.trim().toLowerCase();
  if (area) {
    const bySite = sites.find((s) => s.site.toLowerCase() === area);
    const byLoc = sites.filter((s) => s.location.toLowerCase() === area);
    if (bySite) values.site = bySite.site;
    else if (byLoc.length === 1) values.site = byLoc[0].site;
  }
  const extra: Record<string, string> = {};
  if (a.email.trim()) extra.email = a.email.trim();
  if (a.note.trim()) extra.experience_summary = a.note.trim();
  return { values, extra };
}
