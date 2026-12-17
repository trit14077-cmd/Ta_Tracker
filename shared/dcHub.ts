// DC Hub (migration 0080): sổ nhân sự theo DC. Hàm thuần, không phụ thuộc React/Supabase.
// Mỗi dòng dc_staff là một giai đoạn của một người ở một DC + vị trí; chuyển / thăng tiến đóng dòng cũ và mở dòng mới.

import type { FfmPosition } from './ffm.ts';
import type { FfmTransfer } from './ffmTransfer.ts';

export const DC_HUB_DOMAIN = 'thesupra-masangroup.vn';
/** Tên miền con đã dùng cho việc khác: không phải hub của DC nào. */
const RESERVED_SUBDOMAINS = ['recruitment', 'tracker', 'ta-api', 'api', 'www', 'gcp-test'];

/** Địa chỉ trang hub của một DC. */
export const dcHubUrl = (slug: string) => `https://${slug}.${DC_HUB_DOMAIN}`;

/** "retailhungyen.thesupra-masangroup.vn" → "retailhungyen"; tên miền của app hoặc tên miền khác → null. */
export function hubSlugFromHost(hostname: string): string | null {
  const host = hostname.toLowerCase();
  const sub = host.endsWith(`.${DC_HUB_DOMAIN}`) ? host.slice(0, -DC_HUB_DOMAIN.length - 1) : '';
  return /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(sub) && !RESERVED_SUBDOMAINS.includes(sub) ? sub : null;
}

/** Các mục Admin bật / tắt được cho từng DC (0088). Giữ giống danh sách trong migration 0088. */
export const DC_HUB_TABS = [
  ['staff', 'Nhân sự'], ['inout', 'Ra / Vào'], ['transfers', 'Thuyên chuyển'], ['promotions', 'Thăng tiến'],
  ['ffm', 'FFM'], ['requests', 'Yêu cầu tuyển'], ['interviews', 'Phỏng vấn'],
] as const;
export type DcHubTab = (typeof DC_HUB_TABS)[number][0];

/** hidden_tabs không có khi máy chủ chưa áp 0088. */
export interface DcHub { id: number; code: string; name: string; subdomain: string; ffm_site: string; enabled: boolean; hidden_tabs?: DcHubTab[] }
export type DcHubInput = Omit<DcHub, 'id'> & { id?: number };

export type DcMoveKind = 'resign' | 'transfer' | 'promotion';
export interface DcStaff {
  id: number;
  hub_id: number;
  emp_code: string;
  full_name: string;
  position: string;
  rank: string;
  start_date: string; // YYYY-MM-DD
  start_kind: 'hire' | 'transfer' | 'promotion';
  end_date: string | null;
  end_kind: DcMoveKind | null;
  end_reason: string;
  prev_id: number | null;
}
export interface DcStaffRow { code: string; name: string; position: string; rank: string; start: string }

export const DC_RESIGN_REASONS = ['Lý do cá nhân', 'Chuyển sang công ty khác', 'Thu nhập', 'Ca làm không phù hợp', 'Nghỉ không báo trước', 'Không qua thử việc'] as const;

export const emptyHubInput = (): DcHubInput => ({ code: '', name: '', subdomain: '', ffm_site: '', enabled: false });

export function validateHub(h: DcHubInput, others: DcHub[]): string {
  const code = h.code.trim().toUpperCase();
  const sub = h.subdomain.trim().toLowerCase();
  if (!/^[A-Z0-9]{2,8}$/.test(code)) return 'Mã DC gồm 2–8 chữ cái không dấu hoặc số.';
  if (!h.name.trim()) return 'Chưa nhập tên DC.';
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(sub)) return 'Tên miền con chỉ gồm chữ thường không dấu, số và dấu gạch ngang.';
  if (RESERVED_SUBDOMAINS.includes(sub)) return 'Tên miền con này đã dùng cho việc khác.';
  const rest = others.filter((o) => o.id !== h.id);
  if (rest.some((o) => o.code === code)) return 'Mã DC này đã dùng cho DC khác.';
  if (rest.some((o) => o.subdomain === sub)) return 'Tên miền con này đã dùng cho DC khác.';
  return '';
}

/** "05/01/2026" (ngày/tháng/năm) hoặc "2026-01-05" → "2026-01-05"; không phải ngày thật → ''. */
export function parseDcDate(raw: string): string {
  const s = raw.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  const vn = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (!iso && !vn) return '';
  const [y, m, d] = iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3])] : [Number(vn![3]), Number(vn![2]), Number(vn![1])];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return '';
  return date.toISOString().slice(0, 10);
}

/** Dán từ Google Sheets / Excel: Mã NV, Họ tên, Vị trí, Rank, Ngày vào. Dòng tiêu đề (nếu có) được bỏ qua. */
export function parseStaffPaste(text: string, today: string): { rows: DcStaffRow[]; errors: { line: number; message: string }[] } {
  const rows: DcStaffRow[] = [];
  const errors: { line: number; message: string }[] = [];
  const seen = new Set<string>();
  const lines = text.replace(/\r/g, '').split('\n');
  let first = true;
  lines.forEach((raw, i) => {
    if (!raw.trim()) return;
    const [code = '', name = '', position = '', rank = '', date = ''] = raw.split('\t').map((c) => c.replace(/\s+/g, ' ').trim());
    const start = parseDcDate(date);
    const isHeader = first && !start && /^(mã|ma|employee|staff|code)/i.test(code);
    first = false;
    if (isHeader) return;
    const row = { code: code.toUpperCase(), name, position, rank: rank.toUpperCase(), start };
    let message = '';
    if (!row.code || !row.name || !row.position) message = 'Thiếu mã NV, họ tên hoặc vị trí.';
    else if (row.code.length > 30 || row.name.length > 100 || row.position.length > 100 || row.rank.length > 10) message = 'Có ô dài quá giới hạn.';
    else if (!start) message = 'Ngày vào phải theo dạng ngày/tháng/năm.';
    else if (start > today) message = 'Ngày vào ở tương lai.';
    else if (seen.has(row.code)) message = 'Mã NV bị lặp trong danh sách dán.';
    if (message) errors.push({ line: i + 1, message });
    else { seen.add(row.code); rows.push(row); }
  });
  return { rows, errors };
}

export type DcStatus = 'active' | 'resigned' | 'transferred';
export const DC_STATUS_LABELS: Record<DcStatus, string> = { active: 'Đang làm', resigned: 'Đã nghỉ', transferred: 'Đã chuyển đi' };

/** Danh sách nhân sự của một DC: mỗi người một dòng (dòng mới nhất tại DC đó), bỏ dòng vị trí cũ đã thăng tiến. */
export function staffOfHub(all: DcStaff[], hubId: number): DcStaff[] {
  const latest = new Map<string, DcStaff>();
  for (const s of all) {
    if (s.hub_id !== hubId) continue;
    const cur = latest.get(s.emp_code);
    if (!cur || s.id > cur.id) latest.set(s.emp_code, s);
  }
  return [...latest.values()].sort((a, b) => a.emp_code.localeCompare(b.emp_code));
}

export const statusOf = (s: DcStaff): DcStatus => (!s.end_date ? 'active' : s.end_kind === 'transfer' ? 'transferred' : 'resigned');

export interface DcMovement {
  /** Dòng mới nhất do thao tác này tạo ra / đóng lại: dùng để hoàn tác. */
  staff: DcStaff;
  kind: 'hire' | 'resign' | 'transfer_in' | 'transfer_out' | 'promotion';
  date: string;
  /** Vị trí / DC trước đó, hoặc nơi chuyển đến. */
  other: DcStaff | null;
  canUndo: boolean;
}

/** Biến động của một DC, mới nhất trước. */
export function movementsOfHub(all: DcStaff[], hubId: number): DcMovement[] {
  const byId = new Map(all.map((s) => [s.id, s]));
  const next = new Map(all.filter((s) => s.prev_id !== null).map((s) => [s.prev_id!, s]));
  const lastId = new Map<string, number>();
  for (const s of all) lastId.set(s.emp_code, Math.max(lastId.get(s.emp_code) ?? 0, s.id));
  const out: DcMovement[] = [];
  // Hoàn tác luôn là thao tác cuối: dòng đã nghỉ thì chỉ nút ở dòng "Nghỉ việc" được bấm.
  const push = (m: Omit<DcMovement, 'canUndo'>) =>
    out.push({ ...m, canUndo: lastId.get(m.staff.emp_code) === m.staff.id && (m.kind === 'resign' || !m.staff.end_date) });
  for (const s of all) {
    const prev = s.prev_id === null ? null : byId.get(s.prev_id) ?? null;
    if (s.hub_id === hubId) {
      if (s.start_kind === 'hire') push({ staff: s, kind: 'hire', date: s.start_date, other: null });
      else if (s.start_kind === 'transfer') push({ staff: s, kind: 'transfer_in', date: s.start_date, other: prev });
      else push({ staff: s, kind: 'promotion', date: s.start_date, other: prev });
      if (s.end_kind === 'resign') push({ staff: s, kind: 'resign', date: s.end_date!, other: null });
    }
    if (prev && prev.hub_id === hubId && s.start_kind === 'transfer') push({ staff: s, kind: 'transfer_out', date: s.start_date, other: prev });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.staff.id - a.staff.id);
}

/** Rank mới có cao hơn không (1A cao nhất). Thiếu rank ở một bên thì không chặn. */
export const isHigherRank = (from: string, to: string): boolean => !from || !to || to.toUpperCase() <= from.toUpperCase();

export interface DcAccount { user_id: string; hub_id: number; username: string; active: boolean }
export type DcRequestStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';
/** Yêu cầu tuyển DC gửi (0082). state: trạng thái dòng bên tab Yêu cầu tuyển dụng sau khi duyệt. */
export interface DcRequest {
  id: number; position: string; rank: string; hc: number; need_by: string | null; note: string;
  status: DcRequestStatus; decision_note: string; created: string; state: 'open' | 'hold' | 'canceled' | null;
}
/** Ứng viên TA đã gắn vào yêu cầu của DC (không kèm liên hệ). request = DcRequest.id. */
export interface DcCandidate {
  request: number; name: string; source: string;
  r1_date: string | null; r1_time: string; r1_status: string;
  r2_date: string | null; r2_time: string; r2_status: string;
  ob_date: string | null; ob_status: string;
}
/** Kết quả RPC dc_hub_view: hub của người đăng nhập. ffm / requests / candidates chỉ có khi máy chủ đã áp 0082. */
export interface DcHubViewData {
  hub: { id: number; code: string; name: string; ffm_site?: string; hidden_tabs?: DcHubTab[] };
  hubs: { id: number; name: string }[];
  staff: DcStaff[];
  ffm?: { year: number | null; positions: FfmPosition[]; transfers: FfmTransfer[] };
  requests?: DcRequest[];
  candidates?: DcCandidate[];
}

export const DC_MOVE_LABELS: Record<DcMovement['kind'], string> = {
  hire: 'Nhận việc', resign: 'Nghỉ việc', transfer_in: 'Chuyển đến', transfer_out: 'Chuyển đi', promotion: 'Thăng tiến',
};

/** Ngày đầu tuần (thứ Hai) chứa ngày đã cho, dạng YYYY-MM-DD. */
export function weekStart(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Số đang làm và số vào / rời DC trong tuần này, tháng này (thuyên chuyển tính cả hai chiều, thăng tiến không tính). */
export function hubStats(all: DcStaff[], hubId: number, today: string) {
  const moves = movementsOfHub(all, hubId);
  const count = (kinds: DcMovement['kind'][], from: string) => moves.filter((m) => kinds.includes(m.kind) && m.date >= from && m.date <= today).length;
  const week = weekStart(today);
  const month = `${today.slice(0, 7)}-01`;
  return {
    active: staffOfHub(all, hubId).filter((s) => !s.end_date).length,
    inWeek: count(['hire', 'transfer_in'], week),
    outWeek: count(['resign', 'transfer_out'], week),
    inMonth: count(['hire', 'transfer_in'], month),
    outMonth: count(['resign', 'transfer_out'], month),
  };
}

/** Tổng Request và Actual End của các vị trí theo từng tuần (cho biểu đồ trên trang hub). */
export function weekSeries(positions: FfmPosition[], weeks: string[]): { week: string; request: number; actual: number }[] {
  const num = (v: unknown) => (typeof v === 'number' ? v : 0);
  return weeks.map((week) => ({
    week,
    request: positions.reduce((n, p) => n + num(p.weeks[week]?.request), 0),
    actual: positions.reduce((n, p) => n + num(p.weeks[week]?.actual_end), 0),
  }));
}
