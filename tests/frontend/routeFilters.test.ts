import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_REPORT, ffmQuery, type FfmRoute, NO_FFM_FILTER, parseFfmQuery, parseReportQuery, reportQuery } from '../../shared/routeFilters.ts';
import { clearQuery, initialQuery, withQuery, writeQuery } from '../../frontend/src/lib/routeQuery.ts';

describe('bộ lọc FFM trên địa chỉ', () => {
  it('mặc định thì địa chỉ trống', () => {
    expect(ffmQuery(parseFfmQuery(''))).toBe('');
    expect(parseFfmQuery('')).toEqual({ sub: 'ffm', year: null, week: null, ...NO_FFM_FILTER });
  });
  it('ghi rồi đọc lại ra đúng như cũ', () => {
    const f = {
      sub: 'summary', year: 2026, week: '46', dept: ['Kho & Vận', 'HR, Admin'], region: ['Bắc'], pic: ['ta1'],
      location: ['HCM'], sub_dept: ['HR-L&D & Engagement'], site: ['HO-HCM'], position: ['Thủ kho', 'Trưởng kho'], rank: ['4C/4B'], status: ['(Trống)'],
    } satisfies FfmRoute;
    expect(parseFfmQuery(ffmQuery(f))).toEqual(f);
  });
  it('mở lại đúng Report Week, Report Month', () => {
    for (const sub of ['report_week', 'report_month'] as const) expect(parseFfmQuery(ffmQuery({ ...parseFfmQuery(''), sub })).sub).toBe(sub);
  });
  it('giá trị lạ thì về mặc định', () => {
    expect(parseFfmQuery('tab=xyz&nam=12&tuan=abc')).toEqual(parseFfmQuery(''));
  });
});

describe('bộ lọc Báo cáo trên địa chỉ', () => {
  it('mặc định là YTD, địa chỉ trống', () => {
    expect(reportQuery(DEFAULT_REPORT)).toBe('');
    expect(parseReportQuery('')).toEqual(DEFAULT_REPORT);
  });
  it('ghi rồi đọc lại ra đúng như cũ', () => {
    const f = { ...DEFAULT_REPORT, preset: 'custom' as const, from: '2026-10-01', to: '2026-11-13', pic: 'ta1', site: 'Kho A&B', source: 'Facebook', subSource: '(Trống)' };
    expect(parseReportQuery(reportQuery(f))).toEqual(f);
  });
  it('ngày hỏng bị bỏ; ngày chỉ dùng khi tự chọn kỳ', () => {
    expect(parseReportQuery('ky=custom&from=2026-99-99&to=x')).toMatchObject({ preset: 'custom', from: '', to: '' });
    expect(parseReportQuery('from=2026-10-01').from).toBe('');
  });
});

describe('nhớ bộ lọc riêng từng màn', () => {
  afterEach(() => { clearQuery(); vi.unstubAllGlobals(); });
  const browser = (hash: string) => {
    const w = { location: { hash }, history: { replaceState: (_: unknown, __: string, url: string) => { w.location.hash = url; } } };
    vi.stubGlobal('window', w);
    return w;
  };
  it('chỉ sửa địa chỉ khi đang ở đúng màn đó', () => {
    const w = browser('#/reports');
    writeQuery('#/ffm', 'tab=summary');
    expect(w.location.hash).toBe('#/reports');
    writeQuery('#/reports', 'ta=ta1');
    expect(w.location.hash).toBe('#/reports?ta=ta1');
    expect(withQuery('#/ffm')).toBe('#/ffm?tab=summary');
  });
  it('địa chỉ được dán thắng bản đã nhớ; màn khác không lẫn', () => {
    browser('#/x');
    writeQuery('#/ffm', 'tab=summary');
    expect(initialQuery('#/ffm', '#/ffm?tab=attrition')).toBe('tab=attrition');
    expect(initialQuery('#/ffm', '#/reports?ta=ta1')).toBe('tab=summary');
    expect(initialQuery('#/reports', '#/ffm?tab=attrition')).toBe('');
  });
  it('đăng xuất thì quên hết', () => {
    browser('#/x'); writeQuery('#/ffm', 'ta=ta1'); clearQuery();
    expect(withQuery('#/ffm')).toBe('#/ffm');
  });
});
