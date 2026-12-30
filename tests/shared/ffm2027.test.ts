import { describe, expect, it } from 'vitest';
import { defaultWeekOfYear, FFM_BLANK, filterOptions, filterPositions, parseFfmTable, summaryDept } from '../../shared/ffm.ts';

const WEEK = ['Request', 'Actual Begin', 'Actual End', 'FFM/AP', 'FFM/RQ', 'GAP', 'Attrition', 'Thuyên chuyển', 'Status', 'Needs', 'OB', 'Incoming', 'GAP/Needs', 'Remark'];
const week = (status: string) => ['5', '3', '4', '1', '0.8', '1', '1', '', status, '6', '2', '7', '4', 'ghi chú', ''];
const row = (lead: string[], s1: string, s2 = '') => [...lead, ...week(s1), ...week(s2)];
const sheet = [
  ['FULFILLMENT UPDATE', '', '', '', '', '', '', '', '0', 'Week 1', ...new Array(14).fill(''), 'Week 2', ...new Array(14).fill('')],
  [],
  ['Region', 'Location', 'Unit', 'Dept', 'Site', 'Position', 'PIC', 'Rank', 'AP2027', ...WEEK.map((h) => `${h} W1`), '', ...WEEK.map((h) => `${h} W2`), ''],
  row(['Miền Bắc', 'Hưng Yên', 'Ambient FMCG', 'FMCG-Ops', 'FMCG Hưng Yên', 'Thủ kho', 'TA6', '4A', ''], 'Closed', 'Urgent'),
  row(['Miền Nam', 'HCM', 'HR', 'HR-TA', 'HO-HCM', 'Chuyên viên', 'TA7', '5A', '2'], 'Urgent'),
  row(['Miền Nam', 'HCM', 'HR', 'HR-TA', 'HO-HCM', 'Chuyên viên', '', '5B', '1'], ''),
];
const list = parseFfmTable(sheet);

describe('sheet FFM_2027', () => {
  it('đọc theo tên cột: Unit là khối, thêm Location và Dept, bỏ qua cột Thuyên chuyển', () => {
    expect(list[0]).toMatchObject({ region: 'Miền Bắc', location: 'Hưng Yên', dept: 'Ambient FMCG', sub_dept: 'FMCG-Ops', site: 'FMCG Hưng Yên', position: 'Thủ kho', pic: 'TA6', rank: '4A', ap: 0, line: 0 });
    expect(list[0].weeks['1']).toEqual({ request: 5, actual_begin: 3, actual_end: 4, ffm_ap: 1, ffm_rq: 0.8, gap: 1, attrition: 1, status: 'Closed', needs: 6, ob: 2, incoming: 7, gap_needs: 4, remark: 'ghi chú' });
    expect(list[0].weeks['2'].status).toBe('Urgent');
  });

  it('dòng trùng vị trí được đánh số', () => {
    expect(list.map((p) => p.line)).toEqual([0, 0, 1]);
  });

  it('phòng ban ở HO-HCM gom vào Head Office', () => {
    expect(list.map(summaryDept)).toEqual(['Ambient FMCG', 'Head Office', 'Head Office']);
  });
});

describe('ô lọc FFM', () => {
  it('lọc Status theo tuần đang xem, kể cả ô trống', () => {
    expect(filterPositions(list, { status: ['Urgent'] }, '1')).toEqual([list[1]]);
    expect(filterPositions(list, { status: ['Urgent'] }, '2')).toEqual([list[0]]);
    expect(filterPositions(list, { status: [FFM_BLANK] }, '1')).toEqual([list[2]]);
  });

  it('kết hợp nhiều ô; lựa chọn chỉ còn giá trị có dòng', () => {
    expect(filterPositions(list, { site: ['HO-HCM'], rank: ['5B'] })).toEqual([list[2]]);
    expect(filterOptions(list, { site: ['HO-HCM'] }, 'pic')).toEqual(['TA7', FFM_BLANK]);
    expect(filterPositions(list, { site: ['HO-HCM', 'FMCG Hưng Yên'] })).toEqual(list);
    expect(filterPositions(list, { site: [] })).toEqual(list);
    expect(filterOptions(list, { site: ['HO-HCM'] }, 'site')).toEqual(['FMCG Hưng Yên', 'HO-HCM']);
  });
});

describe('defaultWeekOfYear', () => {
  it('năm chưa tới: tuần đầu; năm nay: tuần hiện tại; năm đã qua: tuần cuối', () => {
    expect(defaultWeekOfYear(list, 2027, new Date(2026, 11, 28))).toBe('1');
    expect(defaultWeekOfYear(list, 2027, new Date(2027, 0, 2))).toBe('1'); // còn thuộc tuần 53 của 2026
    expect(defaultWeekOfYear(list, 2027, new Date(2027, 0, 12))).toBe('2');
    expect(defaultWeekOfYear(list, 2026, new Date(2027, 0, 12))).toBe('2');
  });
});
