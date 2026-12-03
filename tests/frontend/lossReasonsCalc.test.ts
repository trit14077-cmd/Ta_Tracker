// Task 20: ghép report_loss_reasons thành thanh ngang + tỷ lệ theo nhóm.
import { describe, expect, it } from 'vitest';
import { buildLossSummary } from '../../frontend/src/components/lossReasonsCalc.ts';

describe('buildLossSummary', () => {
  const s = buildLossSummary([
    ['r1', 'Không đạt chuyên môn', 30],
    ['r2', 'Không đạt chuyên môn', 10],
    ['r1', '(Chưa ghi lý do)', 50],
    ['r2', 'Lương', 15],
    ['ob', 'Lương', 5],
    ['ob', 'Không đến', 8],
    ['r1', 'Tên lạ', 2],
    ['xx', 'Lương', 99], // bước lạ: bỏ
    ['r1', 'Thái độ', 0], // 0: bỏ
  ]);

  it('gộp theo lý do, chia theo bước', () => {
    const kdcm = s.bars.find((b) => b.reason === 'Không đạt chuyên môn')!;
    expect(kdcm).toEqual({ reason: 'Không đạt chuyên môn', group: 'company', total: 40, byStage: { r1: 30, r2: 10, ob: 0 } });
    expect(s.bars.find((b) => b.reason === 'Lương')!.byStage).toEqual({ r1: 0, r2: 15, ob: 5 });
  });

  it('xếp nhiều nhất trước, "(Chưa ghi lý do)" luôn cuối dù nhiều nhất', () => {
    expect(s.bars.map((b) => b.reason)).toEqual(['Không đạt chuyên môn', 'Lương', 'Không đến', 'Tên lạ', '(Chưa ghi lý do)']);
  });

  it('tỷ lệ nhóm tính trên tổng mất, cộng lại 100%', () => {
    expect(s.total).toBe(120);
    expect(s.missing).toBe(50);
    const g = Object.fromEntries(s.groups.map((x) => [x.group, x.n]));
    expect(g).toEqual({ company: 40, candidate: 20, contact: 8, other: 52 });
    expect(s.groups.reduce((a, x) => a + (x.share ?? 0), 0)).toBeCloseTo(1);
  });

  it('không có dữ liệu', () => {
    const e = buildLossSummary([]);
    expect(e.bars).toEqual([]);
    expect(e.total).toBe(0);
    expect(e.groups.map((g) => g.group)).toEqual(['company', 'candidate', 'contact']);
    expect(e.groups.every((g) => g.share === null)).toBe(true);
  });
});
