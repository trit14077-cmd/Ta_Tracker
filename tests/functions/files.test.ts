// M7-1: Edge `files` – kiểm file trước khi đưa lên Drive, tên thư mục/file như hệ cũ.
import { describe, expect, it } from 'vitest';
import { attachmentKinds, checkFile, contentDisposition, drivePlacement, magicMatches, nextDocNumber, renamePlan } from '../../supabase/functions/files/logic.ts';

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
const ZIP = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]);
const EXE = new Uint8Array([0x4d, 0x5a, 0x90, 0]);

describe('checkFile', () => {
  it('nhận PDF hợp lệ cho CV và giấy tờ', () => {
    expect(checkFile('cv', 'a.PDF', 1000, PDF)).toEqual({ ok: true, ext: '.pdf', mime: 'application/pdf' });
    expect(checkFile('health_check', 'b.pdf', 1000, PDF).ok).toBe(true);
  });
  it('từ chối loại lạ, đuôi không cho phép, rỗng, quá 10 MB', () => {
    expect(checkFile('khac', 'a.pdf', 10, PDF)).toMatchObject({ ok: false, code: 'INVALID_KIND' });
    expect(checkFile('cv', 'a.xlsx', 10, ZIP)).toMatchObject({ ok: false, code: 'BAD_FILE_TYPE' });
    expect(checkFile('cv', 'a.exe', 10, EXE)).toMatchObject({ ok: false, code: 'BAD_FILE_TYPE' });
    expect(checkFile('cv', 'a.pdf', 0, PDF)).toMatchObject({ ok: false, code: 'EMPTY_FILE' });
    expect(checkFile('cv', 'a.pdf', 10 * 1024 * 1024 + 1, PDF)).toMatchObject({ ok: false, code: 'FILE_TOO_LARGE' });
  });
  it('Excel chỉ cho Salary Proposal / Payslips', () => {
    expect(checkFile('payslip', 'luong.xlsx', 10, ZIP).ok).toBe(true);
  });
  it('nội dung phải đúng đuôi (đổi đuôi .exe thành .pdf bị chặn)', () => {
    expect(checkFile('cv', 'virus.pdf', 10, EXE)).toMatchObject({ ok: false, code: 'BAD_FILE_CONTENT' });
    expect(magicMatches('.jpg', new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(magicMatches('.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(true);
    expect(magicMatches('.doc', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toBe(true);
    expect(magicMatches('.docx', PDF)).toBe(false);
  });
});

describe('drivePlacement (như hệ cũ)', () => {
  it('giấy tờ: TA Tracker Hồ sơ/<mã UV>_<tên>/…', () => {
    expect(drivePlacement({ candidate_code: 'TA10001', full_name: 'Nguyễn Văn A' }, 'health_check', 'scan.PDF')).toEqual({
      path: ['TA Tracker Hồ sơ', 'TA10001_Nguyễn Văn A'], file: 'TA10001_Nguyễn Văn A_Giấy khám sức khỏe.pdf',
    });
  });
  it('CV: TA Tracker CV/<tên file gốc>; Payslip kèm số', () => {
    expect(drivePlacement({ emp_id: 'E99', candidate_code: 'TA1', full_name: 'B' }, 'cv', 'C:\\fakepath\\CV: mới.docx')).toEqual({
      path: ['TA Tracker CV'], file: 'CV_ mới.docx',
    });
    expect(drivePlacement({ candidate_code: 'TA1', full_name: 'B' }, 'payslip', 'x.pdf', 7).file).toBe('TA1_B_Payslip 7.pdf');
    expect(drivePlacement({ emp_id: 'E99', candidate_code: 'TA1', full_name: 'B' }, 'salary_proposal', 'x.xlsx', 3)).toEqual({
      path: ['TA Tracker Hồ sơ', 'E99_B'], file: 'E99_B_Salary Proposal 3.xlsx',
    });
  });
});

describe('renamePlan (= syncDocFiles_)', () => {
  const before = { emp_id: '', candidate_code: 'TA1', full_name: 'Nguyễn A', health_check: 'D1|TA1_Nguyễn A_Giấy khám sức khỏe.pdf', id_card: 'Yes' };
  const files = [
    { id: 11, kind: 'health_check', drive_file_id: 'D1', file_name: 'TA1_Nguyễn A_Giấy khám sức khỏe.pdf' },
    { id: 12, kind: 'payslip', drive_file_id: 'D2', file_name: 'TA1_Nguyễn A_Payslip 12.pdf' },
  ];
  it('không đổi Mã NV / tên / mã: không làm gì', () => {
    expect(renamePlan(before, { ...before, phone: '9' }, files)).toEqual({ folder: null, columns: {}, items: [] });
  });
  it('có Mã NV: đổi cột giấy tờ, tên file, thư mục; giấy tờ "Yes" (không file) giữ nguyên', () => {
    const p = renamePlan(before, { ...before, emp_id: 'E7' }, files);
    expect(p.folder).toEqual(['TA Tracker Hồ sơ', 'E7_Nguyễn A']);
    expect(p.columns).toEqual({ health_check: 'D1|E7_Nguyễn A_Giấy khám sức khỏe.pdf' });
    expect(p.items).toEqual([
      { id: 11, drive_file_id: 'D1', file_name: 'E7_Nguyễn A_Giấy khám sức khỏe.pdf' },
      { id: 12, drive_file_id: 'D2', file_name: 'E7_Nguyễn A_Payslip 12.pdf' },
    ]);
  });
});

describe('attachmentKinds', () => {
  it('Salary Proposal chỉ Rank 5 trở lên; Rank chưa biết thì cho', () => {
    const at = (rank: string) => Object.fromEntries(attachmentKinds(rank).map((k) => [k.key, k.applicable]));
    expect(at('6')).toEqual({ salary_proposal: false, payslip: true });
    expect(at('5')).toEqual({ salary_proposal: true, payslip: true });
    expect(at('')).toEqual({ salary_proposal: true, payslip: true });
  });
});

it('Content-Disposition giữ tên tiếng Việt', () => {
  const h = contentDisposition('TA1_Nguyễn Đức_CV.pdf');
  expect(h).toContain('filename="TA1_Nguyen Duc_CV.pdf"');
  expect(h).toContain("filename*=UTF-8''TA1_Nguy%E1%BB%85n%20%C4%90%E1%BB%A9c_CV.pdf");
});

describe('thư mục theo PIC (mỗi TA một thư mục, Intern dùng chung)', () => {
  const rec = { candidate_code: 'TA1', full_name: 'B' };
  it('TA: <mã PIC>/...; Intern: Intern/...; không PIC: như cũ', () => {
    expect(drivePlacement({ ...rec, pic: 'TA4-V.Khanh' }, 'cv', 'a.pdf').path).toEqual(['TA4-V.Khanh', 'TA Tracker CV']);
    expect(drivePlacement({ ...rec, pic: 'TA4-V.Khanh' }, 'health_check', 'a.pdf').path).toEqual(['TA4-V.Khanh', 'TA Tracker Hồ sơ', 'TA1_B']);
    expect(drivePlacement({ ...rec, pic: 'Intern23-NM.Linh' }, 'cv', 'a.pdf').path).toEqual(['Intern', 'TA Tracker CV']);
    expect(drivePlacement(rec, 'cv', 'a.pdf').path).toEqual(['TA Tracker CV']);
  });
  it('đổi PIC => chuyển thư mục giấy tờ', () => {
    const files = [{ id: 1, kind: 'payslip', drive_file_id: 'd1', file_name: 'x.pdf' }];
    const p = renamePlan({ ...rec, pic: 'TA4-V.Khanh' }, { ...rec, pic: 'Intern23-NM.Linh' }, files);
    expect(p.folder?.[0]).toBe('Intern');
  });
});

describe('nhiều file cho một loại giấy tờ (0126)', () => {
  const rec = { emp_id: 'E7', candidate_code: 'TA1', full_name: 'B' };
  it('file đầu không có số, file sau tiếp theo số lớn nhất', () => {
    expect(nextDocNumber('id_card', [{ kind: 'resume', file_name: 'E7_B_Resume.pdf' }])).toBeNull();
    expect(nextDocNumber('id_card', [{ kind: 'id_card', file_name: 'E7_B_CCCD.pdf' }])).toBe(2);
    expect(nextDocNumber('id_card', [{ kind: 'id_card', file_name: 'scan 2019.pdf' }, { kind: 'id_card', file_name: 'E7_B_CCCD 4.png' }])).toBe(5);
    expect(drivePlacement(rec, 'id_card', 'x.PDF', 2).file).toBe('E7_B_CCCD 2.pdf');
    expect(drivePlacement(rec, 'id_card', 'x.pdf', null).file).toBe('E7_B_CCCD.pdf');
  });
  it('đổi Mã NV: mọi file cùng loại đổi tên, giữ số', () => {
    const before = { ...rec, emp_id: '', id_card: 'D2|TA1_B_CCCD 2.pdf' };
    const p = renamePlan(before, { ...before, emp_id: 'E7' }, [
      { id: 1, kind: 'id_card', drive_file_id: 'D1', file_name: 'TA1_B_CCCD.jpg' },
      { id: 2, kind: 'id_card', drive_file_id: 'D2', file_name: 'TA1_B_CCCD 2.pdf' },
    ]);
    expect(p.columns).toEqual({ id_card: 'D2|E7_B_CCCD 2.pdf' });
    expect(p.items).toEqual([
      { id: 1, drive_file_id: 'D1', file_name: 'E7_B_CCCD.jpg' },
      { id: 2, drive_file_id: 'D2', file_name: 'E7_B_CCCD 2.pdf' },
    ]);
  });
});
