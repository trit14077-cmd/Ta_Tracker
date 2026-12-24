import { describe, expect, it } from 'vitest';
import { filterCalendar, resultGroup, showPhone, sitePeople, siteReport, type CalendarItem } from '../../shared/calendarReport.ts';

const ev = (o: Partial<CalendarItem>): CalendarItem => ({
  id: 'x', kind: 'r1', date: '2026-12-23', time: '09:00', title: '', candidate_id: 1, full_name: 'A', position: 'NV Kho', site: 'Kho 1', ...o,
});

describe('calendarReport', () => {
  it('đếm người khác nhau theo kho, bỏ mục không gắn hồ sơ hoặc chưa có kho', () => {
    expect(sitePeople([ev({}), ev({ kind: 'r2' }), ev({ candidate_id: 2, site: 'Kho 0' }), ev({ candidate_id: 0 }), ev({ candidate_id: 3, site: '' })]))
      .toEqual([{ site: 'Kho 0', people: 1 }, { site: 'Kho 1', people: 1 }]);
  });
  it('chỉ lấy phỏng vấn của kho, bỏ buổi hủy, xếp theo giờ, chưa có giờ ở cuối', () => {
    const r = siteReport([
      ev({ id: 'a', time: '' }), ev({ id: 'b', candidate_id: 2, time: '14:00', position: 'Tài xế' }), ev({ id: 'c', candidate_id: 3, time: '9:00' }),
      ev({ id: 'd', candidate_id: 4, status: 'Canceled' }), ev({ id: 'e', kind: 'ob' }), ev({ id: 'f', site: 'Kho 2' }),
    ], 'Kho 1');
    expect(r.rows.map((e) => e.id)).toEqual(['c', 'b', 'a']);
    expect(r.people).toBe(3);
    expect(r.canceled).toBe(1);
    expect(r.positions).toEqual([{ position: 'NV Kho', people: 2 }, { position: 'Tài xế', people: 1 }]);
  });
  it('một người hai vòng trong ngày: hai dòng, đếm một người', () => {
    const r = siteReport([ev({ id: 'a' }), ev({ id: 'b', kind: 'r2', time: '10:00' })]);
    expect([r.rows.length, r.people, r.positions[0].people]).toEqual([2, 1, 1]);
  });
  it('lọc theo loại và kết quả, chưa chọn gì thì lấy hết', () => {
    const list = [ev({ id: 'a', status: 'Passed' }), ev({ id: 'b', kind: 'ob', status: 'Noshow' }), ev({ id: 'c', kind: 'r2', status: '' }), ev({ id: 'd', kind: 'event' })];
    const ids = (k: string[], r: ('pass' | 'fail' | 'wait')[]) => filterCalendar(list, new Set(k), new Set(r)).map((e) => e.id).join('');
    expect(list.map(resultGroup)).toEqual(['pass', 'fail', 'wait', null]);
    expect([ids([], []), ids(['r1', 'ob'], []), ids([], ['wait']), ids(['ob'], ['pass'])]).toEqual(['abcd', 'ab', 'c', '']);
  });
  it('thêm lại số 0 đầu cho SĐT 9 chữ số', () => {
    expect([showPhone('987030035'), showPhone('0987030035'), showPhone('')]).toEqual(['0987030035', '0987030035', '']);
  });
});
