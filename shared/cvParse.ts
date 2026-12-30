/**
 * Nhập từ CV: đọc thông tin cơ bản (mục 1) từ chữ trong CV bằng quy tắc, chạy ngay trên trình duyệt, không gọi AI.
 * Nguyên tắc: thà để trống còn hơn điền sai. Ô nào chỉ là phỏng đoán thì đưa vào `unsure` để TA kiểm lại.
 * Giới tính không suy từ tên. File này thuần (không DOM) để dùng chung cho frontend và test.
 */
import { foldVi } from './briefAi.ts';
import { normalizeAndValidatePhone, normalizeBirth } from './validation.ts';

export const CV_FIELDS = ['full_name', 'phone', 'email', 'gender', 'birth', 'education_level', 'address'] as const;
export type CvField = (typeof CV_FIELDS)[number];
export interface CvParsed {
  values: Record<CvField, string>;
  /** Ô đã điền nhưng không chắc, TA cần xem lại. */
  unsure: CvField[];
}

interface Guess { value: string; sure: boolean }
const NONE: Guess = { value: '', sure: true };

const SURNAMES = new Set((
  'nguyễn trần lê phạm hoàng huỳnh phan vũ võ đặng bùi đỗ hồ ngô dương lý đào đoàn vương trịnh trương đinh lâm phùng mai tô hà ' +
  'tạ chu châu tăng thái lưu lương cao quách la thạch kiều tống từ đồng nghiêm triệu doãn khổng lục bạch hứa văn cù ' +
  'mạc ông tôn thân phó lại giang âu diệp danh kim sơn trà viên ninh quan quản nông ma lò vi hầu giàng sầm cổ thi tiêu trang'
).split(' '));
const SURNAMES_PLAIN = new Set([...SURNAMES].map(foldVi));

/** Chữ hay gặp ở tiêu đề, chức danh: có mặt thì dòng đó không phải họ tên. */
const NOT_NAME = new RegExp(
  '(?<![\\p{L}])(?:cv|resume|curriculum|vitae|ho so|xin viec|ly lich|so yeu|ca nhan|thong tin|lien he|muc tieu|nghe nghiep|kinh nghiem|hoc van|' +
  'ky nang|so thich|chung chi|giai thuong|hoat dong|du an|nguoi tham chieu|cao dang|dai hoc|trung cap|truong|cong ty|nhan vien|truong phong|' +
  'truong nhom|pho phong|to truong|giam doc|quan ly|quan tri|giam sat|chuyen vien|ke toan|thu kho|tai xe|bao ve|kho van|van phong|van hanh|dieu phoi|' +
  'thanh pho|tinh|quan|huyen|phuong|xa|duong|ha noi|viet nam|kinh doanh|ban hang|san xuat|ky thuat|' +
  'manager|staff|supervisor|leader|executive|specialist|officer|engineer|assistant|intern|director|profile|contact|skills?|education|experience|' +
  'objective|summary|about|logistics|warehouse|company|university|college)(?![\\p{L}])', 'u',
);

const LABEL_NAME = 'ho va ten|ho ten|ho & ten|ten ung vien|full name|fullname|candidate name|name';
const LABEL_BIRTH = 'ngay thang nam sinh|ngay sinh|nam sinh|sinh ngay|sinh nam|date of birth|d\\.?o\\.?b\\.?|birthday|birth date|birth ?day|birth';
const LABEL_GENDER = 'gioi tinh|gender|sex';
const LABEL_ADDRESS = 'dia chi(?: hien tai| thuong tru| tam tru| lien he| lien lac)?|cho o(?: hien tai)?|noi o(?: hien tai)?|(?:current |home |permanent )?address';
const LABEL_PHONE = 'so dien thoai|dien thoai(?: di dong)?|di dong|sdt|so dt|phone(?: number)?|mobile|tel|hotline|zalo';
const ALL_LABELS = [LABEL_NAME, LABEL_BIRTH, LABEL_GENDER, LABEL_ADDRESS, LABEL_PHONE, 'e-?mail', 'quoc tich|nationality|hon nhan|tinh trang hon nhan|marital status|chieu cao|can nang|cccd|cmnd|facebook|linkedin|website'].join('|');

/** "N G U Y Ễ N  V Ă N  A" (chữ giãn cách trong mẫu CV) → "NGUYỄN VĂN A". */
function joinSpaced(line: string): string {
  if (!/^(?:\p{L}[ \t]+){4,}\p{L}$/u.test(line)) return line;
  return line.split(/[ \t]{2,}/).map((w) => w.replace(/[ \t]/g, '')).join(' ');
}

function toLines(raw: string): string[] {
  return String(raw ?? '')
    .normalize('NFC')
    .replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .split(/\r?\n/)
    .map((l) => joinSpaced(l.trim()).replace(/[ \t]+/g, ' '))
    .filter(Boolean);
}

/** Phần sau nhãn "Nhãn: giá trị". Giá trị nằm ở dòng dưới thì lấy dòng dưới. Cắt trước nhãn kế tiếp cùng dòng. */
function labelled(lines: string[], labels: string): string[] {
  const out: string[] = [];
  const withColon = new RegExp(`(?:^|[^\\p{L}])(?:${labels})\\s*(?:\\([^)]*\\)\\s*)?[:：]\\s*(.*)$`, 'u');
  const alone = new RegExp(`^[^\\p{L}]*(?:${labels})\\s*[:：]?$`, 'u');
  const nextLabel = new RegExp(`(?:^|[\\s|,;•·\\-–])(?:${ALL_LABELS})\\s*[:：]`, 'u');
  lines.forEach((line, i) => {
    const hay = foldVi(line);
    if (alone.test(hay)) {
      const below = lines[i + 1];
      if (below && !nextLabel.test(foldVi(below))) out.push(below);
      return;
    }
    const m = withColon.exec(hay);
    if (!m || !m[1]) return;
    let v = line.slice(line.length - m[1].length);
    const cut = nextLabel.exec(foldVi(v));
    if (cut) v = v.slice(0, cut.index);
    v = v.replace(/^[\s|,;•·\-–]+|[\s|,;•·\-–]+$/g, '');
    if (v) out.push(v);
  });
  return out;
}

const titleCase = (s: string) => s.toLocaleLowerCase('vi').replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase('vi'));
const tidyName = (s: string) => (s === s.toLocaleUpperCase('vi') || s === s.toLocaleLowerCase('vi') ? titleCase(s) : s);

function isSurname(word: string): boolean {
  const w = word.toLocaleLowerCase('vi');
  // chữ không dấu ("Nguyen") thì so không dấu; chữ có dấu phải đúng dấu ("Trưởng" không phải họ Trương)
  return SURNAMES.has(w) || (w === foldVi(w) && SURNAMES_PLAIN.has(w));
}

/** Dòng có dạng họ tên người Việt: 2–6 chữ, viết hoa đầu chữ, không chứa chữ của tiêu đề / chức danh. */
function nameShape(raw: string): string[] | null {
  const s = raw.replace(/^(?:mr|ms|mrs|anh|chị)\.?\s+/i, '').trim();
  if (!/^[\p{L}' ]+$/u.test(s)) return null;
  const w = s.split(' ').filter(Boolean);
  if (w.length < 2 || w.length > 6) return null;
  if (!w.every((x) => /^\p{Lu}/u.test(x))) return null;
  if (NOT_NAME.test(foldVi(s))) return null;
  return w;
}

function nameFromFile(fileName: string): string {
  // " - ", số, ngoặc, dấu phẩy ngăn tên với vị trí / ngày; "_" và "-" dính liền coi như khoảng trắng
  const parts = fileName.normalize('NFC').replace(/\.[a-z0-9]+$/i, '')
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .split(/\s[-–]+\s|\d+|[()[\],]+/u);
  for (const part of parts) {
    const words = part.split(/[^\p{L}]+/u).filter(Boolean);
    for (let i = 0; i < words.length; i++) {
      if (!isSurname(words[i])) continue;
      const take: string[] = [];
      for (const w of words.slice(i, i + 5)) {
        if (take.length && (NOT_NAME.test(foldVi(w)) || NOT_NAME.test(foldVi(`${take[take.length - 1]} ${w}`)))) break;
        take.push(w);
      }
      const name = take.join(' ');
      if (take.length >= 2 && !NOT_NAME.test(foldVi(name))) return titleCase(name);
    }
  }
  return '';
}

function findName(lines: string[], fileName: string): Guess {
  const file = foldVi(fileName.normalize('NFC')).replace(/[^a-z]/g, '');
  const inFile = (n: string) => file.includes(foldVi(n).replace(/[^a-z]/g, ''));

  for (const v of labelled(lines.slice(0, 80), LABEL_NAME)) {
    const w = nameShape(tidyName(v));
    if (w) return { value: w.join(' '), sure: isSurname(w[0]) || inFile(w.join(' ')) };
  }
  const found: string[] = [];
  for (const line of lines.slice(0, 40)) {
    const w = nameShape(line);
    if (w && isSurname(w[0])) found.push(tidyName(w.join(' ')));
  }
  const match = found.find(inFile);
  if (match) return { value: match, sure: true };
  const fromFile = nameFromFile(fileName);
  if (found.length) return { value: found[0], sure: false };
  if (fromFile) return { value: fromFile, sure: false };
  // thứ tự kiểu Tây: "An Nguyen", "Van A Nguyen"
  for (const line of lines.slice(0, 10)) {
    const w = nameShape(line);
    if (w && w.length <= 4 && isSurname(w[w.length - 1])) return { value: tidyName(w.join(' ')), sure: false };
  }
  return NONE;
}

const PHONE_RE = /(?<![\d\p{L}])(?:\(?\+?\s?84\)?|0)(?:[\s.\-()]{0,2}\d){9,10}(?!\d)/gu;
function phonesIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(PHONE_RE)) {
    // "+84 (0)912…" → bỏ số 0 thừa sau mã nước
    const raw = m[0].replace(/[^\d+]/g, '').replace(/^\+?840/, '0');
    const n = normalizeAndValidatePhone(raw);
    if (!n.error && /^[35789]/.test(n.normalized) && !out.includes(n.normalized)) out.push(n.normalized);
  }
  return out;
}

function findPhone(lines: string[]): Guess {
  const own = phonesIn(labelled(lines, LABEL_PHONE).join('\n'));
  if (own.length) return { value: own[0], sure: own.length === 1 };
  const all = phonesIn(lines.join('\n'));
  return all.length ? { value: all[0], sure: all.length === 1 } : NONE;
}

function findEmail(lines: string[]): Guess {
  const all = [...new Set([...lines.join('\n').matchAll(/[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi)].map((m) => m[0].toLowerCase()))];
  return all.length ? { value: all[0], sure: all.length === 1 } : NONE;
}

function birthIn(s: string, today: Date): string {
  const f = foldVi(s);
  const full = /(?<!\d)(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*((?:19|20)\d{2})(?!\d)/.exec(f)
    ?? /(?<!\d)(\d{1,2})\s*thang\s*(\d{1,2})\s*(?:nam|,)?\s*((?:19|20)\d{2})(?!\d)/.exec(f);
  const iso = /(?<!\d)((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(f);
  const year = /(?<!\d)((?:19|20)\d{2})(?!\d)/.exec(f);
  for (const v of [iso && `${iso[3]}/${iso[2]}/${iso[1]}`, full && `${full[1]}/${full[2]}/${full[3]}`, year?.[1]]) {
    const n = v ? normalizeBirth(v, today) : null;
    if (n?.value && !n.error) return n.value;
  }
  return '';
}

function findBirth(lines: string[], today: Date): Guess {
  for (const v of labelled(lines, LABEL_BIRTH)) {
    const b = birthIn(v, today);
    if (b) return { value: b, sure: true };
  }
  // "Sinh năm 1999", "Sinh ngày 15/08/1999" không có dấu hai chấm
  for (const l of lines) {
    const m = /(?<!\p{L})(?:sinh (?:ngay|nam)|ngay sinh|nam sinh|date of birth)\s+(.*)$/u.exec(foldVi(l));
    const b = m ? birthIn(m[1], today) : '';
    if (b) return { value: b, sure: true };
  }
  // một ngày đủ dd/mm/yyyy đứng riêng một dòng ở phần đầu CV, người đó từ 16 tuổi
  for (const l of lines.slice(0, 30)) {
    if (!/^\D{0,3}\d{1,2}\s*[/.\-]\s*\d{1,2}\s*[/.\-]\s*(?:19|20)\d{2}\D{0,2}$/.test(l)) continue;
    const b = birthIn(l, today);
    if (b && Number(b.slice(-4)) <= today.getFullYear() - 16) return { value: b, sure: false };
  }
  return NONE;
}

function genderOf(s: string): string {
  const v = foldVi(s).replace(/[^a-z ]/g, ' ').trim().split(/\s+/)[0];
  return v === 'nam' || v === 'male' ? 'Nam' : v === 'nu' || v === 'female' ? 'Nữ' : '';
}
function findGender(lines: string[]): Guess {
  for (const v of labelled(lines, LABEL_GENDER)) {
    const g = genderOf(v);
    if (g) return { value: g, sure: true };
  }
  for (const l of lines.slice(0, 40)) {
    if (/^[^\p{L}]*(?:nam|nữ|male|female)[^\p{L}]*$/iu.test(l)) return { value: genderOf(l), sure: true };
  }
  return NONE;
}

// Từ cao xuống thấp, giá trị đúng theo Drop-list "education_level".
const LEVELS: Array<[string, RegExp]> = [
  ['Tiến sĩ', /(?<!\p{L})(?:tien si|ph\.?d|doctorate)(?!\p{L})/u],
  ['Thạc sĩ', /(?<!\p{L})(?:thac si|mba|master(?:'?s)? (?:of|degree|in))(?!\p{L})/u],
  ['Đại học', /(?<!\p{L})(?:dai hoc|cu nhan|ky su|university|bachelor)(?!\p{L})/u],
  ['Cao đẳng', /(?<!\p{L})(?:cao dang|college)(?!\p{L})/u],
  ['Trung cấp', /(?<!\p{L})trung cap(?!\p{L})/u],
  ['THPT', /(?<![\p{L}\d])(?:thpt|trung hoc pho thong|high school|cap 3|12\/12)(?![\p{L}\d])/u],
];
const HEAD_EDU = /^[^\p{L}]*(?:trinh do hoc van|hoc van|qua trinh hoc tap|trinh do|bang cap|education)(?!\p{L}).{0,25}$/u;
const HEAD_OTHER = /^[^\p{L}]*(?:kinh nghiem|qua trinh lam viec|ky nang|muc tieu|so thich|chung chi|hoat dong|nguoi tham chieu|work experience|experience|skills?|objective|references?|certificat\w*|activities|interests)(?!\p{L}).{0,25}$/u;
const levelIn = (s: string) => LEVELS.find(([, re]) => re.test(s))?.[0] ?? '';

function findEducation(lines: string[]): Guess {
  const f = lines.map(foldVi);
  for (let i = 0; i < f.length; i++) {
    if (!HEAD_EDU.test(f[i]) && !/(?:trinh do|bang cap|hoc van)\s*[:：]/.test(f[i])) continue;
    const block = [f[i]];
    for (let j = i + 1; j < f.length && j <= i + 12 && !HEAD_OTHER.test(f[j]); j++) block.push(f[j]);
    const v = levelIn(block.join('\n'));
    if (v) return { value: v, sure: true };
  }
  // Ngoài mục học vấn thì "Đại học…" có thể là tên nơi làm việc
  const v = levelIn(f.join('\n'));
  return v ? { value: v, sure: false } : NONE;
}

function findAddress(lines: string[]): Guess {
  for (const v of labelled(lines, LABEL_ADDRESS)) {
    if (v.length >= 4 && v.length <= 200 && !v.includes('@') && /\p{L}/u.test(v)) return { value: v, sure: true };
  }
  for (const l of lines.slice(0, 30)) {
    const s = l.replace(/^[^\p{L}\d]+/u, '');
    if (s.length > 120 || s.includes('@') || !s.includes(',')) continue;
    if (/(?<!\p{L})(?:quan|huyen|phuong|xa|thi tran|tp\.?|thanh pho|tinh|district|ward|province|city|ha noi|ho chi minh|hcm|binh duong|dong nai)(?!\p{L})/u.test(foldVi(s))) {
      return { value: s, sure: false };
    }
  }
  return NONE;
}

export function parseCv(text: string, fileName = '', today: Date = new Date()): CvParsed {
  const lines = toLines(text);
  const g: Record<CvField, Guess> = {
    full_name: findName(lines, fileName),
    phone: findPhone(lines),
    email: findEmail(lines),
    gender: findGender(lines),
    birth: findBirth(lines, today),
    education_level: findEducation(lines),
    address: findAddress(lines),
  };
  return {
    values: Object.fromEntries(CV_FIELDS.map((k) => [k, g[k].value])) as Record<CvField, string>,
    unsure: CV_FIELDS.filter((k) => g[k].value && !g[k].sure),
  };
}

// ---------------- lô nhập ----------------

export const CV_EXT = ['.pdf', '.docx', '.doc', '.png', '.jpg', '.jpeg'];
export const CV_BATCH_MAX = 100;

/** Lọc file trong folder: bỏ file rác của Word / hệ điều hành và đuôi không phải CV, giữ tối đa `room` file. */
export function pickCvFiles<T extends { name: string }>(files: readonly T[], room = CV_BATCH_MAX): { accepted: T[]; skipped: number; over: number } {
  const ok = files.filter((f) => !/^(?:~\$|\.)/.test(f.name) && CV_EXT.includes((/\.[a-z0-9]+$/i.exec(f.name)?.[0] ?? '').toLowerCase()));
  return { accepted: ok.slice(0, room), skipped: files.length - ok.length, over: Math.max(0, ok.length - room) };
}

/** Các dòng có SĐT đã xuất hiện ở dòng phía trên trong cùng lô. */
export function repeatedPhones(rows: ReadonlyArray<{ id: number; phone: string }>): Set<number> {
  const seen = new Set<string>();
  const out = new Set<number>();
  for (const r of rows) {
    const p = normalizeAndValidatePhone(r.phone);
    if (!p.normalized || p.error) continue;
    if (seen.has(p.normalized)) out.add(r.id);
    seen.add(p.normalized);
  }
  return out;
}
