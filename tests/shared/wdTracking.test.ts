// Thống kê bước WD đang làm cho tab Tổng quan và Nhắc việc của Follow WD.
import { describe, expect, it } from 'vitest';
import { WD_STEPS } from '../../shared/wdFlow.ts';
import { canonicalAssignee, NO_ASSIGNEE, stageBreakdown, stageCounts, stepStats, waitDays, type OpenStepLike, currentPayPeriod, inPayPeriod, payPeriodLabel, payPeriodOf, payPeriodStart } from '../../shared/wdTracking.ts';

const NOW = new Date('2026-12-10T12:00:00Z');
const o = (record_id: number, step_key: string, started_at: string | null, pending_at = ''): OpenStepLike => ({ record_id, step_key, pending_at, started_at });

describe('waitDays', () => {
  it('tính số ngày tròn đã chờ', () => {
    expect(waitDays('2026-12-10T00:00:00Z', NOW)).toBe(0);
    expect(waitDays('2026-12-07T11:00:00Z', NOW)).toBe(3);
  });
  it('không có mốc hoặc mốc hỏng: null; mốc tương lai: 0', () => {
    expect(waitDays(null, NOW)).toBeNull();
    expect(waitDays('khong-phai-ngay', NOW)).toBeNull();
    expect(waitDays('2027-01-01T00:00:00Z', NOW)).toBe(0);
  });
});

describe('stepStats', () => {
  const open = [
    o(1, 'contract', '2026-12-05T12:00:00Z'), // 5 ngày
    o(2, 'contract', '2026-12-09T12:00:00Z'), // 1 ngày
    o(3, 'contract', null),
    o(1, 'hire', '2026-12-10T00:00:00Z'), // 0 ngày
    o(4, 'khong_co', '2026-12-01T00:00:00Z'), // bước lạ: bỏ qua
  ];
  it('đếm người, trung bình và lâu nhất theo từng bước; bước nhiều người đứng đầu', () => {
    const r = stepStats(open, NOW);
    expect(r.map((x) => x.key)).toEqual(['contract', 'hire']);
    expect(r[0]).toEqual({ key: 'contract', people: 3, avgDays: 3, maxDays: 5 });
    expect(r[1]).toEqual({ key: 'hire', people: 1, avgDays: 0, maxDays: 0 });
  });
  it('cùng một người hai lần cùng bước chỉ tính một người', () => {
    expect(stepStats([o(1, 'photo', null), o(1, 'photo', null)], NOW)[0].people).toBe(1);
  });
  it('không có mốc nào: trung bình và lâu nhất là null', () => {
    expect(stepStats([o(1, 'photo', null)], NOW)[0]).toMatchObject({ avgDays: null, maxDays: null });
  });
  it('bằng số người thì xếp theo thứ tự bước', () => {
    expect(stepStats([o(1, 'photo', null), o(2, 'hire', null)], NOW).map((x) => x.key)).toEqual(['hire', 'photo']);
  });
});

describe('stageCounts', () => {
  it('đếm hồ sơ khác nhau theo giai đoạn của bước đang mở', () => {
    const c = stageCounts([o(1, 'hire', null), o(1, 'org_assignment', null), o(2, 'hire', null), o(2, 'comp_head', null), o(3, 'photo', null), o(4, 'badge', null), o(5, 'khong_co', null)]);
    expect(c).toEqual({ 1: 2, 2: 1, 3: 1, 4: 1 });
  });
});

describe('stageBreakdown', () => {
  const stage1 = WD_STEPS.filter((d) => d.stage === 1).map((d) => d.key);
  const all = (id: number, keys: string[], status: string) => keys.map((k) => ({ record_id: id, step_key: k, status }));
  it('tách In-Progress / Done / Cut-off theo giai đoạn, mỗi hồ sơ một trạng thái mỗi giai đoạn', () => {
    const rows = [
      ...all(1, stage1, 'Done'), // xong cả giai đoạn 1
      ...all(2, stage1, 'Cut-off'), // cắt cả giai đoạn 1
      ...all(3, stage1.slice(0, 3), 'Done'), { record_id: 3, step_key: 'org_assignment', status: 'In-Progress' }, // còn bước mở
      ...all(4, stage1.slice(0, 2), 'Done'), // mới làm một phần, không còn bước mở: chưa tính
      { record_id: 5, step_key: 'comp_head', status: 'In-Progress' },
      { record_id: 5, step_key: 'khong_co', status: 'Done' },
    ];
    const b = stageBreakdown(rows);
    expect(b[1]).toEqual({ inProgress: 1, done: 1, cutOff: 1 });
    expect(b[2]).toEqual({ inProgress: 1, done: 0, cutOff: 0 });
    expect(b[3]).toEqual({ inProgress: 0, done: 0, cutOff: 0 });
  });
});

describe('canonicalAssignee', () => {
  it('gom tên khác hoa/thường và khoảng trắng; trống = chưa gán', () => {
    const seen = new Map<string, string>();
    expect(canonicalAssignee('Chị  A', seen)).toBe('Chị A');
    expect(canonicalAssignee('chị a ', seen)).toBe('Chị A');
    expect(canonicalAssignee('   ', seen)).toBe(NO_ASSIGNEE);
    expect(canonicalAssignee('', seen)).toBe(NO_ASSIGNEE);
  });
});

describe('kỳ lương', () => {
  it('26 tháng trước đến 25 tháng này, qua năm vẫn đúng', () => {
    expect(['2026-11-25', '2026-11-26', '2026-12-25', '2026-12-26'].map(payPeriodOf)).toEqual(['2026-11', '2026-12', '2026-12', '2027-01']);
    expect(payPeriodStart('2027-01')).toBe('2026-12-26');
    expect(payPeriodLabel('2027-01')).toBe('T1/2027 (26/12 – 25/01)');
  });
  it('ngày hiển thị DD/MM/YYYY vẫn tính được, chuỗi lạ không làm trắng màn', () => {
    expect(payPeriodOf('26/11/2026')).toBe('2026-12');
    expect(inPayPeriod('15/12/2026', '2026-12', '2026-12')).toBe(true);
    expect(inPayPeriod('15/10/2026', '2026-12', '2026-12')).toBe(false);
    expect(inPayPeriod('chưa rõ', '2026-12', '2026-12')).toBe(true);
  });
  it('kỳ hiện tại tính theo giờ Việt Nam', () => {
    expect(currentPayPeriod(new Date('2026-12-25T17:30:00Z'))).toBe('2027-01');
  });
  it('kỳ hiện tại giữ cả hồ sơ chưa có ngày OB; kỳ cũ chỉ lấy đúng kỳ', () => {
    expect(inPayPeriod('2026-11-25', '2026-12', '2026-12')).toBe(false);
    expect(inPayPeriod('', '2026-12', '2026-12')).toBe(true);
    expect(inPayPeriod('2026-12-28', '2026-12', '2026-12')).toBe(true);
    expect(inPayPeriod('2026-12-01', '2026-11', '2026-12')).toBe(false);
    expect(inPayPeriod('2026-01-01', '', '2026-12')).toBe(true);
  });
});
