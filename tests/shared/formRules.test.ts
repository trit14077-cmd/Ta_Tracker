import { describe, expect, it } from 'vitest';
import { obStatusForOffer, openedByR2Pass, valueLabel } from '../../shared/formRules.ts';

describe('openedByR2Pass', () => {
  it('R2 Passed mở mục 6, 7, 8, 9, 11', () => {
    for (const id of [6, 7, 8, 9, 11]) expect(openedByR2Pass(id, 'Passed')).toBe(true);
  });
  it('không mở mục 10', () => {
    expect(openedByR2Pass(10, 'Passed')).toBe(false);
  });
  it('R2 chưa đạt thì không mở', () => {
    for (const st of ['', 'Pending', 'Failed', 'Canceled', 'Noshow', undefined]) expect(openedByR2Pass(7, st)).toBe(false);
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
