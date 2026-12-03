// Task 28 (0065): quy tắc hồ sơ kẹt dùng chung (hàm thuần, không gọi service) – nhãn, ngưỡng, kiểm tra, chuông.
export type StuckState = 'r1_pending' | 'r1_passed' | 'r2_pending' | 'r2_passed' | 'ob_wait';
export type StuckLevel = 'stuck' | 'treo';

export const STUCK_STATES: StuckState[] = ['r1_pending', 'r1_passed', 'r2_pending', 'r2_passed', 'ob_wait'];

export const STUCK_STATE_LABEL: Record<StuckState, string> = {
  r1_pending: 'R1 Pending',
  r1_passed: 'Đạt R1 chờ R2',
  r2_pending: 'R2 Pending',
  r2_passed: 'Đạt R2 chờ OB',
  ob_wait: 'OB chờ',
};

/** Ngưỡng (ngày) cho từng trạng thái chờ + số ngày coi là "treo". */
export type StuckRules = Record<StuckState | 'stale_after', number>;

export const DEFAULT_STUCK_RULES: StuckRules = {
  r1_pending: 7,
  r1_passed: 7,
  r2_pending: 7,
  r2_passed: 14,
  ob_wait: 7,
  stale_after: 90,
};

export interface StuckItem {
  candidate_id: number;
  candidate_code: string;
  full_name: string;
  pic: string;
  position: string;
  state: StuckState;
  days: number;
  limit: number;
}

export interface StuckSummary {
  rules: StuckRules;
  today: string;
  stuck: number;
  treo: number;
  by_state: Partial<Record<StuckState, number>>;
  /** Chỉ Admin: số hồ sơ kẹt / treo theo PIC, kẹt nhiều nhất trước. */
  by_pic: { pic: string; stuck: number; treo: number }[];
  /** Tối đa 30 hồ sơ kẹt lâu nhất. */
  items: StuckItem[];
}

/** Giá trị hợp lệ: số nguyên 1..365 (giống stuck_rules() phía server); sai thì dùng mặc định. */
export function normalizeStuckRules(raw: unknown): StuckRules {
  const out: StuckRules = { ...DEFAULT_STUCK_RULES };
  if (raw && typeof raw === 'object') {
    for (const k of Object.keys(DEFAULT_STUCK_RULES) as (keyof StuckRules)[]) {
      const v = (raw as Record<string, unknown>)[k];
      if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 365) out[k] = v;
    }
  }
  return out;
}

/** Lỗi nhập ngưỡng (rỗng = hợp lệ). Mỗi ngưỡng 1..365 ngày, và phải nhỏ hơn số ngày "treo". */
export function stuckRulesError(r: StuckRules): string {
  for (const k of Object.keys(DEFAULT_STUCK_RULES) as (keyof StuckRules)[]) {
    const v = r[k];
    if (!Number.isInteger(v) || v < 1 || v > 365) return 'Mỗi ngưỡng là số ngày nguyên từ 1 đến 365.';
  }
  if (STUCK_STATES.some((s) => r[s] >= r.stale_after)) return 'Ngưỡng kẹt phải nhỏ hơn số ngày coi là treo.';
  return '';
}

/** Nhãn ngắn trên cờ: "Kẹt 12 ngày". */
export function stuckBadge(days: number): string {
  return `Kẹt ${days} ngày`;
}

// ---------- chuông: dòng tổng hợp hiện mỗi ngày 1 lần (tính vào số trên chuông tới khi mở chuông trong ngày) ----------
/** Còn tính vào số trên chuông: có hồ sơ kẹt và hôm nay chưa mở chuông. */
export function stuckBellUnseen(count: number, today: string, seenDay: string | null): boolean {
  return count > 0 && Boolean(today) && seenDay !== today;
}
