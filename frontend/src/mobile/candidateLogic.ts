// Task 37 (phần 2): Tìm ứng viên, Hồ sơ, Cập nhật kết quả vòng trên điện thoại – phần tính toán thuần (test được).
import { boardPosition, failedStage, type FailStage } from '../../../shared/pipelineRules.ts';
import {
  REASON_FIELD, REASON_REQUIRED, REASON_RULES, NOTE_REQUIRED_REASON, allowedReasons, autoReason, type ReasonRound,
} from '../../../shared/reasonRules.ts';

type Rec = Record<string, unknown>;
const g = (c: Rec, k: string) => String(c[k] ?? '').trim();
const ddmm = (iso: string) => (iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');

// ---- Lọc nhanh ở màn Tìm
export type QuickFilter = 'all' | 'stuck' | 'r1_pending' | 'r1_passed' | 'r2' | 'ob';
export const QUICK_FILTERS: { key: QuickFilter; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'stuck', label: 'Kẹt' },
  { key: 'r1_pending', label: 'R1 Pending' },
  { key: 'r1_passed', label: 'Đạt R1' },
  { key: 'r2', label: 'R2' },
  { key: 'ob', label: 'OB' },
];

/** Tham số list_candidates cho từng ô lọc nhanh (cùng RPC với bảng ứng viên bản máy tính). */
export function quickFilterParams(f: QuickFilter): { stuck?: 'stuck'; r1_status?: string; box?: string } {
  switch (f) {
    case 'stuck': return { stuck: 'stuck' };
    case 'r1_pending': return { r1_status: 'Pending' };
    case 'r1_passed': return { box: 'lusu' };
    case 'r2': return { box: 'r2' };
    case 'ob': return { box: 'ob' };
    default: return {};
  }
}

// ---- Nhãn trạng thái trên thẻ hồ sơ
export type Tone = 'blue' | 'green' | 'red' | 'gray';
export interface StageChip {
  /** phần chữ cố định (dịch được), VD "Rớt R2", "Đạt R1 chờ R2" */
  label: string;
  /** phần dữ liệu đi kèm (không dịch), VD lý do, trạng thái, ngày */
  detail: string;
  tone: Tone;
}

const ROUND_LABEL: Record<FailStage, string> = { r1: 'R1', r2: 'R2', ob: 'OB' };

export function stageChip(c: Rec): StageChip {
  const failed = failedStage(c);
  if (failed) {
    const { sub, status } = REASON_FIELD[failed];
    return { label: `Rớt ${ROUND_LABEL[failed]}`, detail: g(c, sub) || g(c, status), tone: 'red' };
  }
  const { col } = boardPosition(c);
  if (col === 'ob') {
    const s = g(c, 'ob_status');
    if (s === 'Joined' || s === 'Accepted') return { label: 'OB', detail: s, tone: 'green' };
    return { label: 'OB', detail: s || ddmm(g(c, 'ob_date')), tone: 'blue' };
  }
  if (col === 'r2') {
    const s = g(c, 'r2_status');
    return { label: s === 'Passed' ? 'Đạt R2 chờ OB' : 'R2', detail: s === 'Passed' ? '' : s, tone: s === 'Passed' ? 'green' : 'blue' };
  }
  if (col === 'lusu') return { label: 'Đạt R1 chờ R2', detail: ddmm(g(c, 'r2_date')), tone: 'green' };
  if (col === 'r1') return { label: 'R1', detail: g(c, 'r1_status') || ddmm(g(c, 'r1_date')), tone: 'blue' };
  return { label: 'Lead', detail: '', tone: 'gray' };
}

// ---- Vòng đang làm + 3 bước R1 / R2 / OB
/** Vòng cần cập nhật kết quả tiếp theo. Rớt thì vẫn là vòng đã rớt (để sửa lại nếu nhập nhầm). */
export function currentRound(c: Rec): ReasonRound {
  const failed = failedStage(c);
  if (failed) return failed;
  if (g(c, 'ob_status') || g(c, 'ob_date') || g(c, 'r2_status') === 'Passed') return 'ob';
  if (g(c, 'r2_status') || g(c, 'r2_date') || g(c, 'r1_status') === 'Passed') return 'r2';
  return 'r1';
}

export type StepState = 'done' | 'current' | 'failed' | 'todo';
export interface Step {
  round: ReasonRound;
  label: string;
  state: StepState;
  /** ngày dd/mm hoặc trạng thái ngắn, '' nếu chưa có */
  detail: string;
}

const DONE: Record<ReasonRound, string[]> = { r1: ['Passed'], r2: ['Passed'], ob: ['Joined'] };
const DATE_KEY: Record<ReasonRound, string> = { r1: 'r1_date', r2: 'r2_date', ob: 'ob_date' };

export function roundSteps(c: Rec): Step[] {
  const cur = currentRound(c);
  const failed = failedStage(c);
  const order: ReasonRound[] = ['r1', 'r2', 'ob'];
  const curIdx = order.indexOf(cur);
  return order.map((round, i) => {
    const status = g(c, REASON_FIELD[round].status);
    const date = ddmm(g(c, DATE_KEY[round]));
    let state: StepState;
    if (failed === round) state = 'failed';
    else if (i < curIdx) state = 'done';
    else if (i === curIdx) state = DONE[round].includes(status) ? 'done' : 'current';
    else state = 'todo';
    return { round, label: round === 'ob' ? 'OB' : round.toUpperCase(), state, detail: date || (state === 'todo' ? '' : status) };
  });
}

// ---- Khung "Cập nhật kết quả vòng"
/** Các kết quả chọn được của 1 vòng (cùng danh sách với form bản máy tính). */
export function roundStatuses(round: ReasonRound): string[] {
  return Object.keys(REASON_RULES[round]);
}

export interface RoundDraft {
  status: string;
  reason: string;
  note: string;
}

/** Đổi kết quả: lý do cũ không còn hợp lệ thì bỏ; kết quả chỉ có 1 lý do thì tự điền. */
export function changeStatus(round: ReasonRound, d: RoundDraft, status: string): RoundDraft {
  const allowed = allowedReasons(round, status) || [];
  const reason = allowed.includes(d.reason) ? d.reason : autoReason(round, status);
  return { ...d, status, reason };
}

export function reasonRequired(round: ReasonRound, status: string): boolean {
  return REASON_REQUIRED[round].includes(status);
}

/** Lỗi của bản nháp (giống kiểm tra của form + records-save), '' nếu lưu được. */
export function draftError(round: ReasonRound, d: RoundDraft): string {
  if (!d.status) return 'Chọn kết quả.';
  if (reasonRequired(round, d.status) && !d.reason) return 'Chọn lý do.';
  if (d.reason === NOTE_REQUIRED_REASON && !d.note.trim()) return 'Lý do này cần ghi chú.';
  return '';
}

/** Các trường gửi lên records-save (chỉ trường đổi). */
export function draftChanges(round: ReasonRound, c: Rec, d: RoundDraft): Record<string, string> {
  const f = REASON_FIELD[round];
  const out: Record<string, string> = {};
  if (g(c, f.status) !== d.status) out[f.status] = d.status;
  if (g(c, f.sub) !== d.reason) out[f.sub] = d.reason;
  if (g(c, f.note) !== d.note.trim()) out[f.note] = d.note.trim();
  return out;
}

export function draftFrom(round: ReasonRound, c: Rec): RoundDraft {
  const f = REASON_FIELD[round];
  return { status: g(c, f.status), reason: g(c, f.sub), note: g(c, f.note) };
}

// ---- Gọi / Zalo
/** Số để gọi: bỏ khoảng trắng, dấu chấm, gạch; giữ dấu + đầu. '' nếu không phải số điện thoại. */
export function telNumber(phone: string): string {
  const s = phone.trim().replace(/[\s.\-()]/g, '');
  return /^\+?\d{8,15}$/.test(s) ? s : '';
}

/** Link Zalo theo số VN: +84 / 84 → 0. */
export function zaloLink(phone: string): string {
  const s = telNumber(phone);
  if (!s) return '';
  const local = s.replace(/^\+?84/, '0');
  return `https://zalo.me/${local}`;
}
