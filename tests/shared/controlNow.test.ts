import { describe, expect, it } from 'vitest';
import {
  activeJobs, dropRounds, fulfilRows, groupOf, hcPeriod, lossesIn, mainDrop, monthTargets, nowSpans, pctOf, regionTargets, personTargets, weekCount, weekRef, weeksOfMonth, yearsOf, type EventRow,
} from '../../shared/controlNow.ts';
import type { FfmPosition } from '../../shared/ffm.ts';
import type { SplitRow } from '../../shared/taSplit.ts';

const TODAY = '2026-12-30';

describe('kỳ', () => {
  it('tháng 12/2026 gồm tuần 49 tới 53, mỗi tuần chỉ thuộc một tháng', () => {
    expect(weeksOfMonth('2026-12', TODAY).map((w) => w.week)).toEqual([49, 50, 51, 52, 53]);
    expect(weeksOfMonth('2026-11', TODAY).map((w) => w.week)).toEqual([45, 46, 47, 48]);
  });
  it('bỏ tuần chưa tới; đầu tháng 1/2027 vẫn thuộc tuần 53/2026', () => {
    expect(weeksOfMonth('2026-12', '2026-12-10').map((w) => w.week)).toEqual([49, 50]);
    expect(weeksOfMonth('2027-01', '2027-01-01')).toEqual([]);
    expect(weekRef('2027-01-01')).toEqual({ year: 2026, week: 53 });
  });
  it('kỳ trước và nhóm đủ 30, 60 ngày', () => {
    const s = nowSpans(TODAY);
    expect(s.month).toEqual(['2026-12-01', '2026-12-31']);
    expect(s.prevMonth).toEqual(['2026-11-01', '2026-11-30']);
    expect(s.week).toEqual(['2026-12-28', '2027-01-03']);
    expect(s.prevWeek).toEqual(['2026-12-21', '2026-12-27']);
    expect(s.er30).toEqual(['2026-11-01', '2026-11-30']);
    expect(s.er60).toEqual(['2026-10-02', '2026-10-31']);
  });
});

const pos = (site: string, weeks: Record<string, [number, number, number]>, region = 'Miền Bắc'): FfmPosition => ({
  dept: 'Ambient Retail', region, site, position: 'x', pic: 'TA1', rank: '6', ap: 0,
  weeks: Object.fromEntries(Object.entries(weeks).map(([w, [request, actual_begin, actual_end]]) => [w, { request, actual_begin, actual_end }])),
});
const w = (week: number, year = 2026) => ({ year, week });

describe('FFM đầu kỳ, cuối kỳ', () => {
  const t2026 = [pos('A', { 48: [100, 70, 80], 49: [110, 80, 85], 52: [120, 90, 95], 53: [999, 999, 999] }), pos('B', { 49: [10, 5, 5], 52: [10, 5, 6] }, 'Miền Nam')];
  const t2027 = [pos('A', { 0: [130, 95, 104], 1: [130, 104, 104] })];
  const tables = new Map([[2026, t2026], [2027, t2027]]);
  it('đầu kỳ lấy từ tuần trước kỳ, cuối kỳ lấy tuần 53 ở bảng 2027', () => {
    const p = hcPeriod(tables, [w(49), w(50), w(52), w(53)], w(48), {})!;
    expect(p.request).toEqual([100, 130]);
    expect(p.current).toEqual([85, 104]);
    expect(p.ratio).toBeCloseTo(0.8);
    expect(p.ref.week).toBe(53);
    expect(yearsOf([w(52), w(53)])).toEqual([2026, 2027]);
  });
  it('bảng 2027 chưa có tuần 53 thì dùng bảng 2026', () => {
    expect(hcPeriod(new Map([[2026, t2026]]), [w(53)], w(52), {})!.request[1]).toBe(999);
  });
  it('lọc theo miền; không có số thì null', () => {
    const p = hcPeriod(tables, [w(52)], w(49), { regions: ['Miền Nam'] })!;
    expect([p.request, p.current]).toEqual([[10, 10], [5, 6]]);
    expect(hcPeriod(tables, [w(50)], w(49), {})).toBeNull();
  });
});

let id = 0;
const rec = (o: Partial<EventRow>): EventRow => ({
  id: ++id, candidate_code: '', full_name: '', pic: 'TA1', site: 'A', position: 'x', region: 'Miền Bắc', dept: '', created_at: '', r1_date: null, r1_status: '', r1_sub_status: '',
  r2_date: null, r2_status: '', r2_sub_status: '', ob_date: null, ob_status: '', ob_sub_status: '', emp_status: '', attrition_date: null, attrition_reason: '', ...o,
});
const split = (o: Partial<SplitRow>, actual = [0, 0, 0, 0, 0, 0]) => ({ pic: 'TA1', site: 'A', position: 'x', region: 'Miền Bắc', status: 'Urgent', needs: 0, target: 0, role: 'TA' as const, ta: 'TA1', manual: false, ...o, actual });

describe('nguyên nhân rớt', () => {
  const rows = [
    rec({ r1_date: '2026-12-29', r1_status: 'Failed', r1_sub_status: 'Lương' }), rec({ r1_date: '2026-12-29', r1_status: 'Failed' }), rec({ r1_date: '2026-12-29', r1_status: 'Failed' }),
    rec({ r1_date: '2026-12-29', r1_status: 'Passed', r2_date: '2026-12-30', r2_status: 'Không liên lạc được' }),
    rec({ ob_date: '2026-12-30', ob_status: 'Noshow', site: 'B' }), rec({ r1_date: '2026-12-20', r1_status: 'Failed' }), rec({ r2_date: '2026-12-30', r2_status: 'KIV' }),
  ];
  const lost = lossesIn(rows, ['2026-12-28', '2027-01-03']);
  it('đếm theo ngày của từng vòng, lý do trống lấy theo trạng thái như 0063', () => {
    const d = dropRounds(lost);
    expect(d.map((x) => x.n)).toEqual([3, 1, 1]);
    expect(d[0].reasons).toEqual([['Lương', 1], ['(Chưa ghi lý do)', 2]]);
    expect(d[1].reasons[0][0]).toBe('Không liên lạc được');
    expect(d[2].reasons[0][0]).toBe('Không đến');
    expect(mainDrop(d)).toEqual({ round: 'r1', n: 3, reason: 'Lương', count: 1 });
    expect(mainDrop(dropRounds([]))).toBeNull();
  });
  it('gom job theo kho, vị trí: cộng mọi người được chia, gắn đúng lý do rớt', () => {
    const jobs = activeJobs([split({ target: 2 }, [10, 5, 4, 3, 2, 1]), split({ pic: 'Intern1', target: 1 }, [4, 1, 0, 0, 0, 0]), split({ site: 'B', target: 5 })], [8, 5, 3, 2, 1, 1], lost);
    expect(jobs.map((j) => [j.site, j.target, j.actual[0], j.plan[0], j.losses.length])).toEqual([['B', 5, 0, 40, 1], ['A', 3, 14, 24, 4]]);
    expect(jobs[1].pics).toEqual(['TA1', 'Intern1']);
  });
});

describe('% thực đạt', () => {
  it('HOBO tách khỏi miền', () => {
    expect(groupOf({ site: 'Head Office', region: 'Miền Nam' })).toBe('HOBO');
    expect(groupOf({ site: 'HO-HN', region: 'North' })).toBe('HOBO');
    expect(groupOf({ site: 'A', region: 'South' })).toBe('Miền Nam');
    expect(groupOf({ site: 'A', region: '' })).toBeNull();
  });
  it('target tháng: dòng chung trước, không có thì cộng theo TA', () => {
    const t = (pic: string, value: number, position = '') => ({ pic, position, dept: '', value });
    expect(monthTargets([t('', 50), t('TA1', 10), t('TA2', 5), t('TA1', 99, 'x')]).team).toBe(50);
    expect(monthTargets([t('TA1', 10), t('TA2', 5)]).team).toBe(15);
    expect(monthTargets([t('', 50), t('TA1', 10)], '', 'TA1').team).toBe(10);
    expect(monthTargets([]).team).toBeNull();
  });
  describe('mức 5 OB mỗi tuần cho TA, 2 cho Intern', () => {
    const V = 'TA4-V.Khanh', M = 'TA5-M.Khanh', both = 'M.Khanh+V.Khanh';
    const base = personTargets(['TA1', V, M, 'Intern8-K.Linh', '']);
    it('hai Khanh chung một mức 5', () => {
      expect(Object.fromEntries(base)).toEqual({ TA1: 5, [both]: 5, 'Intern8-K.Linh': 2 });
    });
    it('tháng nhân số tuần, gồm tuần chưa tới; số đặt riêng được ưu tiên', () => {
      expect([weekCount('2026-12'), weekCount('2026-11')]).toEqual([5, 4]);
      const t = monthTargets([], '', '', base, 5);
      expect([t.team, t.byPic.get('TA1'), t.byPic.get(both), t.byPic.get('Intern8-K.Linh')]).toEqual([60, 25, 25, 10]);
      const own = monthTargets([{ pic: 'TA1', position: '', dept: '', value: 9 }], '', '', base, 5);
      expect([own.team, own.byPic.get('TA1')]).toEqual([44, 9]);
      expect(monthTargets([], '', V, base, 5)).toEqual({ team: 25, byPic: new Map([[both, 25]]) });
    });
    it('gộp OB hai Khanh, kể cả khi hồ sơ người kia chỉ có số đếm; khu vực vẫn theo phần chia', () => {
      const ob = (pic: string) => rec({ pic, ob_date: '2026-12-29', ob_status: 'Joined' });
      const goal = monthTargets([], '', '', base, 5), list = [split({ pic: V, target: 3 })];
      const get = (rows: ReturnType<typeof fulfilRows>, n: string) => rows.find((r) => r.name === n);
      const all = fulfilRows([ob(V), ob(M)], list, goal, nowSpans(TODAY), { base });
      expect(get(all, both)).toMatchObject({ week: { ob: 2, target: 5 }, month: { ob: 2, target: 25 } });
      expect(get(all, 'Cả team')?.week).toEqual({ ob: 2, target: 12 });
      expect(get(all, 'Miền Bắc')?.week.target).toBe(3);
      const extra = [{ pic: M, site: 'A', region: 'Miền Bắc', week: 1, month: 4 }];
      expect(get(fulfilRows([ob(V)], list, goal, nowSpans(TODAY), { base, extra }), both)).toMatchObject({ week: { ob: 2 }, month: { ob: 5 } });
    });
  });
  describe('target tháng theo khu vực', () => {
    const weeks = [49, 50, 51].map((week) => ({ year: 2026, week }));
    const p = (site: string, region: string, w: Record<string, [number, number, string?]>, position = 'NV') => ({
      site, region, position, dept: 'D', rank: '6A', pic: 'TA1',
      weeks: Object.fromEntries(Object.entries(w).map(([k, [needs, ob, status]]) => [k, { needs, ob, status: status ?? 'Urgent' }])),
    }) as unknown as FfmPosition;
    const run = (list: FfmPosition[], f = {}) => Object.fromEntries(regionTargets(new Map([[2026, list]]), weeks, f));
    it('phần chưa tuyển được không cộng lại, chỉ cộng phần phát sinh', () => {
      expect(run([p('A', 'Miền Bắc', { 49: [10, 0], 50: [10, 0], 51: [10, 0] })])).toEqual({ 'Miền Bắc': 10 });
      expect(run([p('A', 'Miền Bắc', { 49: [10, 3], 50: [9, 0], 51: [9, 0] })])).toEqual({ 'Miền Bắc': 12 });
    });
    it('tính theo từng vị trí, tách HOBO, bỏ vị trí không đang tuyển', () => {
      expect(run([
        p('A', 'Miền Bắc', { 49: [5, 0], 50: [0, 0] }), p('A', 'Miền Bắc', { 49: [0, 0], 50: [5, 0] }, 'TK'),
        p('Head Office', 'Miền Nam', { 49: [2, 0] }), p('B', 'Miền Nam', { 49: [7, 0, 'On-hold'] }),
      ])).toEqual({ 'Miền Bắc': 10, HOBO: 2 });
    });
    it('tuần chưa nhập Needs thì bỏ qua; theo ô lọc Kho', () => {
      const list = [p('A', 'Miền Bắc', { 49: [10, 0], 50: [0, 2], 51: [8, 0] }), p('B', 'Miền Nam', { 49: [4, 0], 51: [4, 0] })];
      expect(run(list)).toEqual({ 'Miền Bắc': 10, 'Miền Nam': 4 });
      expect(run(list, { site: 'B' })).toEqual({ 'Miền Nam': 4 });
    });
    it('vào đúng dòng khu vực', () => {
      const rows = fulfilRows([], [], monthTargets([]), nowSpans(TODAY), { areas: new Map([['Miền Bắc', 12]]) });
      expect(rows.map((r) => [r.name, r.month.target])).toEqual([['Cả team', null], ['Miền Bắc', 12]]);
    });
  });
  it('tuần và tháng đếm riêng theo ngày OB, chỉ tính Joined', () => {
    const obs = [
      rec({ ob_date: '2026-12-29', ob_status: 'Joined' }), rec({ ob_date: '2026-12-05', ob_status: 'Joined', pic: 'TA2', region: 'Miền Nam' }),
      rec({ ob_date: '2027-01-02', ob_status: 'Joined', site: 'Head Office' }), rec({ ob_date: '2026-12-29', ob_status: 'Accepted' }),
    ];
    const rows = fulfilRows(obs, [split({ target: 4 })], monthTargets([{ pic: 'TA1', position: '', dept: '', value: 2 }]), nowSpans(TODAY));
    const get = (n: string) => rows.find((r) => r.name === n)!;
    expect(rows.map((r) => r.name)).toEqual(['Cả team', 'Miền Bắc', 'Miền Nam', 'HOBO', 'TA1', 'TA2']);
    expect([get('Cả team').week, get('Cả team').month]).toEqual([{ ob: 2, target: 4 }, { ob: 2, target: 2 }]);
    expect(get('HOBO').week.ob).toBe(1);
    expect(get('Miền Bắc').month.target).toBeNull();
    expect(pctOf(get('TA1').month)).toBe(0.5);
    expect(pctOf(get('TA2').week)).toBeNull();
  });
});
