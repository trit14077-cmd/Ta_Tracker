// Task 34: số liệu của tab "Tổng quan" (frontend/src/components/overviewCalc.ts).
// Ngày cố định: thứ Tư 2026-12-02, tuần bắt đầu thứ Hai 2026-11-30.
import { describe, expect, it } from 'vitest';
import {
  addDays, buildFfmSites, buildOverview, countDropdownPending, countSeatOpen, countWdOpen, ddmm, filterTasks,
  localIso, mondayOf, taskStatus, WEEKDAY, toDate,
} from '../../frontend/src/components/overviewCalc.ts';
import type { FfmPosition } from '../../shared/ffm.ts';

const TODAY = '2026-12-02';

// Dựng dữ liệu theo đúng hình dạng TaskItem / CalendarEvent / AlertsData của services/opsService.ts
// (không import kiểu từ đó: services kéo theo supabase, typecheck gốc không có import.meta.env).
type Kind = 'task' | 'interview' | 'r1' | 'r2' | 'ob' | 'event';
const brief = { candidate_id: 1, candidate_code: 'UV1', full_name: 'Ứng viên', pic: 'TA1' };

function task(id: number, due: string, due_time = '', status: 'open' | 'done' = 'open') {
  return {
    ...brief, id, title: `Việc ${id}`, type: 'call', due, due_time, priority: 'normal', status,
    owner: 'ta1', note: '', created_by: 'ta1', created_at: '', done_at: '',
  };
}

function ev(id: string, kind: Kind, date: string, time = '') {
  return { ...brief, id, kind, title: id, date, time, end_time: '', done: false, note: '' };
}

function alerts(missing: number, noHr: number) {
  return {
    counts: { overdue: 0, due_soon: 0, passed_no_hr: noHr, missing_docs: missing },
    overdue: [],
    due_soon: [],
    passed_no_hr: Array.from({ length: noHr }, (_, i) => ({ ...brief, candidate_id: 100 + i })),
    missing_docs: Array.from({ length: missing }, (_, i) => ({ ...brief, candidate_id: 200 + i, detail: 'Thiếu CCCD' })),
    today: TODAY,
  };
}

describe('xử lý ngày', () => {
  it('addDays qua tháng và qua năm', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('mondayOf trả về thứ Hai của tuần, chủ nhật thuộc tuần trước', () => {
    expect(mondayOf('2026-12-02')).toBe('2026-11-30');
    expect(mondayOf('2026-11-30')).toBe('2026-11-30');
    expect(mondayOf('2026-12-06')).toBe('2026-11-30'); // chủ nhật
    expect(mondayOf('2026-12-07')).toBe('2026-12-07');
  });

  it('ddmm và thứ trong tuần', () => {
    expect(ddmm('2026-12-02')).toBe('02/12');
    expect(ddmm('')).toBe('');
    expect(WEEKDAY[toDate('2026-12-02').getUTCDay()]).toBe('T4');
    expect(WEEKDAY[toDate('2026-12-06').getUTCDay()]).toBe('CN');
  });

  it('localIso lấy theo giờ máy, không theo UTC', () => {
    expect(localIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localIso(new Date(2026, 11, 31, 0, 1))).toBe('2026-12-31');
  });
});

describe('trạng thái và đếm việc', () => {
  it('taskStatus: quá hạn, hôm nay, sắp tới; việc không có hạn tính là sắp tới', () => {
    expect(taskStatus({ due: '2026-12-01' }, TODAY)).toBe('late');
    expect(taskStatus({ due: TODAY }, TODAY)).toBe('today');
    expect(taskStatus({ due: '2026-12-03' }, TODAY)).toBe('next');
    expect(taskStatus({ due: '' }, TODAY)).toBe('next');
  });

  it('đếm theo từng nhóm và sắp xếp theo hạn rồi theo giờ, việc không hạn xuống cuối', () => {
    const v = buildOverview({
      today: TODAY,
      tasks: [task(1, ''), task(2, TODAY, '14:00'), task(3, '2026-11-28'), task(4, TODAY, '09:00'), task(5, '2026-12-10')],
      events: [],
      alerts: null,
    });
    expect(v.counts).toEqual({ all: 5, late: 1, today: 2, next: 2 });
    expect(v.tasks.map((k) => k.id)).toEqual([3, 4, 2, 5, 1]);
  });

  it('không làm thay đổi mảng tasks đầu vào', () => {
    const input = [task(1, '2026-12-05'), task(2, '2026-12-01')];
    buildOverview({ today: TODAY, tasks: input, events: [], alerts: null });
    expect(input.map((k) => k.id)).toEqual([1, 2]);
  });

  it('filterTasks lọc theo tab và giới hạn số dòng', () => {
    const tasks = [
      ...Array.from({ length: 10 }, (_, i) => task(i + 1, TODAY)),
      task(20, '2026-11-01'),
      task(21, '2026-12-20'),
    ];
    const v = buildOverview({ today: TODAY, tasks, events: [], alerts: null });
    expect(filterTasks(v, 'all')).toHaveLength(8);
    expect(filterTasks(v, 'late').map((k) => k.id)).toEqual([20]);
    expect(filterTasks(v, 'today')).toHaveLength(8);
    expect(filterTasks(v, 'today', 20)).toHaveLength(10);
    expect(filterTasks(v, 'next').map((k) => k.id)).toEqual([21]);
  });
});

describe('lịch hôm nay, phỏng vấn, OB', () => {
  const events = [
    ev('ob-hom-nay', 'ob', TODAY, '08:00'),
    ev('r1-chieu', 'r1', TODAY, '14:00'),
    ev('r2-sang', 'r2', TODAY, '09:30'),
    ev('pv-khac', 'interview', TODAY),
    ev('su-kien', 'event', TODAY, '11:00'),
    ev('viec', 'task', TODAY, '07:00'),
    ev('r1-hom-qua', 'r1', '2026-12-01', '10:00'),
    ev('ob-ngay-7', 'ob', '2026-12-09'),
    ev('ob-ngay-8', 'ob', '2026-12-10'),
    ev('ob-hom-qua', 'ob', '2026-12-01'),
  ];
  const v = buildOverview({ today: TODAY, tasks: [], events, alerts: null });

  it('lịch hôm nay bỏ việc (task), xếp theo giờ, sự kiện không giờ xuống cuối', () => {
    expect(v.evToday.map((e) => e.id)).toEqual(['ob-hom-nay', 'r2-sang', 'su-kien', 'r1-chieu', 'pv-khac']);
  });

  it('phỏng vấn hôm nay gồm R1, R2 và phỏng vấn khác', () => {
    expect(v.interviewsToday.map((e) => e.id)).toEqual(['r2-sang', 'r1-chieu', 'pv-khac']);
  });

  it('OB trong 7 ngày tới tính cả hôm nay và ngày thứ 7, không tính hôm qua và ngày thứ 8', () => {
    expect(v.obSoon.map((e) => e.id).sort()).toEqual(['ob-hom-nay', 'ob-ngay-7']);
  });
});

describe('biểu đồ 2 tuần', () => {
  it('10 ngày làm việc từ thứ Hai tuần này, bỏ thứ Bảy và Chủ nhật', () => {
    const v = buildOverview({ today: TODAY, tasks: [], events: [], alerts: null });
    expect(v.bars.map((b) => b.d)).toEqual([
      '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04',
      '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11',
    ]);
    expect(v.maxBar).toBe(1); // không có lịch thì cột cao nhất vẫn là 1 để không chia cho 0
  });

  it('đếm R1, R2 (gồm phỏng vấn khác), OB theo ngày; lịch cuối tuần và ngoài 2 tuần không tính', () => {
    const v = buildOverview({
      today: TODAY,
      tasks: [],
      alerts: null,
      events: [
        ev('a', 'r1', '2026-12-01'), ev('b', 'r1', '2026-12-01'), ev('c', 'r2', '2026-12-01'),
        ev('d', 'interview', '2026-12-01'), ev('e', 'ob', '2026-12-01'), ev('f', 'event', '2026-12-01'),
        ev('g', 'ob', '2026-12-11'),
        ev('h', 'r1', '2026-12-05'), // thứ Bảy
        ev('i', 'r1', '2026-12-14'), // tuần thứ 3
      ],
    });
    const byDay = Object.fromEntries(v.bars.map((b) => [b.d, b]));
    expect(byDay['2026-12-01']).toEqual({ d: '2026-12-01', r1: 2, r2: 2, ob: 1 });
    expect(byDay['2026-12-11']).toEqual({ d: '2026-12-11', r1: 0, r2: 0, ob: 1 });
    expect(v.bars.reduce((s, b) => s + b.r1 + b.r2 + b.ob, 0)).toBe(6);
    expect(v.maxBar).toBe(5);
  });
});

describe('hồ sơ đang kẹt', () => {
  it('ghép thiếu giấy tờ (giữ chi tiết) trước, rồi đạt R2 chưa có thông tin nhân sự', () => {
    const v = buildOverview({ today: TODAY, tasks: [], events: [], alerts: alerts(2, 1) });
    expect(v.stuck).toHaveLength(3);
    expect(v.stuck.map((c) => c.why)).toEqual([
      'Offer còn thiếu giấy tờ', 'Offer còn thiếu giấy tờ', 'Đạt R2, chưa có thông tin nhân sự',
    ]);
    expect(v.stuck[0].detail).toBe('Thiếu CCCD');
    expect(v.stuck[2].detail).toBe('');
  });

  it('không tải được cảnh báo thì danh sách rỗng', () => {
    expect(buildOverview({ today: TODAY, tasks: [], events: [], alerts: null }).stuck).toEqual([]);
  });
});

describe('Chờ bạn xử lý', () => {
  const seats = [
    { status: 'gui', owner_id: 'u1' },
    { status: 'xac_nhan', owner_id: 'u1' },
    { status: 'gui', owner_id: 'u2' },
    { status: 'nhap', owner_id: 'u1' },
    { status: 'da_cap', owner_id: 'u1' },
  ];

  it('mã ghế: TA chỉ đếm yêu cầu đã gửi hoặc đã xác nhận của mình', () => {
    expect(countSeatOpen(seats, { team: false, isAdmin: false, userId: 'u1' })).toBe(2);
    expect(countSeatOpen(seats, { team: false, isAdmin: false, userId: 'u3' })).toBe(0);
  });

  it('mã ghế: admin và chế độ Cả team đếm của mọi người', () => {
    expect(countSeatOpen(seats, { team: false, isAdmin: true, userId: 'u1' })).toBe(3);
    expect(countSeatOpen(seats, { team: true, isAdmin: false, userId: 'u1' })).toBe(3);
  });

  it('Drop-list chỉ đếm đề xuất đang chờ', () => {
    expect(countDropdownPending([{ status: 'pending' }, { status: 'approved' }, { status: 'pending' }, { status: 'rejected' }])).toBe(2);
  });

  it('WD đếm số hồ sơ, không đếm số bước', () => {
    expect(countWdOpen([{ record_id: 1 }, { record_id: 1 }, { record_id: 2 }])).toBe(2);
    expect(countWdOpen([])).toBe(0);
  });
});

describe('tiến độ tuyển theo kho (FFM)', () => {
  const pos = (site: string, weeks: FfmPosition['weeks']): FfmPosition => ({
    dept: 'Ambient', region: 'Miền Bắc', site, position: 'Thủ kho', pic: 'TA1', rank: '4A', ap: 10, weeks,
  });
  const NOW = new Date('2026-04-15T00:00:00Z'); // tuần ISO 16

  it('lấy tuần mới nhất có Actual, không vượt tuần hiện tại', () => {
    const { week } = buildFfmSites(
      [pos('DC A', { '14': { request: 10, actual_end: 5 }, '15': { request: 10, actual_end: 6 }, '20': { request: 10, actual_end: 9 } })],
      NOW,
    );
    expect(week).toBe('15');
  });

  it('gom theo kho, bỏ kho không có Request, kho FFM/RQ thấp nhất lên đầu', () => {
    const { sites, week } = buildFfmSites(
      [
        pos('DC A', { '15': { request: 10, actual_end: 9 } }),
        pos('DC A', { '15': { request: 10, actual_end: 9 } }),
        pos('DC B', { '15': { request: 10, actual_end: 5 } }),
        pos('DC C', { '15': { request: 4, actual_end: 6 } }),
        pos('DC D', { '15': { request: 0, actual_end: 3 } }),
      ],
      NOW,
    );
    expect(week).toBe('15');
    expect(sites.map((s) => s.site)).toEqual(['DC B', 'DC A', 'DC C']);
    expect(sites[1]).toEqual({ site: 'DC A', request: 20, actual: 18, gap: 2, ffmRq: 0.9 });
    expect(sites[2].gap).toBe(-2); // tuyển dư
  });

  it('chưa có tuần nào có Actual thì không có bảng', () => {
    expect(buildFfmSites([pos('DC A', { '15': { request: 10, actual_end: 0 } })], NOW)).toEqual({ sites: [], week: null });
    expect(buildFfmSites([], NOW)).toEqual({ sites: [], week: null });
  });
});
