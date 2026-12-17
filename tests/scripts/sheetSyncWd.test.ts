import { describe, expect, it } from 'vitest';
import { parseWd } from '../../scripts/sheet-sync/wd.ts';

const head = ['Emp ID', 'Name', 'Position', 'Site', 'OBD', 'Emp_STT', 'Attrition_Date', 'TA', 'Tình trạng ký HĐTV',
  'Tình trạng chi lương', 'Quy trình', 'Bước', 'WD Status', 'Pending Ai?', 'Deadline', 'Note'];
const row = (emp: number, m: { contract?: string; pay?: string; process?: string; step?: string; status?: string; pending?: string; deadline?: number; note?: string }) =>
  [emp, 'Nguyen Van A', '', '', '', '', '', '', m.contract ?? '', m.pay ?? '', m.process ?? '', m.step ?? '', m.status ?? '', m.pending ?? '', m.deadline ?? '', m.note ?? ''];
const one = (m: Parameters<typeof row>[1]) => parseWd([head, row(123, m)]).items[0];

describe('parseWd', () => {
  it('In-Progress có bước: bước đó kèm người chờ, mọi bước phía trên Done', () => {
    const x = one({ status: 'In-Progress', process: 'Đề xuất lương thưởng cho quy trình tuyển dụng', step: 'Đánh giá lương thưởng cho quy trình tuyển dụng', pending: 'B' });
    expect(x.steps.map((s) => s.key)).toEqual(['hire', 'wd_account', 'personal_info', 'personal_info_review', 'id_doc', 'id_doc_review', 'questionnaire', 'org_assignment', 'comp_propose', 'comp_review']);
    expect(x.steps.slice(0, -1).every((s) => s.status === 'Done' && s.pending === '')).toBe(true);
    expect(x.steps.at(-1)).toEqual({ key: 'comp_review', status: 'In-Progress', pending: 'B', note: '' });
  });
  it('hợp đồng, thử việc, nhóm lương chỉ Done khi đã qua duyệt đãi ngộ', () => {
    const keys = one({ status: 'In-Progress', step: 'Chỉ định lịch trình làm việc' }).steps.map((s) => s.key);
    expect(keys.slice(-5)).toEqual(['comp_hrd', 'contract', 'probation', 'pay_group', 'schedule']);
  });
  it('Done: mọi bước tới bước Done cuối; Cut-off: chỉ bước chính và bước ghi trong Sheet', () => {
    const done = one({ status: 'Done' }).steps;
    expect(done.map((s) => s.key)).toEqual(['hire', 'wd_account', 'personal_info', 'personal_info_review', 'id_doc', 'id_doc_review', 'questionnaire', 'org_assignment', 'comp_propose', 'comp_review', 'comp_head', 'comp_hrbp', 'comp_hrd', 'contract', 'probation', 'pay_group']);
    expect(done.every((s) => s.status === 'Done')).toBe(true);
    expect(one({ status: 'Done', step: 'Nhiệm vụ cần làm: Bộ phận Đào tạo: QA, SHE' }).steps.map((s) => s.key)).toContain('training_qa');
    expect(one({ status: 'Cut-off', step: 'Thay đổi chỉ định tổ chức' }).steps.filter((s) => s.status === 'Cut-off').map((s) => s.key)).toContain('org_assignment');
    expect(one({ status: 'Cut-off', pending: 'B' }).steps.every((s) => s.status === 'Cut-off' && s.pending === '')).toBe(true);
  });
  it('tên bước lệch chữ được map, bước lạ được báo', () => {
    expect(one({ status: 'In-Progress', step: 'Sửa dữ liệu bổ sung: Employee Contract Data' }).steps.at(-1)?.key).toBe('contract');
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
