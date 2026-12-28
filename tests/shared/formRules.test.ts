import { describe, expect, it } from 'vitest';
import { FIELD_CATALOG, byFormOrder, PART_TITLES, SECTIONS, sectionOfPart } from '../../shared/fieldCatalog.ts';
import { autoContractDate, contractDateOnOpen, autoProbationPeriod, defaultProbationDays, missingEmpId, obStatusForOffer, openedByR2Pass, valueLabel, wdVisible } from '../../shared/formRules.ts';

describe('openedByR2Pass', () => {
  it('R2 Passed mở phần 6, 7, 8, 9, 11', () => {
    for (const id of [6, 7, 8, 9, 11]) expect(openedByR2Pass(id, 'Passed')).toBe(true);
  });
  it('không mở phần 10', () => {
    expect(openedByR2Pass(10, 'Passed')).toBe(false);
  });
  it('R2 chưa đạt thì không mở', () => {
    for (const st of ['', 'Pending', 'Failed', 'Canceled', 'Noshow', undefined]) expect(openedByR2Pass(7, st)).toBe(false);
  });
});

describe('thử việc và mã nhân viên', () => {
  it('số ngày theo Rank', () => {
    expect(['3B', '4C', '5C', '6A', '6B', '6C', ''].map(defaultProbationDays)).toEqual(['60', '60', '60', '30', '30', '', '']);
  });
  it('tự điền khi có OBD, đổi theo Rank, giữ số TA tự sửa', () => {
    const base = { ob_date: '', ob_status: '', rank: '6A', probation_period: '' };
    const ob = { ...base, ob_date: '29/12/2026' };
    expect(autoProbationPeriod(base, base)).toBe('');
    expect(autoProbationPeriod(base, ob)).toBe('30');
    expect(autoProbationPeriod({ ...ob, probation_period: '30' }, { ...ob, rank: '5C', probation_period: '30' })).toBe('60');
    expect(autoProbationPeriod({ ...ob, probation_period: '45' }, { ...ob, rank: '5C', probation_period: '45' })).toBe('45');
    expect(autoProbationPeriod(base, { ...ob, ob_status: 'Canceled' })).toBe('');
  });
  it('ngày hết thử việc vào Employment Contract Signed Date, giữ ngày TA tự sửa', () => {
    expect(autoContractDate('', '', '27/01/2027')).toBe('27/01/2027');
    expect(autoContractDate('27/01/2027', '27/01/2027', '26/02/2027')).toBe('26/02/2027');
    expect(autoContractDate('01/02/2027', '27/01/2027', '26/02/2027')).toBe('01/02/2027');
    expect(autoContractDate('27/01/2027', '27/01/2027', '')).toBe('');
  });
  it('mở hồ sơ trống #41 thì điền sẵn; ngày đã có hoặc Canceled/Noshow thì giữ', () => {
    const end = '27/01/2027';
    expect(contractDateOnOpen({ ob_status: 'Joined', contract_signed_date: '' }, end)).toBe(end);
    expect(contractDateOnOpen({ ob_status: 'Joined', contract_signed_date: '01/02/2027' }, end)).toBe('01/02/2027');
    expect(contractDateOnOpen({ ob_status: 'Noshow', contract_signed_date: '' }, end)).toBe('');
    expect(contractDateOnOpen({ ob_status: 'Joined', contract_signed_date: '' }, '')).toBe('');
  });
  it('Joined mà thiếu Emp_ID', () => {
    expect(missingEmpId({ ob_status: 'Joined', emp_id: ' ' })).toBe(true);
    expect(missingEmpId({ ob_status: 'Joined', emp_id: '123' })).toBe(false);
    expect(missingEmpId({ ob_status: 'Accepted', emp_id: '' })).toBe(false);
  });
});

describe('mục đã gộp', () => {
  it('phần Onboard: Phản hồi thư mời đứng ngay trước OB Status', () => {
    expect(FIELD_CATALOG.filter((f) => f.sectionId === 6).sort(byFormOrder).map((f) => f.key)).toEqual([
      'ob_date', 'offer_status', 'ob_status', 'ob_sub_status', 'hire_type', 'ob_note', 'ob_month',
    ]);
  });
  it('8 mục, mỗi phần có trường nằm đúng một mục', () => {
    expect(SECTIONS.map((s) => s.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const part of new Set(FIELD_CATALOG.map((f) => f.sectionId))) expect(SECTIONS.filter((s) => s.parts.includes(part))).toHaveLength(1);
    expect([6, 7, 8, 9, 10, 11].map((p) => sectionOfPart(p).id)).toEqual([6, 6, 6, 7, 7, 8]);
    for (const s of SECTIONS) if (s.parts.length > 1) for (const p of s.parts) expect(PART_TITLES[p]).toBeTruthy();
  });
});

describe('wdVisible', () => {
  it('hiện từ lúc R2 Passed, ẩn khi không nhận việc', () => {
    expect(wdVisible({ r2_status: 'Passed' })).toBe(true);
    expect(wdVisible({ r2_status: 'Passed', ob_status: 'Pending' })).toBe(true);
    expect(wdVisible({ r2_status: '', ob_status: 'Joined' })).toBe(true);
    expect(wdVisible({ r2_status: 'Pending' })).toBe(false);
    for (const ob_status of ['Canceled', 'Noshow']) expect(wdVisible({ r2_status: 'Passed', ob_status })).toBe(false);
  });
});

describe('obStatusForOffer', () => {
  it('từ chối offer -> Canceled', () => {
    expect(obStatusForOffer('Từ chối', '')).toBe('Canceled');
    expect(obStatusForOffer('Từ chối', 'Pending')).toBe('Canceled');
  });
  it('chờ phản hồi -> Pending', () => {
    expect(obStatusForOffer('Chờ phản hồi', '')).toBe('Pending');
    expect(obStatusForOffer('Chờ phản hồi', 'Canceled')).toBe('Pending');
    expect(obStatusForOffer('Chờ phản hồi', 'Pending')).toBeNull();
  });
  it('đồng ý: gỡ Canceled, không đè Joined / Noshow', () => {
    expect(obStatusForOffer('Đã accept', 'Canceled')).toBe('Pending');
    expect(obStatusForOffer('Đã accept', '')).toBe('Pending');
    expect(obStatusForOffer('Đã accept', 'Joined')).toBeNull();
    expect(obStatusForOffer('Đã accept', 'Noshow')).toBeNull();
  });
  it('xóa lựa chọn thì giữ nguyên OB Status', () => {
    expect(obStatusForOffer('', 'Canceled')).toBeNull();
  });
});

describe('valueLabel', () => {
  it('chữ tiếng Việt cho ô offer_status, ô khác giữ nguyên', () => {
    expect(valueLabel('offer_status', 'Đã accept')).toBe('Đã đồng ý');
    expect(valueLabel('offer_status', 'Từ chối')).toBe('Đã từ chối');
    expect(valueLabel('offer_status', 'Chờ phản hồi')).toBe('Chờ phản hồi');
    expect(valueLabel('r1_note', 'Từ chối')).toBe('Từ chối');
  });
});
