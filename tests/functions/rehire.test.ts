// Task 21 (0064): danh sách không tuyển lại – phần thuần của Edge records-save / records-import.
import { describe, expect, it } from 'vitest';
import { parseRequest, rehireBlock, rehireKeys, type RehireMatch } from '../../supabase/functions/records-save/logic.ts';
import { rehireScanItems, rehireWarnings, type PreparedRow } from '../../supabase/functions/records-import/logic.ts';

const match: RehireMatch = { id: 7, full_name: 'Nguyễn A', reason_group: 'Bỏ việc không báo', note: 'Nghỉ ngang 10/2026', approved_at: '2026-11-01', expires_at: '2027-11-01', matched_by: ['phone'] };

describe('records-save: rehire_ack', () => {
  it('đọc rehire_ack ở create / patch (chỉ true mới tính)', () => {
    const c = parseRequest({ op: 'create', values: {}, rehire_ack: true });
    expect(c.ok && c.req.op === 'create' && c.req.rehire_ack).toBe(true);
    const p = parseRequest({ op: 'patch', id: 1, expected_version: 1, changes: {}, rehire_ack: 'yes' });
    expect(p.ok && p.req.op === 'patch' && p.req.rehire_ack).toBe(false);
  });
});

describe('rehireKeys', () => {
  it('tạo mới: kiểm cả SĐT và email; không có gì => null', () => {
    expect(rehireKeys('create', { phone: '854498989', email: 'a@b.vn' })).toEqual({ phone: '854498989', email: 'a@b.vn' });
    expect(rehireKeys('create', { phone: '', email: '' })).toBeNull();
  });
  it('sửa: chỉ trường thực sự đổi (sửa hồ sơ cũ không bắt tick lại)', () => {
    const existing = { phone: '854498989', email: 'A@b.vn' };
    expect(rehireKeys('patch', { full_name: 'X' }, existing)).toBeNull();
    expect(rehireKeys('patch', { phone: '854498989', email: 'a@b.vn' }, existing)).toBeNull();
    expect(rehireKeys('patch', { phone: '912345678' }, existing)).toEqual({ phone: '912345678', email: '' });
    expect(rehireKeys('patch', { email: 'new@b.vn' }, existing)).toEqual({ phone: '', email: 'new@b.vn' });
    expect(rehireKeys('patch', { phone: '' }, existing)).toBeNull();
  });
});

describe('rehireBlock', () => {
  it('khớp mà chưa tick => 409 REHIRE_WARNING kèm matches', () => {
    const e = rehireBlock([match], false);
    expect(e?.status).toBe(409);
    expect(e?.code).toBe('REHIRE_WARNING');
    expect((e?.details as { matches: RehireMatch[] }).matches).toEqual([match]);
  });
  it('đã tick hoặc không khớp => cho lưu', () => {
    expect(rehireBlock([match], true)).toBeNull();
    expect(rehireBlock([], false)).toBeNull();
  });
});

describe('records-import: cảnh báo theo dòng', () => {
  const rows: PreparedRow[] = [
    { index: 0, values: { candidate_code: 'TA10001', phone: '854498989', email: '' }, created_at: null, sheet: 'S1', row_number: 2 },
    { index: 1, values: { candidate_code: 'TA10002', phone: '', email: '' }, created_at: null, sheet: 'S1', row_number: 3 },
    { index: 2, values: { candidate_code: 'TA10003', phone: '', email: 'x@y.vn' }, created_at: null, sheet: 'S1', row_number: 4 },
  ];
  it('chỉ gửi dòng đã nhập (bỏ dòng RPC từ chối) và có SĐT / email', () => {
    expect(rehireScanItems(rows, new Set([2]))).toEqual([{ key: 0, phone: '854498989', email: '' }]);
  });
  it('ghép kết quả rehire_scan về sheet / dòng / mã UV', () => {
    expect(rehireWarnings(rows, [{ key: 2, reason_group: 'Khác' }, { key: 9, reason_group: 'Khác' }])).toEqual([
      { index: 2, sheet: 'S1', row_number: 4, candidate_code: 'TA10003', reason_group: 'Khác' },
    ]);
  });
});
