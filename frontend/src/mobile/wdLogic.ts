// Task 37 (bổ sung): Checklist WD + Theo dõi WD trên điện thoại – phần tính toán thuần (test được).
// Quy tắc giống bản máy tính (WdStepsPanel / FollowWdView): chỉ TA chủ hồ sơ sửa, Admin chỉ xem;
// bước "Đang làm" đầu tiên theo thứ tự là bước đang vướng của hồ sơ.
import { WD_STAGES, WD_STEPS, WD_STEP_BY_KEY, type WdStepRow } from '../../../shared/wdFlow.ts';

/** Số ngày chờ từ mức này trở lên thì tô cam (bộ lọc "Chờ trên 3 ngày" = hơn 3 ngày). */
export const WD_LATE_DAYS = 3;

/** Chỉ TA chủ hồ sơ sửa được checklist; Admin chỉ xem; hồ sơ đã lưu trữ thì không ai sửa. */
export function wdCanEdit(user: { role: string; pic_code?: string | null }, c: { pic?: unknown; is_archived?: unknown }): boolean {
  const pic = String(user.pic_code || '').trim();
  return user.role !== 'admin' && Boolean(pic) && String(c.pic ?? '').trim() === pic && !c.is_archived;
}

/** Checklist WD chỉ có nghĩa sau khi ứng viên đã nhận việc (OB Joined), như bản máy tính. */
export const hasWd = (c: object) => String((c as { ob_status?: unknown }).ob_status ?? '') === 'Joined';

export interface StageView {
  id: number;
  name: string;
  /** số bước đã kết thúc (Done hoặc Cut-off) */
  finished: number;
  total: number;
  inProgress: number;
  /** bước còn có thể đánh dấu Done cả loạt (chưa Done, chưa Cut-off) */
  todo: string[];
  complete: boolean;
}

export function stageViews(rows: Record<string, WdStepRow>): StageView[] {
  return WD_STAGES.map((st) => {
    const defs = WD_STEPS.filter((d) => d.stage === st.id);
    const status = (k: string) => rows[k]?.status;
    const finished = defs.filter((d) => status(d.key) === 'Done' || status(d.key) === 'Cut-off').length;
    return {
      id: st.id,
      name: st.name,
      finished,
      total: defs.length,
      inProgress: defs.filter((d) => status(d.key) === 'In-Progress').length,
      todo: defs.filter((d) => status(d.key) !== 'Done' && status(d.key) !== 'Cut-off').map((d) => d.key),
      complete: finished === defs.length,
    };
  });
}

/** Giai đoạn mở sẵn khi vào màn: giai đoạn đầu còn bước đang làm, không có thì giai đoạn đầu chưa xong. */
export function defaultOpenStage(views: StageView[]): number | null {
  return views.find((v) => v.inProgress > 0)?.id ?? views.find((v) => !v.complete)?.id ?? null;
}

/** Đánh dấu "Đang làm" một bước: các bước đứng trước cùng giai đoạn chưa đánh dấu thì hỏi đặt Done luôn. */
export function prevUnmarked(rows: Record<string, WdStepRow>, stepKey: string): string[] {
  const me = WD_STEP_BY_KEY[stepKey];
  if (!me) return [];
  return WD_STEPS.filter((d) => d.stage === me.stage && d.ord < me.ord && !rows[d.key]).map((d) => d.key);
}

/** Số ngày trọn từ ngày bắt đầu (giờ máy) tới hôm nay; không có ngày thì null. */
export function waitDays(startedAt: string | null | undefined, now: Date): number | null {
  if (!startedAt) return null;
  const t = new Date(startedAt);
  if (Number.isNaN(t.getTime())) return null;
  const a = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}

export const waitLabel = (days: number | null) => (days === null ? '' : days === 0 ? 'hôm nay' : `${days} ngày`);

export interface OpenStepIn {
  record_id: number;
  step_key: string;
  pending_at: string;
  started_at: string | null;
}

export interface FollowRow {
  id: number;
  name: string;
  code: string;
  stage: number;
  step: string;
  pending: string;
  days: number | null;
  late: boolean;
  /** số bước đã kết thúc trên 37 (Done + Cut-off) */
  finished: number;
  total: number;
}

/**
 * Danh sách "Theo dõi WD": mỗi hồ sơ một dòng, theo bước đang làm đứng đầu (thứ tự nhỏ nhất, như summarizeWd).
 * Hồ sơ không tìm thấy tên (đã lưu trữ, không còn OB) thì bỏ. Chờ lâu nhất lên trước.
 */
export function buildFollowRows(
  steps: OpenStepIn[],
  people: Map<number, { name: string; code: string }>,
  progress: Map<number, { done: number; cut_off: number }>,
  now: Date,
): FollowRow[] {
  const first = new Map<number, OpenStepIn>();
  for (const s of steps) {
    const def = WD_STEP_BY_KEY[s.step_key];
    if (!def) continue;
    const cur = first.get(s.record_id);
    if (!cur || def.ord < WD_STEP_BY_KEY[cur.step_key].ord) first.set(s.record_id, s);
  }
  const out: FollowRow[] = [];
  for (const [id, s] of first) {
    const who = people.get(id);
    if (!who) continue;
    const def = WD_STEP_BY_KEY[s.step_key];
    const days = waitDays(s.started_at, now);
    const p = progress.get(id);
    out.push({
      id,
      name: who.name,
      code: who.code,
      stage: def.stage,
      step: def.step,
      pending: String(s.pending_at || '').trim(),
      days,
      late: days !== null && days > WD_LATE_DAYS,
      finished: p ? p.done + p.cut_off : 0,
      total: WD_STEPS.length,
    });
  }
  return out.sort((a, b) => (b.days ?? -1) - (a.days ?? -1) || a.name.localeCompare(b.name, 'vi'));
}

/** Số hồ sơ khác nhau còn bước đang làm (dòng trên Trang chủ). */
export const openRecordCount = (steps: { record_id: number }[]) => new Set(steps.map((s) => s.record_id)).size;
