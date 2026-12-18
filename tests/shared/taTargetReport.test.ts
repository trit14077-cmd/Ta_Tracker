import { describe, expect, it } from 'vitest';
import { actionStatus, buildTaReport } from '../../shared/taTargetReport.ts';
import type { SplitRow } from '../../shared/taSplit.ts';

const row = (pic: string, site: string, region: string, target: number, actual: number[]): SplitRow & { actual: number[] } => ({
  pic, site, region, target, actual, position: 'Nhân viên Kho', status: 'Urgent', needs: target, role: 'TA', ta: pic, manual: false,
});
const funnel = [8, 5, 3, 2, 1.5, 1];

describe('actionStatus', () => {
  const plan = [8, 5, 3, 2, 1.5, 1];
  it.each([
    [[9, 9, 9, 9, 9, 1], '✅ Đạt target'],
    [[0, 0, 0, 0, 0, 0], '🔴 Chưa có ứng viên'],
    [[8, 5, 3, 2, 2, 0], '🟢 Đúng tiến độ'],
    [[2, 5, 3, 2, 2, 0], '⚠️ Đẩy sourcing'],
    [[8, 5, 3, 0, 0, 0], '🔻 Xem lại SU'],
  ])('%j → %s', (actual, want) => expect(actionStatus({ plan, actual })).toBe(want));
  it('không có target thì là hỗ trợ ngoài target', () => {
    expect(actionStatus({ plan: [0, 0, 0, 0, 0, 0], actual: [3, 0, 0, 0, 0, 0] })).toBe('➕ Hỗ trợ ngoài target');
  });
});

describe('buildTaReport', () => {
  it('gom theo TA, cộng tổng nhóm và tổng chung, GAP không âm', () => {
    const r = buildTaReport([
      row('TA3-Thang', 'DC A', 'Miền Bắc', 2, [9, 8, 3, 0, 0, 0]),
      row('TA3-Thang', 'DC B', 'Miền Bắc', 1, [1, 1, 1, 1, 1, 3]),
      row('TA6-T.Thuong', 'DC A', 'Miền Bắc', 5, [4, 4, 4, 2, 0, 1]),
    ], funnel, []);
    expect(r.groups.map((g) => [g.name, g.target, g.gap, g.rows.length])).toEqual([['TA3-Thang', 3, 2, 2], ['TA6-T.Thuong', 5, 4, 1]]);
    expect(r.total.target).toBe(8);
    expect(r.total.actual).toEqual([14, 13, 8, 3, 1, 4]);
    expect(r.total.plan).toEqual([64, 40, 24, 16, 12, 8]);
    expect(r.total.positions).toBe(2);
  });
  it('gộp TA4 và TA5, xếp theo miền, intern ở cuối', () => {
    const z = [0, 0, 0, 0, 0, 0];
    const r = buildTaReport([
      row('Intern20-NP.Thao', 'DC A', 'Miền Bắc', 1, z),
      row('TA5-M.Khanh', 'DC N', 'Miền Nam', 2, z),
      row('TA4-V.Khanh', 'DC T', 'Miền Trung', 3, z),
      row('TA10-T.Chung', 'DC A', 'Miền Bắc', 1, z),
    ], funnel, []);
    expect(r.groups.map((g) => g.name)).toEqual(['TA10-T.Chung', 'M.Khanh+V.Khanh', 'Intern20-NP.Thao']);
    expect(r.groups[1].regions).toEqual(['Miền Trung', 'Miền Nam']);
  });
  it('INC / ER / ATT khớp đúng người, kho, vị trí', () => {
    const r = buildTaReport([row('TA3-Thang', 'DC A', 'Miền Bắc', 2, [0, 0, 0, 0, 0, 0])], funnel, [
      { pic: 'TA3-Thang', site: 'DC A', position: 'Nhân viên Kho', counts: [1, 0, 0] },
      { pic: 'TA3-Thang', site: 'DC A', position: 'Nhân viên Kho', counts: [0, 2, 1] },
      { pic: 'TA3-Thang', site: 'DC B', position: 'Nhân viên Kho', counts: [9, 9, 9] },
    ]);
    expect(r.total.extra).toEqual([1, 2, 1]);
  });
});
