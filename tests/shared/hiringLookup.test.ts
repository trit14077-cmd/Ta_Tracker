import { describe, expect, it } from 'vitest';
import {
  buildCandidateSummary, emptyHoInput, filterHoLookup, groupBySite, parseInterviewSteps, rankTone, regionBucket, shortMoney,
  type HoRow,
} from '../../shared/hiringOperation.ts';

const row = (p: Partial<HoRow>): HoRow => ({ ...emptyHoInput(), id: 1, active: true, position: 'X', ...p });

describe('regionBucket', () => {
  it('phân loại theo vùng và HO', () => {
    expect(regionBucket({ site: 'DC Hưng Yên', region: 'Miền Bắc' })).toBe('bac');
    expect(regionBucket({ site: 'TTPP Nghệ An', region: 'Miền Trung' })).toBe('trung');
    expect(regionBucket({ site: 'TTPP Tân Bình', region: 'Miền Nam' })).toBe('nam');
    expect(regionBucket({ site: '', region: '' })).toBe('ho');
    expect(regionBucket({ site: 'Head Office - HN', region: 'Miền Bắc' })).toBe('ho');
  });
});

describe('shortMoney', () => {
  it('rút gọn khoảng lương', () => {
    expect(shortMoney('21,000,000-24,000,000 ₫')).toBe('21tr-24tr');
    expect(shortMoney('3x,000,000 -40,000,000 ₫')).toBe('3xtr-40tr');
    expect(shortMoney('30,000,000-35,000,000đ')).toBe('30tr-35tr');
    expect(shortMoney('6,500,000 ₫')).toBe('6,500k');
    expect(shortMoney('7,000,000')).toBe('7tr');
    expect(shortMoney('Thỏa thuận')).toBe('Thỏa thuận');
  });
});

describe('rankTone', () => {
  it('theo chữ số đầu', () => {
    expect([rankTone('3B'), rankTone('4A/3C'), rankTone('5C'), rankTone('6A'), rankTone('')]).toEqual(['red', 'orange', 'blue', 'green', 'slate']);
  });
});

describe('parseInterviewSteps', () => {
  it('lấy tiêu đề trong ngoặc, nếu không có thì dùng "Round N"', () => {
    const t = '- Round 1 (TA Screening): TA sơ vấn\n- Round 2: PV trực tiếp\ntiếp dòng 2';
    expect(parseInterviewSteps(t)).toEqual([
      { title: 'TA Screening', detail: 'TA sơ vấn' },
      { title: 'Round 2', detail: 'PV trực tiếp\ntiếp dòng 2' },
    ]);
  });
  it('không có Round thì rỗng', () => {
    expect(parseInterviewSteps('Không')).toEqual([]);
    expect(parseInterviewSteps('')).toEqual([]);
  });
});

describe('filterHoLookup + groupBySite', () => {
  const rows = [
    row({ id: 1, site: 'DC A', region: 'Miền Bắc', dept: 'D1', ranking: '3B', position: 'Trưởng phòng' }),
    row({ id: 2, site: 'DC A', region: 'Miền Bắc', dept: 'D1', ranking: '4A', position: 'Trưởng kho' }),
    row({ id: 3, site: '', region: '', dept: 'Finance', ranking: '5A', position: 'Kế toán' }),
  ];
  const base = { bucket: '' as const, rank: '', dept: '', site: '', q: '' };
  it('lọc theo bucket / rank / site Head Office / từ khóa không dấu', () => {
    expect(filterHoLookup(rows, { ...base, bucket: 'ho' }).map((r) => r.id)).toEqual([3]);
    expect(filterHoLookup(rows, { ...base, rank: '4A' }).map((r) => r.id)).toEqual([2]);
    expect(filterHoLookup(rows, { ...base, site: 'Head Office' }).map((r) => r.id)).toEqual([3]);
    expect(filterHoLookup(rows, { ...base, q: 'ke toan' }).map((r) => r.id)).toEqual([3]);
  });
  it('gom theo site, site rỗng thành Head Office', () => {
    expect(groupBySite(rows).map((g) => [g.site, g.rows.length])).toEqual([['DC A', 2], ['Head Office', 1]]);
  });
});

describe('buildCandidateSummary', () => {
  it('chỉ in mục có dữ liệu và đánh số bước phỏng vấn', () => {
    const s = buildCandidateSummary(row({ position: 'Trưởng kho', ranking: '4A', site: 'DC Hưng Yên', dept: 'Ambient Retail', salary: '3xtr', interview_process: '- Round 1 (TA Screening): sơ vấn' }));
    expect(s).toContain('Vị trí: Trưởng kho (Rank 4A)');
    expect(s).toContain('Mức lương: 3xtr');
    expect(s).toContain('1. TA Screening: sơ vấn');
    expect(s).not.toContain('BHXH');
  });
});
