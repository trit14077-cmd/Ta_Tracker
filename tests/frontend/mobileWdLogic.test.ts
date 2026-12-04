// Task 37 (bổ sung): Checklist WD + Theo dõi WD trên điện thoại (frontend/src/mobile/wdLogic.ts).
import { describe, expect, it } from 'vitest';
import {
  buildFollowRows, defaultOpenStage, hasWd, openRecordCount, prevUnmarked, stageViews, waitDays, waitLabel, wdCanEdit,
} from '../../frontend/src/mobile/wdLogic.ts';
import { WD_STEPS, type WdStepRow, type WdStepStatus } from '../../shared/wdFlow.ts';

const row = (key: string, status: WdStepStatus, extra: Partial<WdStepRow> = {}): WdStepRow => ({ step_key: key, status, pending_at: '', note: '', ...extra });
const map = (...rs: WdStepRow[]) => Object.fromEntries(rs.map((r) => [r.step_key, r]));
const stage = (n: number) => WD_STEPS.filter((d) => d.stage === n);
const NOW = new Date(2026, 11, 4, 10, 0, 0);

describe('wdCanEdit', () => {
  it('chỉ TA chủ hồ sơ, không lưu trữ', () => {
    expect(wdCanEdit({ role: 'pic', pic_code: 'IT1' }, { pic: 'IT1' })).toBe(true);
    expect(wdCanEdit({ role: 'pic', pic_code: 'IT1' }, { pic: 'IT2' })).toBe(false);
    expect(wdCanEdit({ role: 'pic', pic_code: 'IT1' }, { pic: 'IT1', is_archived: true })).toBe(false);
    expect(wdCanEdit({ role: 'pic', pic_code: '' }, { pic: '' })).toBe(false);
  });
  it('Admin chỉ xem', () => {
    expect(wdCanEdit({ role: 'admin', pic_code: 'IT1' }, { pic: 'IT1' })).toBe(false);
  });
  it('chỉ hồ sơ OB Joined có checklist', () => {
    expect(hasWd({ ob_status: 'Joined' })).toBe(true);
    expect(hasWd({ ob_status: 'Pending' })).toBe(false);
  });
});

describe('stageViews', () => {
  it('đếm Xong + Cut-off, bước còn lại để Xong cả giai đoạn', () => {
    const s1 = stage(1);
    const v = stageViews(map(row(s1[0].key, 'Done'), row(s1[1].key, 'Cut-off'), row(s1[2].key, 'In-Progress')));
    expect(v).toHaveLength(4);
    expect(v[0]).toMatchObject({ id: 1, finished: 2, total: s1.length, inProgress: 1, complete: false });
    expect(v[0].todo).not.toContain(s1[0].key);
    expect(v[0].todo).toContain(s1[2].key);
    expect(v[0].todo).toHaveLength(s1.length - 2);
    expect(v[1]).toMatchObject({ finished: 0, total: 5, complete: false });
  });
  it('giai đoạn mở sẵn: còn bước đang làm, không thì giai đoạn đầu chưa xong', () => {
    const all1 = stage(1).map((d) => row(d.key, 'Done'));
    expect(defaultOpenStage(stageViews(map(...all1)))).toBe(2);
    expect(defaultOpenStage(stageViews(map(row(stage(3)[0].key, 'In-Progress'))))).toBe(3);
    expect(defaultOpenStage(stageViews({}))).toBe(1);
    expect(defaultOpenStage(stageViews(map(...WD_STEPS.map((d) => row(d.key, 'Done')))))).toBeNull();
  });
});

describe('prevUnmarked', () => {
  it('chỉ bước đứng trước, cùng giai đoạn, chưa đánh dấu', () => {
    const s2 = stage(2);
    expect(prevUnmarked(map(row(s2[0].key, 'Done')), s2[2].key)).toEqual([s2[1].key]);
    expect(prevUnmarked({}, s2[0].key)).toEqual([]);
    expect(prevUnmarked({}, 'khong_co')).toEqual([]);
  });
});

describe('waitDays / waitLabel', () => {
  it('tính theo ngày lịch', () => {
    expect(waitDays(new Date(2026, 11, 4, 1).toISOString(), NOW)).toBe(0);
    expect(waitDays(new Date(2026, 10, 29, 23).toISOString(), NOW)).toBe(5);
    expect(waitDays(null, NOW)).toBeNull();
    expect(waitDays('abc', NOW)).toBeNull();
    expect(waitLabel(0)).toBe('hôm nay');
    expect(waitLabel(5)).toBe('5 ngày');
    expect(waitLabel(null)).toBe('');
  });
});

describe('buildFollowRows', () => {
  const s = (record_id: number, step_key: string, daysAgo: number | null, pending_at = '') => ({
    record_id, step_key, pending_at, started_at: daysAgo === null ? null : new Date(2026, 11, 4 - daysAgo, 9).toISOString(),
  });
  const people = new Map([[1, { name: 'An', code: 'E1' }], [2, { name: 'Bình', code: 'E2' }], [3, { name: 'Chi', code: 'E3' }]]);
  const prog = new Map([[1, { done: 10, cut_off: 2 }]]);

  it('mỗi hồ sơ một dòng theo bước đứng đầu, chờ lâu lên trước, quá 3 ngày là trễ', () => {
    const later = WD_STEPS[20].key;
    const earlier = WD_STEPS[5].key;
    const rows = buildFollowRows([s(1, later, 1), s(1, earlier, 5, 'BU HRD'), s(2, later, 2), s(9, later, 9)], people, prog, NOW);
    expect(rows.map((r) => r.id)).toEqual([1, 2]);
    expect(rows[0]).toMatchObject({ step: WD_STEPS[5].step, stage: WD_STEPS[5].stage, pending: 'BU HRD', days: 5, late: true, finished: 12, total: 37 });
    expect(rows[1]).toMatchObject({ days: 2, late: false, finished: 0 });
  });
  it('3 ngày chưa trễ; không có ngày xếp cuối; bỏ bước lạ', () => {
    const k = WD_STEPS[0].key;
    const rows = buildFollowRows([s(3, k, null), s(2, k, 3), s(1, 'la', 8)], people, new Map(), NOW);
    expect(rows.map((r) => [r.id, r.late])).toEqual([[2, false], [3, false]]);
  });
  it('đếm hồ sơ khác nhau', () => {
    expect(openRecordCount([{ record_id: 1 }, { record_id: 1 }, { record_id: 2 }])).toBe(2);
  });
});

describe('tiếng Anh cho câu có số', async () => {
  const { translateAll } = await import('../../frontend/src/i18nNew.ts');
  it.each([
    ['Checklist WD 14/37', 'WD checklist 14/37'],
    ['14/37 bước', '14/37 steps'],
    ['5 ngày', '5 days'],
    ['Xong cả giai đoạn 2', 'Mark stage 2 Done'],
    ['6 hồ sơ còn bước WD đang làm', '6 records with a WD step in progress'],
    ['Chờ trên 3 ngày · 2', 'Waiting over 3 days · 2'],
    ['Có 3 bước đứng trước chưa đánh dấu. Đặt các bước đó là Xong luôn?', '3 earlier steps are not marked. Mark them Done too?'],
    ['Đang làm', 'In progress'],
    ['hôm nay', 'today'],
  ])('%s', (vi, en) => {
    expect(translateAll(vi)).toBe(en);
  });
});
