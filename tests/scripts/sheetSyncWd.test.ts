import { describe, expect, it } from 'vitest';
import { parseWd } from '../../scripts/sheet-sync/wd.ts';

const head = ['Emp ID', 'Name', 'Position', 'Site', 'OBD', 'Emp_STT', 'Attrition_Date', 'TA', 'Tình trạng ký HĐTV',
  'Tình trạng chi lương', 'Quy trình', 'Bước', 'WD Status', 'Pending Ai?', 'Deadline', 'Note'];
const row = (emp: number, m: { contract?: string; pay?: string; process?: string; step?: string; status?: string; pending?: string; deadline?: number; note?: string }) =>
  [emp, 'Nguyen Van A', '', '', '', '', '', '', m.contract ?? '', m.pay ?? '', m.process ?? '', m.step ?? '', m.status ?? '', m.pending ?? '', m.deadline ?? '', m.note ?? ''];
const one = (m: Parameters<typeof row>[1]) => parseWd([head, row(123, m)]).items[0];

describe('parseWd', () => {
  it('In-Progress có bước: tick đúng bước đó kèm người chờ', () => {
    const x = one({ status: 'In-Progress', process: 'Đề xuất lương thưởng cho quy trình tuyển dụng', step: 'Đánh giá lương thưởng cho quy trình tuyển dụng', pending: 'B' });
    expect(x.steps).toEqual([{ key: 'comp_review', status: 'In-Progress', pending: 'B', note: '' }]);
  });
  it('Done / Cut-off: tick 5 bước chính, thêm bước ghi trong Sheet', () => {
    expect(one({ status: 'Done' }).steps.map((s) => s.key)).toEqual(['hire', 'org_assignment', 'pay_group', 'contract', 'probation']);
    expect(one({ status: 'Done', step: 'Nhiệm vụ cần làm: Bộ phận Đào tạo: QA, SHE' }).steps.map((s) => s.key)).toContain('training_qa');
    expect(one({ status: 'Cut-off', pending: 'B' }).steps.every((s) => s.status === 'Cut-off' && s.pending === '')).toBe(true);
  });
  it('tên bước lệch chữ được map, bước lạ được báo', () => {
    expect(one({ status: 'In-Progress', step: 'Sửa dữ liệu bổ sung: Employee Contract Data' }).steps[0].key).toBe('contract');
    const r = parseWd([head, row(1, { status: 'In-Progress', step: 'Bước gì đó' })]);
    expect(r.unknownSteps).toEqual(['Bước gì đó']);
    expect(r.items[0].steps).toEqual([]);
    expect(r.items[0].fields).toEqual({ wd_status: 'In-Progress' });
  });
  it('các ô mục 11, giá trị ngoài dropdown bị bỏ', () => {
    expect(one({ contract: 'Chưa ký', pay: 'Chi lương', deadline: 46374, note: 'ghi chú' }).fields)
      .toEqual({ contract_sign_status: 'Chưa ký', salary_pay_status: 'Chi lương', wd_deadline: '2026-12-18', wd_note: 'ghi chú' });
    expect(one({ contract: 'xyz', pay: '?' }).fields).toEqual({});
  });
  it('MNV trùng hai dòng thì bỏ cả hai; số dòng tính theo Sheet', () => {
    const r = parseWd([head, row(1, {}), row(2, {}), row(1, {})]);
    expect(r.items.map((x) => [x.emp, x.row])).toEqual([['2', 3]]);
  });
  it('đổi tiêu đề cột thì dừng', () => {
    const bad = [...head]; bad[12] = 'Cột mới';
    expect(() => parseWd([bad])).toThrow(/đổi cột/);
  });
});
