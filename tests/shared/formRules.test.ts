import { describe, expect, it } from 'vitest';
import { FIELD_CATALOG, byFormOrder, PART_TITLES, SECTIONS, sectionOfPart } from '../../shared/fieldCatalog.ts';
import { obStatusForOffer, openedByR2Pass, valueLabel, wdVisible } from '../../shared/formRules.ts';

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
