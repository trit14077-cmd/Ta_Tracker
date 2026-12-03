// Task 20: ghép kết quả RPC report_loss_reasons (0063) thành dữ liệu cho biểu đồ "Vì sao mất ứng viên".
// File thuần (không gọi mạng, không import services/*) để test được: tests/frontend/lossReasonsCalc.test.ts.
import {
  MISSING_REASON,
  REASON_GROUP_LABEL,
  type ReasonGroup,
  type ReasonRound,
  reasonGroup,
} from '../../../shared/reasonRules.ts';

/** Một dòng của report_loss_reasons: [bước, lý do, số hồ sơ]. */
export type LossReasonRow = [string, string, number];

/** 'other' = tên lý do lạ (chưa có trong bộ chung) hoặc '(Chưa ghi lý do)'. */
export type LossGroup = ReasonGroup | 'other';

export interface LossBar {
  reason: string;
  group: LossGroup;
  total: number;
  byStage: Record<ReasonRound, number>;
}

export interface LossGroupShare {
  group: LossGroup;
  label: string;
  n: number;
  share: number | null;
}

export interface LossSummary {
  bars: LossBar[];
  groups: LossGroupShare[];
  total: number;
  missing: number;
}

const STAGES: ReasonRound[] = ['r1', 'r2', 'ob'];
const GROUP_ORDER: LossGroup[] = ['company', 'candidate', 'contact', 'other'];

export const LOSS_GROUP_LABEL: Record<LossGroup, string> = { ...REASON_GROUP_LABEL, other: 'Chưa ghi / khác' };

/**
 * Bars sorted by total (desc, then name); "(Chưa ghi lý do)" always last. Group shares are out of all losses
 * in the range, so the four groups add up to 100%.
 */
export function buildLossSummary(rows: LossReasonRow[]): LossSummary {
  const map = new Map<string, LossBar>();
  for (const [stage, reason, n] of rows) {
    if (!STAGES.includes(stage as ReasonRound) || !(n > 0)) continue;
    let bar = map.get(reason);
    if (!bar) {
      bar = { reason, group: reasonGroup(reason) ?? 'other', total: 0, byStage: { r1: 0, r2: 0, ob: 0 } };
      map.set(reason, bar);
    }
    bar.byStage[stage as ReasonRound] += n;
    bar.total += n;
  }
  const bars = [...map.values()].sort((a, b) => {
    const am = a.reason === MISSING_REASON ? 1 : 0;
    const bm = b.reason === MISSING_REASON ? 1 : 0;
    return am - bm || b.total - a.total || a.reason.localeCompare(b.reason, 'vi');
  });
  const total = bars.reduce((s, b) => s + b.total, 0);
  const groups = GROUP_ORDER.map((group) => {
    const n = bars.filter((b) => b.group === group).reduce((s, b) => s + b.total, 0);
    return { group, label: LOSS_GROUP_LABEL[group], n, share: total ? n / total : null };
  }).filter((g) => g.group !== 'other' || g.n > 0);
  return { bars, groups, total, missing: map.get(MISSING_REASON)?.total ?? 0 };
}
