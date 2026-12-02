import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { countLinksByStep, normalizeUrl, suggestTitle, validateLinkUrl } from '../../shared/interviewLinks.ts';

describe('validateLinkUrl / normalizeUrl', () => {
  it('nhận link http/https, tự thêm https:// khi thiếu', () => {
    expect(validateLinkUrl('https://docs.google.com/document/d/abc/edit')).toBeNull();
    expect(validateLinkUrl('http://example.com/a')).toBeNull();
    expect(validateLinkUrl('docs.google.com/spreadsheets/d/abc')).toBeNull();
    expect(normalizeUrl('  docs.google.com/x ')).toBe('https://docs.google.com/x');
  });
  it('từ chối rỗng, khoảng trắng giữa link, giao thức nguy hiểm, tên miền thiếu', () => {
    expect(validateLinkUrl('   ')).toBe('Chưa nhập link.');
    expect(validateLinkUrl('https://a.com/x y')).toMatch(/khoảng trắng/);
    expect(validateLinkUrl('javascript:alert(1)')).toMatch(/http/);
    expect(validateLinkUrl('data:text/html,hi')).toMatch(/http/);
    expect(validateLinkUrl('ftp://a.com/x')).toMatch(/http/);
    expect(validateLinkUrl('https://localhost')).toMatch(/không hợp lệ/);
  });
});

describe('suggestTitle / countLinksByStep', () => {
  it('đoán tên theo loại link Google', () => {
    expect(suggestTitle('https://docs.google.com/document/d/1/edit')).toBe('Google Docs');
    expect(suggestTitle('https://docs.google.com/spreadsheets/d/1/edit')).toBe('Google Sheets');
    expect(suggestTitle('https://drive.google.com/drive/folders/1')).toBe('Thư mục Drive');
    expect(suggestTitle('www.example.com/a')).toBe('example.com');
    expect(suggestTitle('')).toBe('');
  });
  it('đếm link theo bước', () => {
    const m = countLinksByStep([{ step_id: 1 }, { step_id: 1 }, { step_id: 4 }]);
    expect([m.get(1), m.get(4), m.get(2)]).toEqual([2, 1, undefined]);
  });
});

describe('migration 0056', () => {
  const SQL = readFileSync(new URL('../../supabase/migrations/0056_interview_flow_links.sql', import.meta.url), 'utf8');
  it('bảng bật RLS, chỉ admin ghi, anon không có quyền, URL chỉ http/https', () => {
    expect(SQL).toContain('alter table public.interview_flow_links enable row level security');
    expect(SQL).toContain('revoke all on public.interview_flow_links from anon, authenticated');
    expect(SQL).toContain("url ~* '^https?://");
    expect(SQL.match(/app\.is_admin\(\)/g)!.length).toBeGreaterThanOrEqual(2);
  });
  it('dữ liệu nạp: 67 link, mọi URL là Google Docs/Sheets/Drive và không còn tham số tài khoản', () => {
    const rows = SQL.match(/^ {4}\('(VH|BO)', \d+, '/gm) ?? [];
    expect(rows.length).toBe(67);
    const urls = SQL.match(/'https:\/\/[^']+'/g) ?? [];
    expect(urls.length).toBe(67);
    for (const u of urls) expect(u).toMatch(/^'https:\/\/(docs\.google\.com\/(document|spreadsheets)\/d\/[\w-]+\/edit|drive\.google\.com\/drive\/folders\/[\w-]+)'$/);
    expect(urls.join('')).not.toMatch(/ouid|rtpof|usp=|\?/);
  });
});
