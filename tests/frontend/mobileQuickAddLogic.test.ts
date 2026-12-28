// Task 37 (phần 3): Thêm nhanh + Lịch trên điện thoại (frontend/src/mobile/quickAddLogic.ts).
import { describe, expect, it } from 'vitest';
import {
  activeValues, addDaysIso, countByDay, dayEvents, EMPTY_QUICK_ADD, mondayIso, quickAddErrors, quickAddPayload, siteOptions,
  weekDays, weekTitle,
} from '../../frontend/src/mobile/quickAddLogic.ts';

const cfg = {
  lists: {
    site: [{ value: 'Sóng Thần', active: true }, { value: 'Củ Chi', active: true }, { value: 'Cũ', active: false }],
    position: [{ value: 'Nhân viên kho', active: true }, { value: 'Ngừng', active: false }],
  },
  subSourceMapping: {},
  regionToLocations: { 'Miền Nam': ['Bình Dương', 'TP HCM'] },
  locationToSites: { 'Bình Dương': ['Sóng Thần', 'Cũ'], 'TP HCM': ['Củ Chi'] },
};

describe('danh sách Site gộp', () => {
  it('mỗi Site kèm Tỉnh + Vùng, bỏ Site ngừng dùng, xếp theo tên', () => {
    expect(siteOptions(cfg)).toEqual([
      { site: 'Củ Chi', location: 'TP HCM', region: 'Miền Nam' },
      { site: 'Sóng Thần', location: 'Bình Dương', region: 'Miền Nam' },
    ]);
  });
  it('giá trị đang dùng', () => {
    expect(activeValues(cfg, 'position')).toEqual(['Nhân viên kho']);
    expect(activeValues(cfg, 'khong_co')).toEqual([]);
  });
});

describe('thêm nhanh', () => {
  const ok = { ...EMPTY_QUICK_ADD, full_name: ' Nguyễn  Văn A ', phone: '0912345678', gender: 'Nam', birth: '1999', position: 'Nhân viên kho', site: 'Sóng Thần', sub_source: 'Facebook' };
  const today = new Date('2026-12-04T00:00:00');
  it('báo đủ ô thiếu', () => {
    expect(Object.keys(quickAddErrors(EMPTY_QUICK_ADD, today)).sort()).toEqual(['full_name', 'gender', 'phone', 'position', 'site', 'sub_source']);
    expect(quickAddErrors(ok, today)).toEqual({});
  });
  it('năm sinh sai thì báo theo quy tắc chung', () => {
    expect(quickAddErrors({ ...ok, birth: '' }, today).birth).toBeUndefined();
    expect(quickAddErrors({ ...ok, birth: '2020' }, today).birth).toMatch(/Năm sinh phải từ/);
    expect(quickAddErrors({ ...ok, birth: 'abc' }, today).birth).toMatch(/không hợp lệ/);
    expect(quickAddErrors({ ...ok, birth: '15/08/1999' }, today).birth).toBeUndefined();
  });
  it('hồ sơ gửi lên: điền Tỉnh + Vùng theo Site, gọn tên, R1 Pending khi có ngày hẹn', () => {
    const sites = siteOptions(cfg);
    const p = quickAddPayload(ok, 'TA1', 'TA10001', sites);
    expect(p).toMatchObject({ candidate_code: 'TA10001', pic: 'TA1', full_name: 'Nguyễn Văn A', site: 'Sóng Thần', location: 'Bình Dương', region: 'Miền Nam' });
    expect(p.r1_date).toBeUndefined();
    expect(p.r1_status).toBeUndefined();
    expect(quickAddPayload({ ...ok, r1_date: '2026-12-05' }, 'TA1', 'X', sites)).toMatchObject({ r1_date: '2026-12-05', r1_status: 'Pending' });
  });
});

describe('lịch', () => {
  it('tuần bắt đầu thứ Hai', () => {
    expect(mondayIso('2026-12-04')).toBe('2026-11-30');
    expect(mondayIso('2026-12-06')).toBe('2026-11-30');
    expect(mondayIso('2026-11-30')).toBe('2026-11-30');
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    const w = weekDays('2026-12-04');
    expect(w.map((d) => d.wd)).toEqual(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);
    expect(w.map((d) => d.day)).toEqual([30, 1, 2, 3, 4, 5, 6]);
  });
  it('tiêu đề tháng', () => {
    expect(weekTitle('2026-12-10')).toBe('Tháng 12/2026');
    expect(weekTitle('2026-12-04')).toBe('Tháng 11–12/2026');
    expect(weekTitle('2026-12-31')).toBe('12/2026 – 01/2027');
  });
  it('lịch trong ngày theo giờ, đếm theo ngày', () => {
    const ev = [
      { id: 'a', kind: 'r2', date: '2026-12-04', time: '14:30', done: false },
      { id: 'b', kind: 'r1', date: '2026-12-04', time: '09:00', done: false },
      { id: 'c', kind: 'task', date: '2026-12-04', time: '', done: false },
      { id: 'd', kind: 'ob', date: '2026-12-05', time: '08:00', done: false },
    ];
    expect(dayEvents(ev, '2026-12-04').map((e) => e.id)).toEqual(['b', 'a', 'c']);
    expect(countByDay(ev)).toEqual({ '2026-12-04': 3, '2026-12-05': 1 });
  });
});
