// Task 28: quy tắc hồ sơ kẹt dùng chung (shared/stuckRules.ts) – ngưỡng, kiểm tra nhập, chuông mỗi ngày 1 lần.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STUCK_RULES,
  normalizeStuckRules,
  stuckBadge,
  stuckBellUnseen,
  stuckRulesError,
} from '../../shared/stuckRules.ts';
import { buildOverview } from '../../frontend/src/components/overviewCalc.ts';
import { translateNew } from '../../frontend/src/i18nNew.ts';

describe('ngưỡng', () => {
  it('mặc định 7 / 7 / 7 / 14 / 7, treo sau 90 ngày (giống stuck_rules() của 0065)', () => {
    expect(DEFAULT_STUCK_RULES).toEqual({ r1_pending: 7, r1_passed: 7, r2_pending: 7, r2_passed: 14, ob_wait: 7, stale_after: 90 });
  });
  it('giá trị sai giữ mặc định, giá trị đúng được dùng', () => {
    expect(normalizeStuckRules({ r1_pending: 'abc', r2_pending: 0, r2_passed: 9, ob_wait: 3.5, stale_after: 400 })).toEqual({
      ...DEFAULT_STUCK_RULES,
      r2_passed: 9,
    });
    expect(normalizeStuckRules(null)).toEqual(DEFAULT_STUCK_RULES);
  });
  it('kiểm tra nhập: 1..365 ngày, ngưỡng kẹt nhỏ hơn số ngày treo', () => {
    expect(stuckRulesError(DEFAULT_STUCK_RULES)).toBe('');
    expect(stuckRulesError({ ...DEFAULT_STUCK_RULES, r1_pending: 0 })).toMatch(/1 đến 365/);
    expect(stuckRulesError({ ...DEFAULT_STUCK_RULES, r2_passed: 90 })).toMatch(/nhỏ hơn/);
  });
});

describe('chuông', () => {
  it('tính 1 vào số trên chuông tới khi mở chuông trong ngày', () => {
    expect(stuckBellUnseen(5, '2026-12-03', null)).toBe(true);
    expect(stuckBellUnseen(5, '2026-12-03', '2026-12-02')).toBe(true);
    expect(stuckBellUnseen(5, '2026-12-03', '2026-12-03')).toBe(false);
    expect(stuckBellUnseen(0, '2026-12-03', null)).toBe(false);
  });
  it('nhãn cờ và bản tiếng Anh', () => {
    expect(stuckBadge(12)).toBe('Kẹt 12 ngày');
    expect(translateNew('Kẹt 12 ngày')).toBe('Stuck 12 days');
    expect(translateNew('Kẹt ở bước Đạt R2 chờ OB')).toBe('Stuck at Passed R2, waiting for OB');
  });
});

describe('trang chủ: hồ sơ đang kẹt', () => {
  const brief = { candidate_id: 1, candidate_code: 'A', full_name: 'Ứng viên A', pic: 'P1' };
  it('kẹt bước đứng trước, kèm số ngày; tổng = số kẹt + cảnh báo cũ', () => {
    const v = buildOverview({
      today: '2026-12-03',
      tasks: [],
      events: [],
      alerts: { missing_docs: [{ ...brief, detail: 'Thiếu CCCD' }], passed_no_hr: [] as (typeof brief)[] },
      stuckItems: [{ ...brief, candidate_id: 9, position: '', state: 'r1_passed', days: 20, limit: 7 }],
      stuckCount: 40,
    });
    expect(v.stuck.map((c) => c.why)).toEqual(['Kẹt ở bước Đạt R1 chờ R2', 'Offer còn thiếu giấy tờ']);
    expect(v.stuck[0].detail).toBe('20 ngày');
    expect(v.stuckTotal).toBe(41);
  });
});
