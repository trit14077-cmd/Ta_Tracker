// Task "tự chọn chỉ số báo cáo" (0073): làm sạch và bật/tắt danh sách mục bị ẩn.
import { describe, expect, it } from 'vitest';
import {
  cleanReportPrefs,
  isShown,
  REPORT_CARDS,
  REPORT_SECTIONS,
  toggleReportItem,
} from '../../shared/reportPrefs.ts';

describe('cleanReportPrefs', () => {
  it('dữ liệu sai kiểu thì về mặc định (hiện tất cả)', () => {
    expect(cleanReportPrefs(null)).toEqual({ hidden: [] });
    expect(cleanReportPrefs('x')).toEqual({ hidden: [] });
    expect(cleanReportPrefs({ hidden: 'att' })).toEqual({ hidden: [] });
    expect(cleanReportPrefs({})).toEqual({ hidden: [] });
  });

  it('chỉ giữ id đã biết, bỏ trùng', () => {
    expect(cleanReportPrefs({ hidden: ['att', 'xyz', 'att', 3, 'perf'] })).toEqual({ hidden: ['att', 'perf'] });
  });
});

describe('toggleReportItem / isShown', () => {
  it('ẩn rồi hiện lại', () => {
    const a = toggleReportItem({ hidden: [] }, 'loss');
    expect(a).toEqual({ hidden: ['loss'] });
    expect(isShown(a, 'loss')).toBe(false);
    expect(isShown(a, 'leads')).toBe(true);
    const b = toggleReportItem(a, 'loss');
    expect(b).toEqual({ hidden: [] });
  });

  it('id lạ thì không đổi', () => {
    const p = { hidden: ['att'] };
    expect(toggleReportItem(p, 'khong-co')).toBe(p);
  });

  it('không sửa bản cũ', () => {
    const p = { hidden: ['att'] };
    toggleReportItem(p, 'leads');
    expect(p).toEqual({ hidden: ['att'] });
  });

  it('id thẻ và khối không trùng nhau', () => {
    const ids = [...REPORT_CARDS, ...REPORT_SECTIONS].map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(REPORT_CARDS).toHaveLength(8);
  });
});
