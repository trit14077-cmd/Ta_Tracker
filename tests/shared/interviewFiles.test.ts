import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_FILE_BYTES, countByStep, extensionOf, formatSize, safeFileName, storagePath, validateFile } from '../../shared/interviewFiles.ts';

describe('validateFile', () => {
  it('nhận PDF/Office/ảnh trong giới hạn, không phân biệt hoa thường', () => {
    expect(validateFile({ name: 'Mẫu JD.PDF', size: 1000 })).toBeNull();
    expect(validateFile({ name: 'a.xlsx', size: MAX_FILE_BYTES })).toBeNull();
  });
  it('từ chối đuôi lạ, file rỗng, file quá 10 MB', () => {
    expect(validateFile({ name: 'a.exe', size: 10 })).toMatch(/Chỉ nhận/);
    expect(validateFile({ name: 'khongduoi', size: 10 })).toMatch(/Chỉ nhận/);
    expect(validateFile({ name: 'a.pdf', size: 0 })).toBe('File rỗng.');
    expect(validateFile({ name: 'a.pdf', size: MAX_FILE_BYTES + 1 })).toMatch(/quá lớn/);
  });
});

describe('safeFileName / storagePath', () => {
  it('bỏ dấu tiếng Việt và ký tự lạ, giữ đuôi', () => {
    expect(safeFileName('Form đánh giá ứng viên (v2).docx')).toBe('Form_danh_gia_ung_vien_v2.docx');
    expect(safeFileName('???.pdf')).toBe('file.pdf');
    expect(extensionOf('a.b.PNG')).toBe('png');
  });
  it('đường dẫn gồm mã bước và mã ngẫu nhiên nên không trùng', () => {
    expect(storagePath(7, 'u1', 'Mẫu email.pdf')).toBe('7/u1-Mau_email.pdf');
  });
});

describe('formatSize / countByStep', () => {
  it('đổi cỡ dễ đọc', () => {
    expect(formatSize(500)).toBe('500 B');
    expect(formatSize(2048)).toBe('2 KB');
    expect(formatSize(5 * 1024 * 1024)).toBe('5.0 MB');
  });
  it('đếm file theo bước', () => {
    const m = countByStep([{ step_id: 1 }, { step_id: 1 }, { step_id: 3 }]);
    expect([m.get(1), m.get(3), m.get(2)]).toEqual([2, 1, undefined]);
  });
});

describe('migration 0055', () => {
  const SQL = readFileSync(new URL('../../supabase/migrations/0055_interview_flow_files.sql', import.meta.url), 'utf8');
  it('bảng bật RLS, chỉ admin ghi, anon không có quyền; bucket private giới hạn 10 MB', () => {
    expect(SQL).toContain('alter table public.interview_flow_files enable row level security');
    expect(SQL).toContain('revoke all on public.interview_flow_files from anon, authenticated');
    expect(SQL).toContain("'interview-flow', 'interview-flow', false, 10485760");
    expect(SQL.match(/app\.is_admin\(\)/g)!.length).toBeGreaterThanOrEqual(5);
  });
});
