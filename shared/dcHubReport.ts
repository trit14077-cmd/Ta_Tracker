// Số tính cho trang hub của DC: vào / ra theo kỳ, kết quả phỏng vấn, tiến độ yêu cầu tuyển. Hàm thuần.
import { weekStart, type DcCandidate, type DcRequest, type DcStaff } from './dcHub.ts';
import { isoWeek } from './ffm.ts';

export type DcPeriodMode = 'month' | 'week';
export interface DcPeriod {
  label: string; from: string; to: string;
  begin: number; hire: number; transferIn: number; quit: number; transferOut: number; end: number;
  /** Nghỉ việc / trung bình đầu kỳ và cuối kỳ; null khi không có người. */
  quitRate: number | null;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/** Các kỳ gần nhất (6 tháng hoặc 8 tuần), mới nhất trước; bỏ kỳ trước ngày đầu tiên có dữ liệu. */
export function periodRows(all: DcStaff[], hubId: number, mode: DcPeriodMode, today: string): DcPeriod[] {
  const mine = all.filter((s) => s.hub_id === hubId);
  if (!mine.length) return [];
  const first = mine.reduce((a, s) => (s.start_date < a ? s.start_date : a), today);
  const out: DcPeriod[] = [];
  for (let back = 0; back < (mode === 'month' ? 6 : 8); back++) {
    let from: string, last: string, label: string;
    if (mode === 'month') {
      const t = utc(today);
      const start = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - back, 1));
      from = iso(start);
      last = iso(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)));
      label = `${from.slice(5, 7)}/${from.slice(0, 4)}`;
    } else {
      const start = utc(weekStart(today));
      start.setUTCDate(start.getUTCDate() - 7 * back);
      from = iso(start);
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 6);
      last = iso(end);
      label = `W${isoWeek(new Date(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()))} · ${dm(from)}–${dm(last)}`;
    }
    if (last < first) break;
    const to = last < today ? last : today;
    const inside = (d: string | null) => d !== null && d >= from && d <= to;
    const begin = mine.filter((s) => s.start_date < from && (!s.end_date || s.end_date >= from)).length;
    const end = mine.filter((s) => s.start_date <= to && (!s.end_date || s.end_date > to)).length;
    const quit = mine.filter((s) => s.end_kind === 'resign' && inside(s.end_date)).length;
    const mean = (begin + end) / 2;
    out.push({
      label, from, to, begin, end, quit,
      hire: mine.filter((s) => s.start_kind === 'hire' && inside(s.start_date)).length,
      transferIn: mine.filter((s) => s.start_kind === 'transfer' && inside(s.start_date)).length,
      transferOut: mine.filter((s) => s.end_kind === 'transfer' && inside(s.end_date)).length,
      quitRate: mean ? quit / mean : null,
    });
  }
  return out;
}

export interface DcInterview { date: string | null; time: string; round: 'R1' | 'R2'; result: string }

const HOLD = /^(KIV|Không liên lạc được)$/;

/** Vòng mới nhất của ứng viên và kết quả nói bằng lời. */
export function interviewOf(c: DcCandidate, today: string): DcInterview {
  const two = Boolean(c.r2_date || c.r2_status);
  const date = two ? c.r2_date : c.r1_date;
  const status = two ? c.r2_status : c.r1_status;
  const result = (() => {
    if (c.ob_status === 'Joined') return 'Đã nhận việc';
    if (c.ob_status === 'Canceled' || c.ob_status === 'Noshow') return 'Không nhận việc';
    if (status === 'Failed' || status === 'Canceled' || status === 'Noshow') return 'Không đạt';
    if (HOLD.test(status) || HOLD.test(c.ob_status)) return 'Tạm giữ';
    if (c.r2_status === 'Passed') return 'Chờ nhận việc';
    if (status === 'Passed') return 'Đạt vòng 1';
    if (date && date >= today) return 'Hẹn phỏng vấn';
    return date ? 'Chờ kết quả' : 'Đang sàng lọc';
  })();
  return { date, time: two ? c.r2_time : c.r1_time, round: two ? 'R2' : 'R1', result };
}

export const dcRequestCode = (hubCode: string, id: number) => `YC-${hubCode}-${String(id).padStart(3, '0')}`;

/** Số đếm và trạng thái của một yêu cầu, từ ứng viên đã gắn. */
export function requestProgress(r: DcRequest, all: DcCandidate[], today: string) {
  const results = all.filter((c) => c.request === r.id).map((c) => interviewOf(c, today).result);
  const count = (name: string) => results.filter((x) => x === name).length;
  const cvs = results.length, scheduled = count('Hẹn phỏng vấn'), waiting = count('Chờ nhận việc'), joined = count('Đã nhận việc');
  const status = r.status === 'pending' ? 'Chờ duyệt'
    : r.status === 'rejected' ? 'Từ chối'
    : r.status === 'withdrawn' ? 'Đã rút'
    : r.state === 'hold' ? 'Tạm dừng'
    : r.state === 'canceled' ? 'Đã hủy'
    : joined >= r.hc ? 'Đủ người'
    : waiting > 0 ? 'Chờ nhận việc'
    : r.need_by && r.need_by < today ? 'Quá hạn'
    : cvs > 0 ? 'Đang phỏng vấn' : 'Đang tìm CV';
  return { cvs, scheduled, waiting, joined, gap: Math.max(0, r.hc - joined), status };
}
