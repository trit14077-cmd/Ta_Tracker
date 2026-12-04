// Task 37: phần tính toán của giao diện điện thoại (frontend/src/mobile/mobileLogic.ts).
import { describe, expect, it } from 'vitest';
import {
  buildToday, callName, initial, lateLabel, longDate, MOBILE_AUTO, mobileTabs, normalizePref, pickUi, prefFromSearch,
} from '../../frontend/src/mobile/mobileLogic.ts';

const TODAY = '2026-12-04';
const who = { candidate_id: 1, candidate_code: 'UV1', full_name: 'Ứng viên' };
const task = (id: number, due: string, due_time = '', status: 'open' | 'done' = 'open') => ({ ...who, id, title: `Việc ${id}`, due, due_time, status });
const ev = (id: string, kind: string, date: string, time = '', done = false) => ({ ...who, id, kind, title: id, date, time, done });

describe('chọn giao diện', () => {
  it('màn rộng luôn là bản máy tính', () => {
    expect(pickUi(false, 'mobile', true)).toBe('desktop');
    expect(pickUi(false, 'auto', true)).toBe('desktop');
  });
  it('màn hẹp: theo lựa chọn, auto theo cờ bật', () => {
    expect(pickUi(true, 'desktop', true)).toBe('desktop');
    expect(pickUi(true, 'mobile', false)).toBe('mobile');
    expect(pickUi(true, 'auto', true)).toBe('mobile');
    expect(pickUi(true, 'auto', false)).toBe('desktop');
  });
  it('task 37 xong (PR 5/5): đã bật tự chuyển cho màn hẹp', () => {
    expect(MOBILE_AUTO).toBe(true);
    expect(pickUi(true, 'auto')).toBe('mobile');
    expect(pickUi(false, 'auto')).toBe('desktop');
  });
  it('đọc lựa chọn đã lưu và trên link', () => {
    expect(normalizePref('mobile')).toBe('mobile');
    expect(normalizePref(null)).toBe('auto');
    expect(normalizePref('xyz')).toBe('auto');
    expect(prefFromSearch('?ui=mobile')).toBe('mobile');
    expect(prefFromSearch('?a=1&ui=desktop')).toBe('desktop');
    expect(prefFromSearch('?ui=lung-tung')).toBeNull();
    expect(prefFromSearch('')).toBeNull();
  });
});

describe('thanh điều hướng dưới', () => {
  it('TA và Admin mỗi bên 5 mục', () => {
    expect(mobileTabs('pic')).toEqual(['home', 'search', 'add', 'calendar', 'notifications']);
    expect(mobileTabs('admin')).toEqual(['admin_home', 'search', 'approvals', 'calendar', 'notifications']);
  });
});

describe('việc hôm nay', () => {
  it('quá hạn trước (cũ nhất trước), rồi hôm nay theo giờ, không giờ xếp cuối', () => {
    const r = buildToday(
      [task(1, '2026-12-03'), task(2, TODAY, '14:30:00'), task(3, TODAY), task(4, '2026-11-30'), task(5, '2026-12-05'), task(6, TODAY, '', 'done')],
      [ev('a', 'r1', TODAY, '09:00'), ev('b', 'task', TODAY, '08:00'), ev('c', 'r2', '2026-12-05', '10:00'), ev('d', 'interview', TODAY, '07:00', true)],
      TODAY,
    );
    expect(r.items.map((x) => x.key)).toEqual(['t4', 't1', 'ea', 't2', 't3']);
    expect(r.late).toBe(2);
    expect(r.today).toBe(3);
    expect(r.items[2]).toMatchObject({ kind: 'interview', when: '09:00', late: false });
    expect(r.items[3]).toMatchObject({ kind: 'task', when: '14:30', task_id: 2 });
  });
  it('không có gì', () => {
    expect(buildToday([], [], TODAY)).toEqual({ items: [], today: 0, late: 0 });
  });
});

describe('chữ hiển thị', () => {
  it('nhãn quá hạn', () => {
    expect(lateLabel('2026-12-03', TODAY)).toBe('Hôm qua');
    expect(lateLabel('2026-11-30', TODAY)).toBe('30/11');
    expect(lateLabel('2026-12-31', '2027-01-01')).toBe('Hôm qua');
  });
  it('ngày dài', () => {
    expect(longDate(TODAY)).toBe('Thứ Sáu, 04/12/2026');
    expect(longDate('2026-12-06', 'en')).toBe('Sunday, 06/12/2026');
  });
  it('tên gọi và chữ cái đầu', () => {
    expect(callName('Nguyễn Thị Lan')).toBe('Lan');
    expect(initial('Nguyễn Thị lan')).toBe('L');
    expect(callName('  ')).toBe('');
    expect(initial('')).toBe('?');
  });
});
