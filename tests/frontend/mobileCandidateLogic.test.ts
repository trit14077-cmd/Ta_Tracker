// Task 37 (phần 2): Tìm / Hồ sơ / Cập nhật kết quả vòng trên điện thoại (frontend/src/mobile/candidateLogic.ts).
import { describe, expect, it } from 'vitest';
import {
  changeStatus, currentRound, draftChanges, draftError, draftFrom, quickFilterParams, roundStatuses, roundSteps, stageChip,
  telNumber, zaloLink,
} from '../../frontend/src/mobile/candidateLogic.ts';

describe('lọc nhanh', () => {
  it('ra đúng tham số list_candidates', () => {
    expect(quickFilterParams('all')).toEqual({});
    expect(quickFilterParams('stuck')).toEqual({ stuck: 'stuck' });
    expect(quickFilterParams('r1_pending')).toEqual({ r1_status: 'Pending' });
    expect(quickFilterParams('r1_passed')).toEqual({ box: 'lusu' });
    expect(quickFilterParams('r2')).toEqual({ box: 'r2' });
    expect(quickFilterParams('ob')).toEqual({ box: 'ob' });
  });
});

describe('nhãn trạng thái', () => {
  it('theo bước xa nhất', () => {
    expect(stageChip({})).toEqual({ label: 'Lead', detail: '', tone: 'gray' });
    expect(stageChip({ r1_status: 'Pending' })).toMatchObject({ label: 'R1', detail: 'Pending', tone: 'blue' });
    expect(stageChip({ r1_status: 'Passed', r2_date: '2026-12-05' })).toMatchObject({ label: 'Đạt R1 chờ R2', detail: '05/12' });
    expect(stageChip({ r1_status: 'Passed', r2_status: 'Pending' })).toMatchObject({ label: 'R2', detail: 'Pending' });
    expect(stageChip({ r1_status: 'Passed', r2_status: 'Passed' })).toMatchObject({ label: 'Đạt R2 chờ OB', tone: 'green' });
    expect(stageChip({ r2_status: 'Passed', ob_date: '2026-12-08' })).toMatchObject({ label: 'OB', detail: '08/12', tone: 'blue' });
    expect(stageChip({ r2_status: 'Passed', ob_status: 'Joined' })).toMatchObject({ label: 'OB', detail: 'Joined', tone: 'green' });
  });
  it('rớt: vòng rớt + lý do', () => {
    expect(stageChip({ r1_status: 'Passed', r2_status: 'Canceled', r2_sub_status: 'Lương' })).toEqual({ label: 'Rớt R2', detail: 'Lương', tone: 'red' });
    expect(stageChip({ r1_status: 'Failed' })).toEqual({ label: 'Rớt R1', detail: 'Failed', tone: 'red' });
  });
});

describe('vòng hiện tại và 3 bước', () => {
  it('vòng cần cập nhật', () => {
    expect(currentRound({})).toBe('r1');
    expect(currentRound({ r1_status: 'Pending' })).toBe('r1');
    expect(currentRound({ r1_status: 'Passed' })).toBe('r2');
    expect(currentRound({ r1_status: 'Passed', r2_status: 'Pending' })).toBe('r2');
    expect(currentRound({ r2_status: 'Passed' })).toBe('ob');
    expect(currentRound({ r1_status: 'Failed', r2_status: 'Pending' })).toBe('r1');
    expect(currentRound({ r2_status: 'Passed', ob_status: 'Noshow' })).toBe('ob');
  });
  it('trạng thái từng bước', () => {
    const steps = roundSteps({ r1_status: 'Passed', r1_date: '2026-11-28', r2_status: 'Pending', r2_date: '2026-12-04' });
    expect(steps.map((s) => s.state)).toEqual(['done', 'current', 'todo']);
    expect(steps.map((s) => s.detail)).toEqual(['28/11', '04/12', '']);
    expect(roundSteps({ r1_status: 'Passed', r2_status: 'Failed' }).map((s) => s.state)).toEqual(['done', 'failed', 'todo']);
    expect(roundSteps({ r2_status: 'Passed', ob_status: 'Joined' }).map((s) => s.state)).toEqual(['done', 'done', 'done']);
    expect(roundSteps({}).map((s) => s.state)).toEqual(['current', 'todo', 'todo']);
  });
});

describe('cập nhật kết quả vòng', () => {
  it('danh sách kết quả theo vòng', () => {
    expect(roundStatuses('r1')).not.toContain('Canceled');
    expect(roundStatuses('r2')).toContain('Canceled');
    expect(roundStatuses('ob')).toContain('Noshow');
  });
  it('đổi kết quả: bỏ lý do không hợp lệ, tự điền khi chỉ có 1', () => {
    const d = { status: 'Failed', reason: 'Thiếu kỹ năng / Công cụ bắt buộc', note: '' };
    expect(changeStatus('r2', d, 'Canceled').reason).toBe('');
    expect(changeStatus('r2', d, 'Failed').reason).toBe('Thiếu kỹ năng / Công cụ bắt buộc');
    expect(changeStatus('r2', d, 'Không liên lạc được').reason).toBe('Không liên lạc được');
    expect(changeStatus('ob', d, 'Noshow').reason).toBe('');
    expect(changeStatus('r2', d, 'Passed').reason).toBe('');
  });
  it('kiểm tra trước khi lưu', () => {
    expect(draftError('r2', { status: '', reason: '', note: '' })).toBe('Chọn kết quả.');
    expect(draftError('r2', { status: 'Canceled', reason: '', note: '' })).toBe('Chọn lý do.');
    expect(draftError('r2', { status: 'Canceled', reason: 'Lý do cá nhân khác', note: ' ' })).toBe('Lý do này cần ghi chú.');
    expect(draftError('r2', { status: 'Canceled', reason: 'Lý do cá nhân khác', note: 'Chuyển nhà' })).toBe('');
    expect(draftError('r2', { status: 'Passed', reason: '', note: '' })).toBe('');
  });
  it('chỉ gửi trường đổi', () => {
    const c = { r2_status: 'Pending', r2_sub_status: '', r2_note: 'cũ' };
    expect(draftFrom('r2', c)).toEqual({ status: 'Pending', reason: '', note: 'cũ' });
    expect(draftChanges('r2', c, { status: 'Failed', reason: 'Thái độ', note: 'cũ' })).toEqual({ r2_status: 'Failed', r2_sub_status: 'Thái độ' });
    expect(draftChanges('r2', c, { status: 'Pending', reason: '', note: ' mới ' })).toEqual({ r2_note: 'mới' });
    expect(draftChanges('r2', c, draftFrom('r2', c))).toEqual({});
  });
});

describe('gọi / Zalo', () => {
  it('chuẩn hóa số', () => {
    expect(telNumber('0912 345 678')).toBe('0912345678');
    expect(telNumber('+84 912.345.678')).toBe('+84912345678');
    expect(telNumber('chưa có')).toBe('');
    expect(telNumber('')).toBe('');
  });
  it('link Zalo dùng số 0', () => {
    expect(zaloLink('+84912345678')).toBe('https://zalo.me/0912345678');
    expect(zaloLink('0912-345-678')).toBe('https://zalo.me/0912345678');
    expect(zaloLink('abc')).toBe('');
  });
});
