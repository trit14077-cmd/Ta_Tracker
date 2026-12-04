// Task 38 (0069): yêu cầu tuyển dụng – dán từ file BO_recruitment, trạng thái suy ra, On time / Time to fill / Accept offer.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildViews,
  filterViews,
  parseHrPaste,
  parseSheetDate,
  pct,
  summarize,
  summarizeByDept,
  type HrRow,
  type HrStats,
} from '../../shared/hiringRequests.ts';

const SQL = readFileSync(new URL('../../supabase/migrations/0069_hiring_requests.sql', import.meta.url), 'utf8');
const t = (...c: string[]) => c.join('\t');

describe('parseSheetDate', () => {
  it('đọc tháng/ngày/năm như file mẫu, ISO, và ngày/tháng khi phần đầu > 12', () => {
    expect(parseSheetDate('10/5/2026')).toBe('2026-10-05');
    expect(parseSheetDate('9/29/2026')).toBe('2026-09-29');
    expect(parseSheetDate('29/9/2026')).toBe('2026-09-29');
    expect(parseSheetDate('2026-07-01')).toBe('2026-07-01');
  });
  it('trả "" khi sai', () => {
    expect(parseSheetDate('')).toBe('');
    expect(parseSheetDate('2/30/2026')).toBe('');
    expect(parseSheetDate('abc')).toBe('');
  });
});

describe('parseHrPaste', () => {
  const header = t('', 'No', 'Function', 'Region', 'Unit', 'Position', 'Rank', 'Status', 'Hiring request', 'Request Time',
    'Requested Filled Time', 'CVs', 'Shortlisted', 'R1', 'R2', 'R3', 'Offer', 'OB', 'Waiting OB', 'GAP', 'Remarks');

  it('dùng dòng tiêu đề, bỏ dòng nhóm / dòng tổng, map cột', () => {
    const text = [
      t('', '', '', '', '', '', '', '', '', '', '', 'TA', 'TA', 'Interviewing', '', '', 'FINAL'),
      header,
      t('', '', '', '', '', '', '', '', '15', '', '', '254', '49', '37', '7', '-', '6', '4', '1', '11', ''),
      t('', '1', 'Transformation', 'South', 'Head Office', 'HSE Manager', '3C/3B', 'Sourcing', '1', '10/5/2026', '11/5/2026',
        '12', '3', '3', '-', '-', '-', '-', '-', '1', 'Pham Van Van 12.10 interview'),
      t('', '7', 'HR', 'South', 'Head Office', 'HRBP', '4C/4B', 'Hold', '1', '8/1/2026', '9/1/2026', '37', '2', '2'),
      t('', '9', 'Opex', 'South', 'Head Office', 'Opex Analyst', '4C', 'Sourcing', '5', '5/3/2026', '6/3/2026'),
    ].join('\n');
    const { rows, skipped } = parseHrPaste(text);
    expect(skipped).toEqual([]);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({
      dept: 'Transformation', region: 'South', site: 'Head Office', position: 'HSE Manager', rank: '3C/3B', hc: 1,
      request_date: '2026-10-05', need_by: '2026-11-05', state: 'open', remarks: 'Pham Van Van 12.10 interview',
    });
    expect(rows[1].state).toBe('hold');
    expect(rows[2]).toMatchObject({ hc: 5, request_date: '2026-05-03', need_by: '2026-06-03', remarks: '' });
  });

  it('không có tiêu đề: theo thứ tự cột file mẫu, ghi chú là cột cuối', () => {
    const line = t('1', 'IT', 'South', 'Head Office', 'DBA', '4C', 'Interviewing', '1', '6/12/2026', '7/12/2026',
      '82', '8', '5', '-', '-', '2', '', '-', '1', 'Nguyễn Hữu Tính (deal offer)');
    const { rows } = parseHrPaste(line);
    expect(rows[0]).toMatchObject({ dept: 'IT', position: 'DBA', request_date: '2026-06-12', remarks: 'Nguyễn Hữu Tính (deal offer)' });
  });

  it('báo dòng thiếu ngày yêu cầu, bỏ hạn trước ngày yêu cầu', () => {
    const text = [header,
      t('', '1', 'IT', 'South', 'HO', 'A', '4C', 'Sourcing', '1', '', ''),
      t('', '2', 'IT', 'South', 'HO', 'B', '4C', 'Sourcing', '2', '7/1/2026', '6/1/2026'),
    ].join('\n');
    const { rows, skipped } = parseHrPaste(text);
    expect(skipped).toEqual([{ line: 2, reason: 'A: thiếu hoặc sai ngày yêu cầu' }]);
    expect(rows).toHaveLength(1);
    expect(rows[0].need_by).toBe('');
  });
});

const req = (id: number, over: Partial<HrRow> = {}): HrRow => ({
  id, dept: 'Legal', region: 'South', site: 'Head Office', position: `P${id}`, rank: '3C', hc: 1,
  request_date: '2026-07-01', need_by: '2026-07-31', state: 'open', remarks: '', ...over,
});
const st = (id: number, over: Partial<HrStats> = {}): HrStats => ({
  request_id: id, cvs: 0, r1: 0, r2: 0, offer: 0, joined: 0, waiting_ob: 0, offer_rejected: 0, joined_dates: [], ...over,
});
const TODAY = '2026-08-15';

describe('buildViews', () => {
  it('trạng thái suy ra từ phễu', () => {
    const v = buildViews(
      [req(1), req(2), req(3), req(4, { hc: 2 }), req(5, { state: 'hold' }), req(6, { state: 'canceled' })],
      [
        st(2, { cvs: 3, r1: 2 }),
        st(3, { cvs: 3, r1: 2, offer: 1, waiting_ob: 1 }),
        st(4, { cvs: 5, r1: 4, offer: 2, joined: 2, joined_dates: ['2026-07-25', '2026-07-10'] }),
        st(5, { cvs: 1, r1: 1 }),
      ],
      TODAY,
    );
    expect(v.map((x) => x.status)).toEqual(['sourcing', 'interviewing', 'waiting_ob', 'filled', 'hold', 'canceled']);
    expect(v[3]).toMatchObject({ filled_on: '2026-07-25', gap: 0, on_time: true, ttf: 24 });
    expect(v[0]).toMatchObject({ gap: 1, on_time: false, ttf: null }); // quá hạn chưa đủ người
    expect(v[4].on_time).toBeNull(); // tạm dừng: không tính
    expect(v[5].gap).toBe(0);
  });

  it('chưa tới hạn, chưa đủ người: chưa tính đúng hạn; đủ người sau hạn: trễ', () => {
    const v = buildViews(
      [req(1, { need_by: '2026-09-30' }), req(2), req(3, { need_by: null })],
      [st(2, { joined: 1, joined_dates: ['2026-08-05'] }), st(3, { joined: 1, joined_dates: ['2026-07-11'] })],
      TODAY,
    );
    expect(v[0].on_time).toBeNull();
    expect(v[1]).toMatchObject({ status: 'filled', on_time: false, ttf: 35 });
    expect(v[2]).toMatchObject({ on_time: null, ttf: 10 });
  });
});

describe('summarize / summarizeByDept', () => {
  const views = buildViews(
    [
      req(1, { dept: 'Legal' }),
      req(2, { dept: 'Legal', hc: 2 }),
      req(3, { dept: 'IT' }),
      req(4, { dept: 'IT', state: 'canceled' }),
      req(5, { dept: '' , need_by: '2026-12-31' }),
    ],
    [
      st(1, { cvs: 10, offer: 2, joined: 1, offer_rejected: 1, joined_dates: ['2026-07-21'] }),
      st(2, { cvs: 6, offer: 1, joined: 1, joined_dates: ['2026-07-15'] }),
      st(3, { cvs: 4, offer: 1, joined: 1, joined_dates: ['2026-08-10'] }),
      st(4, { cvs: 9, offer: 3, joined: 0, offer_rejected: 3 }),
    ],
    TODAY,
  );

  it('tổng: bỏ yêu cầu đã hủy, tính 3 chỉ số', () => {
    const s = summarize(views);
    expect(s).toMatchObject({ requests: 4, open: 2, hc: 5, joined: 3, gap: 2, cvs: 20, offer: 4 });
    // tới hạn: 1 (đúng hạn), 2 (quá hạn chưa đủ), 3 (đủ sau hạn) → 1/3
    expect(s.on_time_base).toBe(3);
    expect(pct(s.on_time_rate)).toBe('33%');
    // đủ người: 1 (20 ngày), 3 (40 ngày) → 30
    expect(s.ttf_avg).toBe(30);
    // nhận 3, từ chối 1 (yêu cầu đã hủy không tính)
    expect(s.accept_base).toBe(4);
    expect(pct(s.accept_rate)).toBe('75%');
  });

  it('theo phòng ban, xếp theo số yêu cầu', () => {
    const rows = summarizeByDept(views);
    expect(rows.map((r) => [r.key, r.requests])).toEqual([['Legal', 2], ['(Chưa ghi phòng ban)', 1], ['IT', 1]]);
    expect(rows.find((r) => r.key === '(Chưa ghi phòng ban)')).toMatchObject({ on_time_rate: null, ttf_avg: null, accept_rate: null });
  });

  it('lọc', () => {
    expect(filterViews(views, { q: '', dept: 'IT', region: '', status: '', year: '' })).toHaveLength(2);
    expect(filterViews(views, { q: 'p3', dept: '', region: '', status: '', year: '2026' }).map((v) => v.id)).toEqual([3]);
    expect(filterViews(views, { q: '', dept: '', region: '', status: 'canceled', year: '' }).map((v) => v.id)).toEqual([4]);
  });
});

describe('migration 0069', () => {
  it('chỉ admin sửa yêu cầu, gắn hồ sơ kiểm can_see_record, số đếm không lộ tên', () => {
    expect(SQL).toContain('create policy hreq_admin on public.hiring_requests for all to authenticated');
    expect(SQL).toMatch(/app\.can_see_record\(r\.pic\)/);
    expect(SQL).not.toMatch(/full_name|candidate_code/);
    expect(SQL).toMatch(/revoke all on function public\.hiring_request_stats\(\) from public, anon/);
  });
});
