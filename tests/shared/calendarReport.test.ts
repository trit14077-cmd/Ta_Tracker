import { describe, expect, it } from 'vitest';
import { calendarFileName, calendarSheet, clipboardTable, filterCalendar, reportSheet, resultGroup, showPhone, sitePeople, siteReport, type CalendarItem } from '../../shared/calendarReport.ts';

const ev = (o: Partial<CalendarItem>): CalendarItem => ({
  id: 'x', kind: 'r1', date: '2026-12-23', time: '09:00', title: '', candidate_id: 1, full_name: 'A', position: 'NV Kho', site: 'Kho 1', region: 'Miền Bắc', dept: 'Ambient Retail', ...o,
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
    const ids = (k: string, r: string) => filterCalendar(list, k, r).map((e) => e.id).join('');
    expect(list.map(resultGroup)).toEqual(['pass', 'fail', 'wait', null]);
    expect([ids('', ''), ids('ob', ''), ids('', 'wait'), ids('ob', 'pass')]).toEqual(['abcd', 'b', 'c', '']);
  });
  it('bảng Excel: báo kho đúng 6 cột mẫu, lịch thêm loại, TA, kết quả, nội dung', () => {
    const a = ev({ id: 'a', phone: '987030035', time: '14:00', status: 'Passed' });
    expect(reportSheet([a])).toEqual([['Họ tên', 'SĐT', 'Vị trí', 'Kho', 'Ngày', 'Giờ'], ['A', '0987030035', 'NV Kho', 'Kho 1', '23/12/2026', '14:00']]);
    const t = ev({ id: 't', kind: 'event', candidate_id: 0, full_name: '', title: 'Họp', position: '', site: '', region: '', dept: '' });
    expect(calendarSheet([{ ...a, pic: 'TA1' }, { ...t, pic: '' }], (k) => k).slice(1)).toEqual([
      ['Họp', '', '', '', '', '23/12/2026', '09:00', '', 'event', '', '', 'Họp'],
      ['A', 'Miền Bắc', 'Ambient Retail', 'Kho 1', 'NV Kho', '23/12/2026', '14:00', '0987030035', 'r1', 'TA1', 'Passed', ''],
    ]);
    expect(calendarFileName(['Bao_kho', 'FMCG Hậu Giang', '2026-12-23'])).toBe('Bao_kho_FMCG_Hau_Giang_2026-12-23.xlsx');
  });
  it('copy dán sheet: giữ số 0 đầu, không vỡ ô vì xuống dòng hay ký tự HTML', () => {
    const c = clipboardTable([['A & <B>', '0987030035'], ['x\ny\tz', '9:00']]);
    expect(c.text).toBe('A & <B>\t0987030035\nx y z\t9:00');
    expect(c.html).toContain('<td>A &amp; &lt;B&gt;</td>');
    expect(c.html).toContain(`mso-number-format:'\\@'`);
    expect(c.html).toContain('data-sheets-value="{&quot;1&quot;:2,&quot;2&quot;:&quot;0987030035&quot;}"');
  });
  it('thêm lại số 0 đầu cho SĐT 9 chữ số', () => {
    expect([showPhone('987030035'), showPhone('0987030035'), showPhone('')]).toEqual(['0987030035', '0987030035', '']);
  });
});
