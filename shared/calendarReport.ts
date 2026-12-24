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

/** Lọc theo loại và kết quả; chuỗi rỗng = lấy hết. */
export function filterCalendar<T extends { kind: string; status?: string }>(events: T[], kind: string, result: string): T[] {
  return events.filter((e) => (!kind || e.kind === kind) && (!result || resultGroup(e) === result));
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

const dmy = (iso: string) => iso.split('-').reverse().join('/');
const FORM_HEAD = ['Họ tên', 'SĐT', 'Vị trí', 'Kho', 'Ngày', 'Giờ'];
const formCells = (e: CalendarItem) => [e.full_name || e.title, showPhone(e.phone), e.position || '', e.site || '', dmy(e.date), e.time];

/** Bảng Excel "Báo kho": đúng 6 cột của mẫu gửi kho. */
export const reportSheet = (rows: CalendarItem[]): string[][] => [FORM_HEAD, ...rows.map(formCells)];

/** Bảng Excel của lịch đang xem: 6 cột mẫu, rồi loại, TA, kết quả, nội dung (việc / sự kiện). Xếp theo ngày, giờ. */
export function calendarSheet(events: (CalendarItem & { pic: string })[], kindLabel: (kind: string) => string): string[][] {
  const key = (e: CalendarItem) => `${e.date} ${timeKey(e.time)}`;
  const rows = events.slice().sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  return [
    [...FORM_HEAD, 'Loại', 'TA', 'Kết quả', 'Nội dung'],
    ...rows.map((e) => [...formCells(e), kindLabel(e.kind), e.pic, e.status || '', e.kind === 'task' || e.kind === 'event' ? e.title : '']),
  ];
}

/** Tên file không dấu: "Bao_kho_FMCG_Hau_Giang_2026-12-23.xlsx". */
export const calendarFileName = (parts: string[]) =>
  `${parts.filter(Boolean).join('_').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9-]+/g, '_')}.xlsx`;
