// Bộ chọn khoảng ngày 2 tháng (giao diện mới, PR2): phần tính lịch, không phụ thuộc React.
// Ngày dạng ISO "YYYY-MM-DD" để so sánh chuỗi được; tuần bắt đầu từ thứ Hai.

export type CalendarCell = { iso: string; day: number; inMonth: boolean };

const pad = (n: number) => String(n).padStart(2, '0');

export function isoOf(year: number, month0: number, day: number): string {
  const d = new Date(Date.UTC(year, month0, day));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Lưới 6 tuần x 7 ngày của một tháng (month0: 0–11), có ngày của tháng trước/sau để đủ ô. */
export function monthGrid(year: number, month0: number): CalendarCell[] {
  const first = new Date(Date.UTC(year, month0, 1));
  const lead = (first.getUTCDay() + 6) % 7; // thứ Hai = 0
  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(Date.UTC(year, month0, 1 - lead + i));
    cells.push({
      iso: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
      day: d.getUTCDate(),
      inMonth: d.getUTCMonth() === ((month0 % 12) + 12) % 12,
    });
  }
  return cells;
}

/** Cộng tháng, trả về { year, month0 }. */
export function addMonths(year: number, month0: number, delta: number): { year: number; month0: number } {
  const t = year * 12 + month0 + delta;
  return { year: Math.floor(t / 12), month0: ((t % 12) + 12) % 12 };
}

/** Bấm một ngày: chưa có đầu hoặc đã đủ 2 đầu → bắt đầu khoảng mới; đang chờ đầu cuối → chốt, tự đảo nếu bấm ngày sớm hơn. */
export function pickDay(range: { from: string; to: string }, iso: string): { from: string; to: string } {
  if (!range.from || range.to) return { from: iso, to: '' };
  return iso < range.from ? { from: iso, to: range.from } : { from: range.from, to: iso };
}

export type RangeTone = 'end' | 'in' | '';

/** Ô lịch thuộc phần nào của khoảng (hover = ngày đang rê chuột khi mới chọn đầu). */
export function rangeTone(iso: string, from: string, to: string, hover = ''): RangeTone {
  if (!from) return '';
  const end = to || hover;
  if (iso === from || (to && iso === to)) return 'end';
  if (!end) return '';
  const [a, b] = end < from ? [end, from] : [from, end];
  return iso > a && iso < b ? 'in' : iso === end && !to ? 'in' : '';
}

/** Khoảng nhanh tính từ ngày hôm nay (ISO). */
export function presetRange(kind: 'today' | 'last7' | 'thisMonth' | 'lastMonth', todayIso: string): { from: string; to: string } {
  const [y, m, d] = todayIso.split('-').map(Number);
  if (kind === 'today') return { from: todayIso, to: todayIso };
  if (kind === 'last7') return { from: isoOf(y, m - 1, d - 6), to: todayIso };
  if (kind === 'thisMonth') return { from: isoOf(y, m - 1, 1), to: isoOf(y, m, 0) };
  return { from: isoOf(y, m - 2, 1), to: isoOf(y, m - 1, 0) };
}
