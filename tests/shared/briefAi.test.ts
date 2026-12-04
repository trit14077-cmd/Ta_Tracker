// Task 31: che thông tin cá nhân trong CV trước khi gửi Gemini + lời nhắc + cài đặt.
import { describe, expect, it } from 'vitest';
import {
  briefAiSettingsError, briefCvPrompt, cleanAiOutput, DEFAULT_BRIEF_AI, docxXmlToText, foldVi, looksScanned, interviewSentence, leftoverPersonal, MASK,
  maskSelection, maskSummary, normalizeBriefAi, redactCv, vnDay,
} from '../../shared/briefAi.ts';
import { composeBrief } from '../../shared/candidateBrief.ts';

const known = {
  fullName: 'Nguyễn Văn An',
  phone: '0901234567',
  email: 'an.nguyen@gmail.com',
  idCard: '079098001234',
  birth: '12/03/1998',
  address: '12 Lê Lợi, Phường Bến Thành',
  hometown: 'Đồng Tháp',
};

const CV = [
  'NGUYEN VAN AN',
  'HRIS Consultant',
  'Điện thoại: 090 123 4567 | Email: An.Nguyen@gmail.com',
  'Ngày sinh: 12/03/1998',
  'Địa chỉ: 12 Lê Lợi, Phường Bến Thành, TP.HCM',
  'linkedin.com/in/an-nguyen  https://facebook.com/an.nguyen',
  'CCCD 079098001234',
  'KINH NGHIỆM',
  '02/2024 - nay: HRIS Consultant tại Talentnet, 20 khách hàng, 4.000 người dùng',
  '05/2021 - 01/2024: HR Admin. Liên hệ người tham chiếu: 0912.345.678',
  'Van An Nguyen - Curriculum Vitae',
].join('\n');

describe('briefAi – che thông tin cá nhân', () => {
  it('gấp chữ giữ nguyên độ dài', () => {
    const s = 'Nguyễn Đức Hạnh – ỨNG VIÊN';
    expect(foldVi(s)).toBe('nguyen duc hanh – ung vien');
    expect(foldVi(s).length).toBe(s.length);
  });

  it('che tên (không dấu, hoa, đảo thứ tự), SĐT, email, ngày sinh, địa chỉ, link, CCCD', () => {
    const r = redactCv(CV, known);
    for (const secret of ['NGUYEN VAN AN', 'Van An Nguyen', '090 123 4567', 'An.Nguyen@gmail.com', '12/03/1998', 'Lê Lợi', 'linkedin.com', 'facebook.com', '079098001234', '0912.345.678']) {
      expect(r.text).not.toContain(secret);
    }
    expect(r.text).toContain(MASK.name);
    expect(r.text).toContain(`${MASK.phone}`);
    expect(r.text).toContain('Ngày sinh: [NGÀY SINH]');
    // nhãn giữ lại, kinh nghiệm giữ nguyên
    expect(r.text).toContain('Địa chỉ: [ĐỊA CHỈ]');
    expect(r.text).toContain('02/2024 - nay: HRIS Consultant tại Talentnet, 20 khách hàng, 4.000 người dùng');
    expect(r.text).toContain('05/2021 - 01/2024: HR Admin.');
    expect(r.counts[MASK.name]).toBe(2);
    expect(leftoverPersonal(r.text)).toBe(0);
  });

  it('không có hồ sơ vẫn che mẫu chung; không che số liệu công việc', () => {
    const r = redactCv('Mobile: +84 912 345 678\nmail: x@y.vn\nDoanh số 3.500 đơn/tháng, 2019-2023, lương 15.000.000');
    expect(r.text).toBe('Mobile: [SĐT]\nmail: [EMAIL]\nDoanh số 3.500 đơn/tháng, 2019-2023, lương 15.000.000');
    expect(maskSummary(r.counts)).toBe('1 SĐT, 1 EMAIL');
  });

  it('dòng có nhãn tiếng Anh: giữ nhãn, che giá trị', () => {
    const r = redactCv('Date of birth: March 12th\nHometown: Dong Thap\nMarital status: Single\nGender: Male');
    expect(r.text).toBe('Date of birth: [NGÀY SINH]\nHometown: [QUÊ QUÁN]\nMarital status: [HÔN NHÂN]\nGender: [GIỚI TÍNH]');
  });

  it('TA che thêm phần bôi đen; khoảng trống thì bỏ qua', () => {
    expect(maskSelection('abc Tên Riêng xyz', 4, 13)).toBe('abc [ĐÃ CHE] xyz');
    expect(maskSelection('abc', 1, 1)).toBe('abc');
    expect(maskSelection('a   b', 1, 4)).toBe('a   b');
  });
});

describe('briefAi – lời nhắc, kết quả, cài đặt', () => {
  it('lời nhắc có mẫu, CV đã che, nhận xét; không có giá trị cá nhân', () => {
    const cv = redactCv(CV, known).text;
    const p = briefCvPrompt({ template: 'MẪU', position: 'HRIS', cv, notes: '- thiếu tự tin\n\n' });
    expect(p).toContain('Vị trí ứng tuyển: HRIS.');
    expect(p).toContain('MẪU');
    expect(p).toContain('- thiếu tự tin');
    expect(p).toContain('Talentnet');
    for (const secret of ['Nguyễn Văn An', '0901234567', 'gmail.com', '1998', 'Lê Lợi']) expect(p).not.toContain(secret);
  });

  it('dọn kết quả Gemini', () => {
    const out = 'Đây là brief:\n```\n* **Kinh nghiệm:** HRIS tại [HỌ TÊN] Talentnet\n- Có kinh nghiệm UAT\n```';
    expect(cleanAiOutput(out)).toBe('- Kinh nghiệm: HRIS tại Talentnet\n- Có kinh nghiệm UAT');
    expect(cleanAiOutput('Kinh nghiệm: A')).toBe('- Kinh nghiệm: A');
  });

  it('câu phỏng vấn cố định + thứ tự dòng như mẫu', () => {
    expect(interviewSentence('HRIS')).toBe('Qua quá trình phỏng vấn & trao đổi, ứng viên đã được chia sẻ về tính chất/khối lượng tại vị trí HRIS, thái độ sẵn sàng và cam kết với công việc.');
    expect(interviewSentence('')).toContain('tại vị trí ứng tuyển,');
    const t = composeBrief('- Kinh nghiệm: A\n- B', { birthYear: '1998', marital: 'Độc thân', address: 'P. X', hometown: 'Đồng Tháp', currentSalary: '15M', salaryExpectation: '18-20 triệu' },
      { experience: '', assessment: '', interview: '' }, { interviewLine: interviewSentence('HRIS') });
    expect(t.split('\n').map((l) => l.slice(0, 14))).toEqual(['- Kinh nghiệm:', '- B', '- Lương hiện t', '- Qua quá trìn', '- Năm sinh: 19', '- Địa chỉ hiện', '- Quê quán: Đồ']);
  });

  it('cài đặt: mặc định 20 lượt, bỏ giá trị sai', () => {
    expect(normalizeBriefAi(null)).toEqual(DEFAULT_BRIEF_AI);
    expect(DEFAULT_BRIEF_AI.daily_limit).toBe(20);
    expect(normalizeBriefAi({ enabled: false, daily_limit: 500, model: 'BAD MODEL', template: '  ' })).toEqual({ ...DEFAULT_BRIEF_AI, enabled: false });
    expect(normalizeBriefAi({ daily_limit: 5, model: 'gemini-2.5-flash', template: 'x' })).toMatchObject({ daily_limit: 5, model: 'gemini-2.5-flash', template: 'x' });
    expect(briefAiSettingsError({ ...DEFAULT_BRIEF_AI, daily_limit: 0 })).toContain('1 đến 200');
    expect(briefAiSettingsError(DEFAULT_BRIEF_AI)).toBe('');
  });

  it('đọc chữ file Word, nhận ra CV ảnh scan', () => {
    const xml = '<w:document><w:body><w:p><w:r><w:t>KINH NGHIỆM</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">HRIS </w:t></w:r><w:r><w:tab/><w:t>A &amp; B</w:t><w:br/><w:t>dòng 2</w:t></w:r></w:p></w:body></w:document>';
    expect(docxXmlToText(xml)).toBe('KINH NGHIỆM\nHRIS \tA & B\ndòng 2');
    expect(looksScanned('  \n Trang 1 \n')).toBe(true);
    expect(looksScanned('x'.repeat(120))).toBe(false);
  });

  it('ngày giờ Việt Nam', () => {
    expect(vnDay(new Date('2026-12-04T16:59:00Z'))).toBe('2026-12-04');
    expect(vnDay(new Date('2026-12-04T17:00:00Z'))).toBe('2026-12-05');
  });
});
