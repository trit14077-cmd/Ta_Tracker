/**
 * Task #13 – Brief ứng viên gửi Hiring Manager.
 * TA nhập thông tin đầu dòng → copy lời nhắc vào Claude để viết thành đoạn → dán lại → app ghép với các dòng cá nhân
 * (năm sinh, tình trạng, địa chỉ, quê quán, lương) lấy từ hồ sơ. Lời nhắc KHÔNG chứa thông tin cá nhân, giống aiPrompts.ts.
 * Rank 6: gửi thẳng Hiring Manager. Rank 5 trở lên: gửi anh (quản lý) review trước.
 */

export interface BriefInput {
  position: string;
  /** Kinh nghiệm: TA gõ mỗi ý một dòng. */
  experience: string;
  /** Điểm mạnh / điểm còn thiếu, mức độ phù hợp. */
  assessment: string;
  /** Những gì đã trao đổi khi phỏng vấn (tính chất công việc, thái độ, cam kết). */
  interview: string;
}

export interface BriefFacts {
  birthYear: string;
  marital: string;
  address: string;
  hometown: string;
  currentSalary: string;
  salaryExpectation: string;
}

/** Rank 6 gửi thẳng; còn lại (và rank trống) cần review trước. */
export function briefNeedsReview(rank: string | null | undefined): boolean {
  return !/^\s*6/.test(String(rank ?? ''));
}

const bullets = (s: string): string[] =>
  String(s ?? '')
    .split('\n')
    .map((l) => l.replace(/^\s*[-•*–]\s*/, '').trim())
    .filter(Boolean);

/** "15000000" → "15 triệu"; "15,5 triệu" / chữ khác giữ nguyên. */
/** Số tiền chỉ gồm chữ số (có thể đã có dấu chấm/phẩy/khoảng trắng) → nhóm 3 số bằng dấu chấm cho dễ đọc. */
export function groupThousands(v: string): string {
  const s = String(v ?? '');
  if (!/^[\d.,\s]*$/.test(s)) return s;
  const d = s.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return d.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatSalary(v: string): string {
  const s = String(v ?? '').trim();
  if (!/^\d[\d.,\s]*$/.test(s)) return s;
  const n = Number(s.replace(/[.,\s]/g, ''));
  if (!Number.isFinite(n) || n <= 0) return s;
  if (n < 1_000_000) return `${n.toLocaleString('vi-VN')} đồng`;
  const m = n / 1_000_000;
  return `${Number.isInteger(m) ? m : String(Math.round(m * 10) / 10).replace('.', ',')} triệu`;
}

export function yearOfBirth(birth: string): string {
  const m = /(\d{4})\s*$/.exec(String(birth ?? '').trim()) ?? /^(\d{4})/.exec(String(birth ?? '').trim());
  return m ? m[1] : '';
}

/** Lời nhắc cho Claude: chỉ có nội dung TA gõ, không họ tên / SĐT / địa chỉ / lương. */
export function briefPrompt(i: BriefInput): string {
  const sec = (title: string, text: string) => (bullets(text).length ? [`${title}:`, ...bullets(text).map((b) => `- ${b}`), ''] : []);
  return [
    'Bạn là chuyên viên tuyển dụng. Hãy viết phần brief ứng viên để gửi Hiring Manager, bằng tiếng Việt, văn phong ngắn gọn, khách quan.',
    i.position ? `Vị trí ứng tuyển: ${i.position}.` : '',
    '',
    ...sec('Kinh nghiệm', i.experience),
    ...sec('Nhận xét (điểm mạnh, điểm còn thiếu)', i.assessment),
    ...sec('Trao đổi khi phỏng vấn', i.interview),
    'Cách viết: trả về đúng 3 gạch đầu dòng, mỗi gạch là một đoạn văn liền mạch:',
    '- Kinh nghiệm: công ty, vai trò, thời gian, nhiệm vụ và số liệu chính.',
    '- Điểm mạnh và điểm còn thiếu so với vị trí (nêu thẳng, không tô vẽ).',
    '- Qua phỏng vấn và trao đổi: ứng viên đã được chia sẻ về tính chất, khối lượng công việc; thái độ sẵn sàng và cam kết.',
    'Quy tắc: chỉ dùng thông tin ở trên, không suy đoán, thiếu thì bỏ qua. Không viết họ tên, năm sinh, địa chỉ, quê quán, lương (phần này tôi tự thêm). Chỉ trả về 3 gạch đầu dòng, không lời dẫn.',
  ]
    .filter((l, idx, arr) => !(l === '' && (arr[idx - 1] === '' || idx === 0)))
    .join('\n');
}

/** Bản brief hoàn chỉnh. `body` = đoạn Claude viết (hoặc chính ý đầu dòng của TA nếu chưa dùng Claude). */
export function composeBrief(
  body: string,
  f: BriefFacts,
  i: Pick<BriefInput, 'experience' | 'assessment' | 'interview'>,
  /** Task 31 (mẫu brief từ CV): câu cố định "Qua quá trình phỏng vấn…" đặt ngay sau dòng lương. */
  opts: { interviewLine?: string } = {},
): string {
  const main = bullets(body).length
    ? bullets(body)
    : [...bullets(i.experience), ...bullets(i.assessment), ...bullets(i.interview)];
  const lines = main.map((b) => `- ${b}`);
  const cur = formatSalary(f.currentSalary);
  const exp = formatSalary(f.salaryExpectation);
  if (cur || exp) lines.push(`- ${[cur && `Lương hiện tại: ${cur}`, exp && `Lương kỳ vọng: ${exp}`].filter(Boolean).join('. ')}.`);
  if (opts.interviewLine?.trim()) lines.push(`- ${opts.interviewLine.trim()}`);
  const personal = [f.birthYear && `Năm sinh: ${f.birthYear}`, f.marital].filter(Boolean).join(' – ');
  if (personal) lines.push(`- ${personal}.`);
  if (f.address.trim()) lines.push(`- Địa chỉ hiện tại: ${f.address.trim()}`);
  if (f.hometown.trim()) lines.push(`- Quê quán: ${f.hometown.trim()}`);
  return lines.join('\n');
}
