// Mẫu email theo quy trình (task tracking #1–#3).
import { describe, expect, it } from 'vitest';
import { DEFAULT_EXTRAS, EMAIL_TEMPLATES, HONORIFIC_MAILS, composeEmail, defaultFlow, flowOfRank, honorificOf, longVnDate, suggestEmails } from '../../shared/emailTemplates.ts';

const sender = { name: 'Nguyen Van A', title: 'Talent Acquisition Specialist', phone: '0900000000', email: 'a@example.com' };
const cand = {
  full_name: 'Nguyễn Văn B',
  emp_id: '6300001',
  position: 'HSE Supervisor',
  rank: '5B',
  dept: 'HSE',
  unit: 'Chuỗi Cung Ứng',
  region: 'Miền Nam',
  site: 'DC Khánh Hòa',
  ob_date: '2026-07-23',
};

describe('emailTemplates', () => {
  it('chia luồng theo rank', () => {
    expect(flowOfRank('6A')).toBe('rank6');
    expect(flowOfRank(' 6C')).toBe('rank6');
    expect(flowOfRank('5B')).toBe('rank5up');
    expect(flowOfRank('3A')).toBe('rank5up');
    expect(flowOfRank('')).toBe('rank5up');
  });

  it('tính thứ từ ngày thay vì gõ tay', () => {
    expect(longVnDate('2026-07-23')).toBe('Thứ 5, ngày 23 tháng 07 năm 2026');
    expect(longVnDate('2026-11-29')).toBe('Chủ nhật, ngày 29 tháng 11 năm 2026');
    expect(longVnDate('')).toBe('');
  });

  it('dựng đủ các mẫu, có tiêu đề và chữ ký', () => {
    for (const t of EMAIL_TEMPLATES.filter((t) => t.flow !== 'apply')) {
      const m = composeEmail(t.id, cand, { ...DEFAULT_EXTRAS, sendDate: '2026-11-26' }, sender);
      expect(m.subject.length).toBeGreaterThan(10);
      expect(m.text).toContain('Nguyen Van A');
      expect(m.html).toContain('THE SUPRA CORPORATION');
    }
  });

  it('tiêu đề theo đúng quy ước file "Thứ tự gửi mail"', () => {
    const x = { ...DEFAULT_EXTRAS, sendDate: '2026-11-26' };
    expect(composeEmail('r6_new_hire', cand, x, sender).subject).toBe('[26.11.2026] THÔNG BÁO NHÂN SỰ MỚI - DC KHÁNH HÒA');
    expect(composeEmail('support_prep', cand, x, sender).subject).toBe('THE SUPRA - THÔNG TIN HỖ TRỢ NHÂN SỰ MỚI NHẬN VIỆC - NGUYỄN VĂN B');
    expect(composeEmail('ob_schedule', cand, x, sender).subject).toBe('THÔNG TIN NHÂN SỰ NHẬN VIỆC NGÀY 23/07/2026');
    expect(composeEmail('reminder', cand, x, sender).subject).toBe('[THE SUPRA] REMINDER: THÔNG TIN NHẬN VIỆC');
  });

  it('báo thiếu dữ liệu và để chỗ trống thay vì bịa', () => {
    const m = composeEmail('ob_schedule', { ...cand, emp_id: '' }, DEFAULT_EXTRAS, sender);
    expect(m.missing).toEqual(expect.arrayContaining(['MSNV', 'Email']));
    expect(m.text).toContain('MSNV: [MSNV]');
  });

  it('escape HTML từ dữ liệu ứng viên', () => {
    const m = composeEmail('support_prep', { ...cand, full_name: '<b>x</b>' }, DEFAULT_EXTRAS, sender);
    expect(m.html).not.toContain('<b>x</b>');
    expect(m.html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('mail sau OB dùng "Anh/Chị", không xưng "Anh" trống', () => {
    const m = composeEmail('after_ob_contacts', cand, DEFAULT_EXTRAS, sender);
    expect(m.text).not.toMatch(/(^|[^/])Anh (vui lòng|có thể|đừng)/);
  });

  it('gợi ý mail cần gửi theo rank và ngày OB', () => {
    const due = (c: Record<string, unknown>, today: string) => suggestEmails(c, today).map((t) => `${t.id}:${t.due}`);
    expect(due({ ...cand, ob_date: '' }, '2026-07-01')).toEqual(['support_prep:need_ob_date', 'ob_schedule:need_ob_date', 'reminder:need_ob_date', 'after_ob_contacts:need_ob_date']);
    expect(due(cand, '2026-07-20')).toEqual(['support_prep:now', 'ob_schedule:now', 'reminder:now', 'after_ob_contacts:later']);
    expect(due(cand, '2026-07-23')).toEqual(['support_prep:later', 'ob_schedule:later', 'reminder:later', 'after_ob_contacts:now']);
    expect(due({ ...cand, rank: '6A' }, '2026-07-20')).toEqual(['r6_new_hire:now']);
  });

  it('mail phản hồi ứng tuyển: điền tên, vị trí; ký tên chung, không lộ chữ ký TA', () => {
    const m = composeEmail('apply_received', cand, DEFAULT_EXTRAS, sender);
    expect(m.subject).toBe('RE: Ứng tuyển HSE Supervisor – Nguyễn Văn B');
    expect(m.text).toContain('Kính gửi Anh/Chị Nguyễn Văn B,');
    expect(m.text).toContain('ứng tuyển vào vị trí HSE Supervisor tại The Supra.');
    expect(m.html).toContain('<b>03–05 ngày làm việc</b>');
    expect(m.text.endsWith('Đội ngũ Tuyển dụng The Supra')).toBe(true);
    expect(m.text).not.toContain('Nguyen Van A');
    expect(m.missing).toEqual([]);
    expect(composeEmail('apply_received', { ...cand, position: '' }, DEFAULT_EXTRAS, sender).missing).toEqual(['Vị trí']);
  });

  it('mail phản hồi gọi Anh hoặc Chị theo giới tính, TA đổi tay được', () => {
    expect(['Nam', 'Nữ', 'Male', 'Female', '', 'Khác'].map((gender) => honorificOf({ gender }))).toEqual(['Anh', 'Chị', 'Anh', 'Chị', 'Anh/Chị', 'Anh/Chị']);
    const nu = { ...cand, gender: 'Nữ' };
    const m = composeEmail('apply_received', nu, DEFAULT_EXTRAS, sender);
    expect(m.text).toContain('Kính gửi Chị Nguyễn Văn B,');
    expect(m.text).not.toContain('Anh');
    expect(composeEmail('apply_received', nu, DEFAULT_EXTRAS, sender, 'Anh').text).not.toContain('Chị');
  });

  it('mail gửi ứng viên gọi Anh hoặc Chị, mail nội bộ giữ Anh/Chị', () => {
    for (const t of EMAIL_TEMPLATES) {
      const { text } = composeEmail(t.id, { ...cand, gender: 'Nữ' }, DEFAULT_EXTRAS, sender);
      if (HONORIFIC_MAILS.includes(t.id)) {
        expect(text).toContain('Chị');
        expect(text).not.toContain('Anh');
      } else expect(text).toContain('Anh/Chị');
      expect(composeEmail(t.id, cand, DEFAULT_EXTRAS, sender).text).toContain('Anh/Chị');
    }
  });

  it('hồ sơ mới mở sẵn mail phản hồi, đã vào vòng thì theo rank', () => {
    const fresh = { full_name: 'B', rank: '6A' };
    expect(defaultFlow(fresh, '2026-07-01')).toBe('apply');
    expect(suggestEmails(fresh, '2026-07-01', 'apply').map((t) => t.due)).toEqual(['now', 'later']);
    expect(defaultFlow({ ...fresh, r1_status: 'Passed' }, '2026-07-01')).toBe('rank6');
    expect(defaultFlow(cand, '2026-07-01')).toBe('rank5up');
    expect(suggestEmails(cand, '2026-07-01', 'apply').map((t) => t.due)).toEqual(['later', 'later']);
  });

  it('mail cảm ơn phỏng vấn: nội dung, ký tên chung', () => {
    const m = composeEmail('interview_thanks', { ...cand, gender: 'Nữ' }, DEFAULT_EXTRAS, sender);
    expect(m.subject).toBe('Thư cảm ơn Chị đã tham gia phỏng vấn tại The Supra');
    expect(composeEmail('interview_thanks', cand, DEFAULT_EXTRAS, sender).subject).toBe('Thư cảm ơn Anh/Chị đã tham gia phỏng vấn tại The Supra');
    expect(m.text).toContain('buổi phỏng vấn cho vị trí HSE Supervisor tại The Supra.');
    expect(m.text.endsWith('Đội ngũ Tuyển dụng The Supra')).toBe(true);
    expect(m.text).not.toContain('Nguyen Van A');
  });

  it('mail cảm ơn phỏng vấn cần gửi khi đã phỏng vấn mà chưa có kết quả', () => {
    const due = (c: Record<string, unknown>) => suggestEmails(c, '2026-07-10', 'apply')[1].due;
    expect(due({ r1_date: '2026-07-10' })).toBe('now');
    expect(due({ r1_date: '2026-07-11' })).toBe('later');
    expect(due({ r1_date: '2026-07-01', r1_status: 'Passed' })).toBe('later');
    expect(due({ r1_date: '2026-07-01', r1_status: 'Passed', r2_date: '2026-07-09', r2_status: 'Pending' })).toBe('now');
    expect(due({ r1_date: '2026-07-01', r1_status: 'Failed' })).toBe('later');
    expect(due({ r1_date: '2026-07-01', ob_date: '2026-07-20' })).toBe('later');
    expect(defaultFlow({ rank: '6A', r1_date: '2026-07-10' }, '2026-07-10')).toBe('apply');
  });

  it('không còn tên/email người phụ trách gắn cứng', () => {
    for (const t of EMAIL_TEMPLATES) {
      const m = composeEmail(t.id, cand, DEFAULT_EXTRAS, sender);
      expect(m.text).not.toMatch(/@supra\.masangroup|@crownx|Mr\.? |Ms\.? /);
    }
  });
});
