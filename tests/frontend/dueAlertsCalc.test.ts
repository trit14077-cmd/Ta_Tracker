// Cảnh báo ở Tổng quan › Việc hôm nay. Dữ liệu giả, không có người thật.
import { describe, expect, it } from 'vitest';
import { byPic, candidateItems, hrItems, levelOf, missingResult, wdItems, wdPeriods, type ResultRow } from '../../frontend/src/components/dueAlertsCalc.ts';

const T = '2026-12-30';
const p = (id: number, pic = 'TA1-A') => ({ id, candidate_code: `T${id}`, full_name: `Người ${id}`, pic });
const res = (id: number, o: Partial<ResultRow>): ResultRow => ({ ...p(id), r1_date: null, r1_status: '', r2_date: null, r2_status: '', ob_date: null, ob_status: '', ...o });

describe('cảnh báo đến hạn', () => {
  it('hạn: hôm qua là quá hạn, hôm nay đến 3 ngày nữa là sắp đến hạn', () => {
    expect(['2026-12-29', T, '2027-01-02', '2027-01-03', ''].map((d) => levelOf(d, T))).toEqual(['late', 'soon', 'soon', 'open', 'open']);
  });

  it('WD: chia kỳ 26 đến 25; ngày OB tương lai hoặc trống tính vào kỳ hiện tại', () => {
    const w = (id: number, ob_date: string | null, wd_deadline: string | null = null) => ({ ...p(id), ob_date, wd_step: 'Hire', wd_deadline });
    const items = wdItems([w(1, '2026-12-25'), w(2, '2026-12-26'), w(3, null), w(4, '2027-02-10'), w(5, '2026-11-26', '2026-12-01')], T, '2027-01');
    expect(items[0]).toMatchObject({ id: 5, level: 'late', period: '2026-12' });
    expect(wdPeriods(items, '2027-01')).toEqual([{ key: '2027-01', n: 3 }, { key: '2026-12', n: 2 }]);
    expect(wdPeriods([], '2027-01')).toEqual([{ key: '2027-01', n: 0 }]);
  });

  it('hồ sơ nhân sự: bỏ người đủ thông tin, OB trước 01/12, đã nghỉ', () => {
    const h = (id: number, ob_date: string | null, missing: number) => ({ ...p(id), ob_date, missing });
    const items = hrItems([h(1, '2026-12-01', 3), h(2, '2026-12-25', 1), h(3, '2026-11-30', 9), h(4, '2026-12-10', 0), h(5, '2026-12-10', 2), h(6, null, 2)], new Set([5]), T);
    expect(items.map((x) => [x.id, x.due, x.level])).toEqual([[1, '2026-12-08', 'late'], [2, '2027-01-01', 'soon']]);
  });

  it('kết quả: xét vòng gần nhất, bỏ hôm nay, quá 90 ngày và vòng đã có kết quả', () => {
    const round = (o: Partial<ResultRow>) => missingResult(res(1, o), T).round;
    expect(round({ r1_date: '2026-12-29' })).toBe('R1');
    expect(round({ r1_date: '2026-12-29', r1_status: 'Pending' })).toBe('R1');
    expect(round({ r1_date: '2026-12-20', r1_status: 'Failed' })).toBe('');
    expect(round({ r1_date: '2026-12-20', r2_date: '2026-12-28' })).toBe('R2');
    expect(round({ r1_date: '2026-12-20', r2_date: '2027-01-05' })).toBe('');
    expect(round({ r2_date: '2026-12-20', r2_status: 'Passed', ob_date: '2026-12-28' })).toBe('OB');
    expect(round({ ob_date: '2026-12-28', ob_status: 'Joined' })).toBe('');
    expect(round({ r1_date: T })).toBe('');
    expect(round({ r1_date: '2026-09-01' })).toBe('');
  });

  it('một người thiếu cả kết quả lẫn CV chỉ tính một lần; gom theo TA, quá hạn đứng trước', () => {
    const items = candidateItems([res(1, { r1_date: '2026-12-29' })], [
      { ...p(1), cv_link: '', source: 'x' }, { ...p(2, 'TA2-B'), cv_link: 'x', source: '' }, { ...p(3, 'TA2-B'), cv_link: '', source: '' }, { ...p(4), cv_link: 'x', source: 'x' },
    ], T);
    expect(items.map((x) => [x.id, x.notes])).toEqual([[1, ['Chưa có kết quả R1', 'Thiếu CV']], [2, ['Thiếu nguồn']], [3, ['Thiếu CV', 'Thiếu nguồn']]]);
    expect(byPic(items).map((g) => [g.pic, g.items.length, g.late])).toEqual([['TA1-A', 1, 1], ['TA2-B', 2, 0]]);
  });
});
