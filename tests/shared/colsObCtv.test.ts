import { describe, expect, it } from 'vitest';
import { groupByFamily, hoFamily, positionEnTitle, emptyHoInput, type HoRow } from '../../shared/hiringOperation.ts';
import { splitBank, CNB_FULL_HEADERS, toCnbFullRow } from '../../shared/cnbTemplate.ts';
import { cardStatus, roundCol } from '../../shared/pipelineRules.ts';
import { cycleOf } from '../../shared/cnbRules.ts';
import { FREELANCER_DEFAULT_CONFIG, buildFreelancerPeriod, type FreelancerSource } from '../../shared/bonus/freelancer.ts';

const row = (id: number, position: string, site: string, dept = 'Ambient Retail'): HoRow => ({ ...emptyHoInput(), id, active: true, position, site, dept });

describe('Hiring Operation: nhóm tổng quát', () => {
  it.each([
    ['Nhân viên Kho Pick/Pack', 'staff'], ['Nhân viên Kho Fix', 'staff'], ['Công nhân Kho', 'staff'], ['Nhân viên Vận hành Kho', 'staff'],
    ['Nhân viên lái xe nâng Reachtruck', 'forklift'], ['Nhân viên Lái xe', 'driver'], ['Nhân viên Kiểm soát Dữ liệu Kho vận', 'data'],
    ['Nhân viên Điều phối Kho vận', 'coordination'], ['SHE', 'safety'], ['Trưởng kho', 'warehouse_mgmt'], ['Thủ Kho', 'warehouse_mgmt'],
    ['Phó Trưởng BP Kiểm Soát Số Liệu Kho Vận', 'data'], ['Chuyên viên Kế toán', 'dept:Finance'], ['Giám Sát Phân tích Hiệu suất Kho vận', 'dept:Finance'],
  ])('%s → %s', (p, id) => expect(hoFamily({ position: p, dept: 'Finance' }).id).toBe(id));

  it('nhóm → vị trí → site, không mất dòng', () => {
    const g = groupByFamily([row(1, 'Nhân viên Kho Pick/Pack', 'A'), row(2, 'Nhân viên Kho Fix', 'A'), row(3, 'Nhân viên Kho Fix', 'B'), row(4, 'Trưởng kho', 'A')]);
    expect(g.map((x) => [x.id, x.total, x.sites, x.positions.length])).toEqual([['staff', 3, 2, 2], ['warehouse_mgmt', 1, 1, 1]]);
  });
  it('tên tiếng Anh: không có trong danh mục thì để trống', () => expect(positionEnTitle('Vị trí không có')).toBe(''));
});

describe('Ngân hàng từ hồ sơ nhân sự', () => {
  it.each([
    ['Vietcombank - CN Tân Bình', 'Vietcombank', 'CN Tân Bình'], ['VCB-Bank', 'VCB-Bank', ''], ['Techcombank chi nhánh Hà Nội', 'Techcombank', 'chi nhánh Hà Nội'],
    ['MB Bank, Hưng Yên', 'MB Bank', 'Hưng Yên'], ['ACB', 'ACB', ''], ['', '', ''],
  ])('%s', (v, bank, branch) => expect(splitBank(v)).toEqual({ bank, branch }));
  it('vào đúng cột template 98 cột', () => {
    const out = toCnbFullRow({ hr: { bank_name: 'VCB - CN Q1', bank_account: '0123' } }, 1);
    expect(['Ngân hàng', 'Chi nhánh', 'Số tài khoản NH'].map((h) => out[CNB_FULL_HEADERS.indexOf(h as never)])).toEqual(['VCB', 'CN Q1', '0123']);
  });
});

describe('Status ứng viên theo sơ đồ 28/12', () => {
  const P = { r1_status: 'Passed' };
  const PP = { ...P, r2_status: 'Passed' };
  it.each([
    [{}, 'Lead', 'Chưa xử lý', false],
    [{ r1_status: 'Failed' }, 'R1', 'Fail', true],
    [{ r1_status: 'Pending' }, 'R1', 'Pending', false],
    [{ r1_status: 'KIV' }, 'R1', 'Pending', false],
    [P, 'R1', 'Chưa lên lịch', false],
    [{ ...P, r2_date: '2026-12-30' }, 'R2', 'Đã lên lịch', false],
    [{ ...P, r2_status: 'Pending' }, 'R2', 'Đã lên lịch', false],
    [{ ...P, r2_status: 'Failed' }, 'R2', 'Fail', true],
    [{ ...P, r2_status: 'Noshow' }, 'R2', 'No-show', true],
    [{ ...P, r2_status: 'Canceled' }, 'R2', 'Cancel', true],
    [PP, 'OB', 'Đang offer', false],
    [{ ...PP, offer_status: 'Đã accept', ob_status: 'Pending' }, 'OB', 'Đang offer', false],
    [{ ...PP, offer_status: 'Chờ phản hồi', ob_status: 'Pending', ob_date: '2027-01-02' }, 'OB', 'Đang offer', false],
    [{ ...PP, offer_status: 'Đã accept', ob_status: 'Pending', ob_date: '2027-01-02' }, 'OB', 'Đang chờ NV', false],
    [{ ...PP, ob_status: 'Accepted', ob_date: '2027-01-02' }, 'OB', 'Đang chờ NV', false],
    [{ ...PP, ob_status: 'Joined', emp_status: 'Active' }, 'OB', 'Join', false],
    [{ ...PP, ob_status: 'Joined', emp_status: 'Resigned' }, 'NV', 'Resigned', true],
    [{ ...PP, ob_status: 'Canceled' }, 'OB', 'Cancel', true],
    [{ ...PP, ob_status: 'Noshow' }, 'OB', 'No-show', true],
  ])('%j → %s %s', (c, round, value, dropped) => expect(cardStatus(c)).toMatchObject({ round, value, dropped }));
  it.each([
    [{}, 'lead'], [{ r1_status: 'KIV' }, 'r1'], [P, 'r1'], [{ ...P, r2_date: '2026-12-30' }, 'r2'], [{ ...P, r2_status: 'Noshow' }, 'r2'],
    [PP, 'ob'], [{ ...PP, ob_status: 'Joined', emp_status: 'Resigned' }, 'ob'], [{ r1_status: 'Failed', ob_status: 'Pending' }, 'r1'],
  ])('cột Kanban %j → %s', (c, col) => expect(roundCol(c)).toBe(col));
});

it('CTV theo chu kỳ lương 25 → 24: đủ 30 ngày vào 24/12 thuộc kỳ 12, 25/12 sang kỳ 01', () => {
  const src = (record_id: number, ob_date: string) => ({ record_id, ob_date, candidate_code: '', full_name: '', ob_status: 'Joined', emp_status: 'Working', attrition_date: null, sub_source: 'Freelancer', freelancer_id: 1, flag: '', note: '' }) as unknown as FreelancerSource;
  const due = (k: string, paid = new Map()) => buildFreelancerPeriod([src(1, '2026-11-24'), src(2, '2026-11-25')], [{ id: 1, name: 'A', phone: '', region: '', note: '', active: true }], paid, k, cycleOf(k).to, FREELANCER_DEFAULT_CONFIG)
    .rows.filter((r) => r.state === 'due').map((r) => r.record_id);
  expect(due('2026-12')).toEqual([1]);
  expect(due('2027-01', new Map([[1, { period: '2026-12', amount: 700000 }]]))).toEqual([2]);
});
