// Lịch tuyển dụng: lọc theo kho và bảng "Báo kho" (chụp gửi kho: bao nhiêu người phỏng vấn, vị trí nào).
export interface CalendarItem {
  id: string;
  kind: string;
  date: string;
  time: string;
  title: string;
  status?: string;
  candidate_id: number;
  full_name: string;
  phone?: string;
  position?: string;
  site?: string;
}

const INTERVIEW = new Set(['r1', 'r2', 'interview']);
const people = (list: CalendarItem[]) => new Set(list.map((e) => e.candidate_id)).size;

/** Số ứng viên khác nhau theo từng kho, kho xếp theo tên. */
export function sitePeople(events: CalendarItem[]): { site: string; people: number }[] {
  const m = new Map<string, CalendarItem[]>();
  for (const e of events) {
    if (!e.candidate_id || !e.site) continue;
    m.set(e.site, [...(m.get(e.site) || []), e]);
  }
  return [...m].map(([site, list]) => ({ site, people: people(list) })).sort((a, b) => a.site.localeCompare(b.site, 'vi'));
}

/** SĐT bị Sheet cắt số 0 đầu (9 chữ số) thì thêm lại. */
export const showPhone = (p?: string) => {
  const s = (p || '').trim();
  return /^[1-9]\d{8}$/.test(s) ? `0${s}` : s;
};

export type ResultGroup = 'pass' | 'fail' | 'wait';
/** Nhóm kết quả để lọc và tô màu: chưa có kết quả tính là Chờ; sự kiện riêng không có kết quả. */
export const resultGroup = (e: { kind: string; status?: string }): ResultGroup | null => {
  if (/^(Passed|Joined|Accepted|Xong)$/.test(e.status || '')) return 'pass';
  if (/^(Failed|Canceled|Noshow)$/.test(e.status || '')) return 'fail';
  return e.kind === 'event' ? null : 'wait';
};

/** Lọc theo loại và kết quả; tập rỗng = lấy hết. */
export function filterCalendar<T extends { kind: string; status?: string }>(events: T[], kinds: ReadonlySet<string>, results: ReadonlySet<ResultGroup>): T[] {
  return events.filter((e) => {
    const g = resultGroup(e);
    return (!kinds.size || kinds.has(e.kind)) && (!results.size || (g !== null && results.has(g)));
  });
}

/** Khóa xếp theo giờ: "9:00" trước "14:00", chưa có giờ ở cuối ngày. */
export const timeKey = (time: string) => (time || '99:99').padStart(5, '0');

/** Các buổi phỏng vấn để báo kho: bỏ buổi đã hủy, xếp theo ngày, giờ (chưa có giờ xếp cuối ngày). */
export function siteReport<T extends CalendarItem>(events: T[], site = '') {
  const all = events.filter((e) => INTERVIEW.has(e.kind) && e.candidate_id && (!site || e.site === site));
  const rows = all.filter((e) => e.status !== 'Canceled');
  const key = (e: T) => `${e.date} ${timeKey(e.time)}`;
  rows.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : a.full_name.localeCompare(b.full_name, 'vi')));
  const byPos = new Map<string, T[]>();
  for (const e of rows) byPos.set(e.position || '', [...(byPos.get(e.position || '') || []), e]);
  const positions = [...byPos]
    .map(([position, list]) => ({ position, people: people(list) }))
    .sort((a, b) => b.people - a.people || a.position.localeCompare(b.position, 'vi'));
  return { rows, people: people(rows), positions, canceled: all.length - rows.length };
}
