// Tổng quan theo vai trò (0103): frontend/src/components/overviewRoles.ts.
import { describe, expect, it } from 'vitest';
import { funnelOf, overviewKind, ownersBySite, peopleOf, regionCards, shortPic, statusOf, underSplit, weakest, type WeekRow } from '../../frontend/src/components/overviewRoles.ts';
import type { FfmPosition } from '../../shared/ffm.ts';
import type { SplitNeed } from '../../shared/taSplit.ts';

const FUNNEL = [8, 5, 3, 2, 1.5, 1];
const row = (pic: string, target: number, actual: number[], over: Partial<WeekRow> = {}): WeekRow => ({
  pic, site: 'Kho A', position: 'NV kho', region: 'Miền Bắc', status: 'Urgent', needs: target, target, role: 'TA', ta: pic, manual: false, actual, ...over,
});

describe('vai trò', () => {
  it('Admin, quản lý nhóm, TA/Intern', () => {
    expect(overviewKind({ role: 'admin', managed_pics: ['X'] })).toBe('admin');
    expect(overviewKind({ role: 'pic', managed_pics: ['TA6-T.Thuong'] })).toBe('manager');
    expect(overviewKind({ role: 'pic', managed_pics: [] })).toBe('staff');
    expect(overviewKind({ role: 'pic' })).toBe('staff');
  });
  it('tên ngắn', () => {
    expect(shortPic('TA10-T.Chung')).toBe('T.Chung');
    expect(shortPic('Intern14-M.Tri')).toBe('M.Tri');
    expect(shortPic('Admin')).toBe('Admin');
  });
});

describe('gom theo người', () => {
  const rows = [row('TA1', 4, [30, 20, 12, 8, 6, 4]), row('TA2', 2, [5, 1, 0, 0, 0, 0]), row('TA2', 2, [5, 2, 0, 0, 0, 1], { site: 'Kho B' })];
  it('cộng đủ, người đạt thấp lên đầu, người không có target xuống cuối', () => {
    const p = peopleOf(rows, FUNNEL, ['TA3', 'TA1', '']);
    expect(p.map((x) => x.pic)).toEqual(['TA2', 'TA1', 'TA3']);
    expect(p[0]).toMatchObject({ target: 4, actual: [10, 3, 0, 0, 0, 1], regions: ['Miền Bắc'] });
    expect(p[0].rows).toHaveLength(2);
    expect(p[2]).toMatchObject({ target: 0, rows: [] });
    const total = funnelOf(rows, FUNNEL);
    expect(total.target).toBe(p.reduce((s, x) => s + x.target, 0));
    expect(total.actual).toEqual([40, 23, 12, 8, 6, 5]);
  });
  it('tình trạng', () => {
    const s = (t: number, a: number[]) => statusOf(funnelOf([row('x', t, a)], FUNNEL));
    expect(s(0, [0, 0, 0, 0, 0, 0])).toEqual({ label: 'Chưa có target', tone: 'none' });
    expect(s(0, [1, 0, 0, 0, 0, 0])).toEqual({ label: 'Hỗ trợ ngoài target', tone: 'none' });
    expect(s(2, [0, 0, 0, 0, 0, 0])).toEqual({ label: 'Chưa có ứng viên', tone: 'bad' });
    expect(s(2, [16, 10, 6, 4, 3, 0])).toEqual({ label: 'Đúng tiến độ', tone: 'good' });
    expect(s(2, [16, 10, 6, 1, 3, 0])).toEqual({ label: 'Xem lại SU', tone: 'warn' });
    expect(s(2, [2, 10, 6, 4, 3, 0])).toEqual({ label: 'Đẩy sourcing', tone: 'warn' });
    expect(s(2, [2, 1, 1, 1, 1, 2])).toEqual({ label: 'Đạt target', tone: 'good' });
  });
  it('khâu yếu nhất', () => {
    expect(weakest(funnelOf([row('x', 2, [16, 10, 6, 1, 3, 0])], FUNNEL))).toEqual({ stage: 'SU', missing: 3 });
    expect(weakest(funnelOf([row('x', 2, [16, 10, 6, 4, 3, 0])], FUNNEL))).toBeNull();
    expect(weakest(funnelOf([], FUNNEL))).toBeNull();
  });
});

describe('kho', () => {
  it('người phụ trách: không lặp, bỏ người target 0', () => {
    const m = ownersBySite([row('TA1', 1, []), row('TA1', 2, [], { position: 'Lái xe' }), row('TA2', 0, []), row('IT1', 1, [])]);
    expect(m.get('Kho A')).toEqual(['TA1', 'IT1']);
  });
  it('đếm vị trí chia chưa đủ trong miền', () => {
    const need = (site: string, needs: number, region = 'Miền Bắc', status = 'Critical'): SplitNeed => ({ site, position: 'NV kho', region, rank: '6B', ta: 'TA1', status, needs });
    const needs = [need('Kho A', 3), need('Kho B', 2), need('Kho C', 5, 'Miền Nam'), need('Kho D', 5, 'Miền Bắc', 'Done')];
    expect(underSplit(needs, [row('TA1', 2, []), row('TA2', 2, [], { site: 'Kho B' })], ['Miền Bắc'])).toBe(1);
  });
});

describe('ba miền', () => {
  it('mọi miền tính cùng một tuần, kể cả miền chưa có Actual của tuần đó', () => {
    const p = (id: number, region: string, site: string, weeks: FfmPosition['weeks']): FfmPosition => ({ id, dept: 'D', region, site, position: 'NV kho', pic: 'TA1', rank: '6B', ap: 0, weeks });
    const cards = regionCards([
      p(1, 'Miền Bắc', 'Kho A', { 50: { request: 10, actual_end: 5 }, 51: { request: 10, actual_end: 9 } }),
      p(2, 'Miền Nam', 'Kho B', { 50: { request: 20, actual_end: 18 }, 51: { request: 20 } }),
    ], [row('TA1', 4, [0, 0, 0, 0, 0, 3])], ['Miền Bắc', 'Miền Nam'], new Date(2026, 11, 23));
    expect(cards[0]).toEqual({ region: 'Miền Bắc', request: 10, actual: 9, ob: 3, target: 4, worst: { site: 'Kho A', ratio: 0.9 } });
    expect(cards[1]).toMatchObject({ request: 20, actual: 0, ob: 0, target: 0 });
  });
});
