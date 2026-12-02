import { describe, expect, it } from 'vitest';
import { ctvPerformance, emptyCtv, filterCtv, maskAccount, paymentTotals, performanceByCtv, validateCtv, type Ctv, type CtvRecord } from '../../shared/ctv.ts';

const rec = (o: Partial<CtvRecord>): CtvRecord => ({
  record_id: 1, freelancer_id: 1, candidate_code: 'A', full_name: 'x', position: 'p', ob_status: '', ob_date: null, attrition_date: null, flag: '', ...o,
});
const ctv = (o: Partial<Ctv>): Ctv => ({ ...emptyCtv(), id: 1, ...o }) as Ctv;

describe('ctvPerformance', () => {
  it('trống → 0', () => {
    expect(ctvPerformance([])).toEqual({ referred: 0, joined: 0, resigned: 0, passed: 0, failed: 0, hold: 0, joinRate: 0 });
  });
  it('đếm joined, đã nghỉ, cờ', () => {
    const p = ctvPerformance([
      rec({ ob_status: 'Joined', flag: 'Passed' }),
      rec({ ob_status: 'Joined', attrition_date: '2026-11-01', flag: 'Failed' }),
      rec({ ob_status: 'Pending', flag: 'Hold' }),
      rec({ ob_status: 'Not Joined' }),
    ]);
    expect(p).toMatchObject({ referred: 4, joined: 2, resigned: 1, passed: 1, failed: 1, hold: 1, joinRate: 0.5 });
  });
  it('chỉ tính nghỉ khi đã Joined', () => {
    expect(ctvPerformance([rec({ ob_status: 'Pending', attrition_date: '2026-11-01' })]).resigned).toBe(0);
  });
  it('gộp theo CTV', () => {
    const m = performanceByCtv([rec({ freelancer_id: 1, ob_status: 'Joined' }), rec({ freelancer_id: 2 }), rec({ freelancer_id: 1 })]);
    expect(m.get(1)?.referred).toBe(2);
    expect(m.get(2)?.joined).toBe(0);
  });
});

describe('filterCtv', () => {
  const rows = [ctv({ id: 1, name: 'Nguyễn Đức', phone: '0901', pic: 'TA1', region: 'North' }), ctv({ id: 2, name: 'Lê Hoa', pic: 'TA2', region: 'South', active: false })];
  const f = { text: '', pic: '', region: '' as const, activeOnly: false };
  it('tìm không dấu', () => expect(filterCtv(rows, { ...f, text: 'duc' }).map((r) => r.id)).toEqual([1]));
  it('lọc PIC, vùng, đang hoạt động', () => {
    expect(filterCtv(rows, { ...f, pic: 'TA2' }).map((r) => r.id)).toEqual([2]);
    expect(filterCtv(rows, { ...f, region: 'North' }).map((r) => r.id)).toEqual([1]);
    expect(filterCtv(rows, { ...f, activeOnly: true }).map((r) => r.id)).toEqual([1]);
  });
});

describe('validateCtv', () => {
  const ok = { name: 'A', phone: '', bank_name: '', bank_account: '', tax_code: '', note: '' };
  it('hợp lệ', () => expect(validateCtv(ok)).toBeNull());
  it('thiếu tên', () => expect(validateCtv({ ...ok, name: '  ' })).toMatch(/tên/i));
  it('SĐT sai', () => expect(validateCtv({ ...ok, phone: 'abc' })).toMatch(/điện thoại/));
  it('SĐT đúng', () => expect(validateCtv({ ...ok, phone: '0901 234 567' })).toBeNull());
});

describe('payments', () => {
  it('tổng đã trả / chưa trả', () => {
    expect(paymentTotals([{ amount: 700000, paid: true }, { amount: 800000, paid: false }, { amount: 100, paid: true }])).toEqual({ paid: 700100, unpaid: 800000 });
  });
  it('che số tài khoản', () => {
    expect(maskAccount('0123456789')).toBe('••••••6789');
    expect(maskAccount('123')).toBe('123');
  });
});
