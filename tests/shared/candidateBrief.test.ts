// Brief ứng viên gửi Hiring Manager (task tracking #13).
import { describe, expect, it } from 'vitest';
import { briefNeedsReview, briefPrompt, composeBrief, formatSalary, groupThousands, yearOfBirth } from '../../shared/candidateBrief.ts';

const input = { position: 'Thủ kho', experience: '- 2 năm thủ kho\nQuản lý 500 SKU', assessment: 'Thiếu tự tin', interview: '' };
const facts = { birthYear: '1998', marital: 'Độc thân', address: 'P. A', hometown: 'Đồng Tháp', currentSalary: '15000000', salaryExpectation: '18-20 triệu' };

describe('candidateBrief', () => {
  it('rank 6 gửi thẳng, rank 5 trở lên (và trống) cần review', () => {
    expect(briefNeedsReview('6A')).toBe(false);
    expect(briefNeedsReview(' 6C')).toBe(false);
    expect(briefNeedsReview('5B')).toBe(true);
    expect(briefNeedsReview('4A')).toBe(true);
    expect(briefNeedsReview('')).toBe(true);
    expect(briefNeedsReview(null)).toBe(true);
  });

  it('định dạng lương và năm sinh', () => {
    expect(formatSalary('15000000')).toBe('15 triệu');
    expect(formatSalary('15500000')).toBe('15,5 triệu');
    expect(formatSalary('18-20 triệu')).toBe('18-20 triệu');
    expect(formatSalary('')).toBe('');
    expect(yearOfBirth('1998')).toBe('1998');
    expect(yearOfBirth('12/03/1998')).toBe('1998');
    expect(yearOfBirth('')).toBe('');
  });

  it('nhóm 3 số cho ô lương, chữ khác giữ nguyên', () => {
    expect(groupThousands('8600000')).toBe('8.600.000');
    expect(groupThousands('8.600.0001')).toBe('86.000.001');
    expect(groupThousands('11,000,000')).toBe('11.000.000');
    expect(groupThousands('')).toBe('');
    expect(groupThousands('18-20 triệu')).toBe('18-20 triệu');
    expect(formatSalary(groupThousands('8600000'))).toBe('8,6 triệu');
  });

  it('lời nhắc chỉ có nội dung TA gõ, không có thông tin cá nhân', () => {
    const p = briefPrompt(input);
    expect(p).toContain('Thủ kho');
    expect(p).toContain('- 2 năm thủ kho');
    expect(p).toContain('- Thiếu tự tin');
    expect(p).not.toContain('Trao đổi khi phỏng vấn:');
    for (const secret of ['1998', 'Đồng Tháp', 'P. A', '15000000', 'Độc thân']) expect(p).not.toContain(secret);
  });

  it('ghép brief: đoạn Claude viết + dòng cá nhân', () => {
    const t = composeBrief('- Kinh nghiệm: 2 năm\n- Phù hợp', facts, input);
    expect(t.split('\n')).toEqual([
      '- Kinh nghiệm: 2 năm',
      '- Phù hợp',
      '- Lương hiện tại: 15 triệu. Lương kỳ vọng: 18-20 triệu.',
      '- Năm sinh: 1998 – Độc thân.',
      '- Địa chỉ hiện tại: P. A',
      '- Quê quán: Đồng Tháp',
    ]);
  });

  it('chưa dùng Claude: lấy ý đầu dòng của TA; thiếu thông tin thì bỏ dòng đó', () => {
    const t = composeBrief('', { birthYear: '', marital: '', address: '', hometown: '', currentSalary: '', salaryExpectation: '' }, input);
    expect(t).toBe('- 2 năm thủ kho\n- Quản lý 500 SKU\n- Thiếu tự tin');
  });
});
