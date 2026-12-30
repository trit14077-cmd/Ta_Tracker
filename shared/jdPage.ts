// Trang tuyển dụng theo JD (migration 0134): kiểu dữ liệu và phần đọc JD theo tiêu đề mục (không dùng AI, không gửi file đi đâu).

/** Nội dung ứng viên thấy. */
export interface JdContent {
  title: string; position: string; place: string; pay: string;
  /** Mỗi dòng một ý. */
  descr: string; req: string; ben: string;
  /** data:image/jpeg;base64,... hoặc '' (dùng ảnh có sẵn). */
  cover: string; photo: string;
}
export type JdStatus = 'draft' | 'published' | 'removed';
export interface JdRow {
  id: number; code: string; pic: string; title: string; position: string; place: string; status: JdStatus;
  updated_at: string; published_at: string | null; position_ok: boolean; can_edit: boolean;
}
export const EMPTY_JD: JdContent = { title: '', position: '', place: '', pay: '', descr: '', req: '', ben: '', cover: '', photo: '' };
/** Giới hạn chữ, giống check của bảng jd_pages. */
export const JD_MAX = { title: 150, place: 200, pay: 150, section: 6000, image: 700_000 } as const;
export const JD_CODE_RE = /^[a-f0-9]{16}$/;

const BULLET = /^(?:[-–—•*+●▪■◦‣✓✔➢➤\uf0b7\uf0a7\uf0fc\uf076]|o(?=\s))\s*/u;
const NUMBER = /^(?:\d{1,2}(?:\.\d{1,2})*|[IVX]{1,4}|[A-Ha-h])[.)/]\s*/;
export const jdLines = (text: string): string[] =>
  text.split('\n').map((l) => l.trim().replace(BULLET, '').replace(/^\d{1,2}[.)]\s+/, '').trim()).filter(Boolean);

type Text = 'title' | 'place' | 'pay';
type Section = 'descr' | 'req' | 'ben';
const FIELDS: [Text, RegExp][] = [
  ['title', /^(?:vị trí(?: tuyển dụng| công việc| ứng tuyển)?|chức danh(?: công việc)?|job title|position)$/i],
  ['place', /^(?:địa điểm(?: làm việc)?|nơi làm việc|(?:work(?:ing)? )?location)$/i],
  ['pay', /^(?:mức lương|lương|thu nhập|salary)$/i],
];
const HEADS: [Section | null, RegExp][] = [
  ['descr', /^(?:mô tả|nhiệm vụ|trách nhiệm|công việc chính|job description|(?:key |main )?responsibilit|(?:key |main )?duties)/i],
  ['req', /^(?:yêu cầu|tiêu chuẩn|(?:job )?requirement|qualification)/i],
  ['ben', /^(?:quyền lợi|phúc lợi|chế độ|đãi ngộ|benefit)/i],
  // mục không đưa lên trang cho ứng viên
  [null, /^(?:liên hệ|cách thức|cách ứng tuyển|nộp hồ sơ|hồ sơ|thông tin|quan hệ|phê duyệt|mục đích|contact|approv|internal|nội bộ)/i],
];

/** Đọc chữ của JD thành các mục. Mục nào không thấy thì để trống cho TA điền. */
export function parseJd(text: string): Pick<JdContent, Text | Section> {
  const out: Record<Text, string> = { title: '', place: '', pay: '' };
  const sec: Record<Section, string[]> = { descr: [], req: [], ben: [] };
  let cur: Section | null = null;
  let waiting: Text | null = null; // JD dạng bảng: nhãn một ô, giá trị ở ô sau
  let bulleted = false;
  let heading = ''; // dòng tên file "MÔ TẢ CÔNG VIỆC: NHÂN VIÊN KHO": là tên vị trí, không phải một ý
  for (const raw0 of text.normalize('NFC').split('\n')) {
    const raw = raw0.replace(/\s+/g, ' ').trim();
    if (!raw) continue;
    const isBullet = BULLET.test(raw);
    const line = raw.replace(BULLET, '').trim();
    if (!line) continue;
    const bare = line.replace(NUMBER, '');
    const colon = bare.search(/[:：]/);
    const label = (colon >= 0 ? bare.slice(0, colon) : bare).trim();
    const rest = colon >= 0 ? bare.slice(colon + 1).trim() : '';

    const field = FIELDS.find(([k, re]) => !out[k] && re.test(label));
    if (field) {
      if (rest) { out[field[0]] = rest; waiting = null; } else waiting = field[0];
      continue;
    }
    const head = !isBullet && label.length <= 50 && (colon >= 0 || !/[.;,]$/.test(label)) ? HEADS.find(([, re]) => re.test(label)) : undefined;
    // "Chế độ ăn ca", "Yêu cầu nhân viên ..." viết thường trong mục là một ý, không phải tiêu đề mới: chỉ nhận khi có dấu ":" hoặc ngắn.
    if (head && (colon >= 0 || label.split(' ').length <= 6)) {
      const first = !cur && !sec.descr.length && !sec.req.length;
      cur = head[0]; waiting = null; bulleted = false;
      if (first && cur === 'descr' && rest && rest === rest.toUpperCase()) { heading = rest; continue; }
      if (cur && rest) sec[cur].push(rest);
      continue;
    }
    if (waiting) { out[waiting] = line; waiting = null; continue; }
    if (!cur) continue;
    const list = sec[cur];
    // PDF ngắt dòng giữa câu: dòng không có dấu đầu dòng, bắt đầu bằng chữ thường thì nối vào ý trước.
    if (list.length && !isBullet && (bulleted || !/[.;:]$/.test(list[list.length - 1])) && /^\p{Ll}/u.test(line)) list[list.length - 1] += ` ${line}`;
    else list.push(line);
    if (isBullet) bulleted = true;
  }
  const cut = (s: string, n: number) => s.slice(0, n);
  return {
    title: cut(out.title || heading, JD_MAX.title), place: cut(out.place, JD_MAX.place), pay: cut(out.pay, JD_MAX.pay),
    descr: cut(sec.descr.join('\n'), JD_MAX.section), req: cut(sec.req.join('\n'), JD_MAX.section), ben: cut(sec.ben.join('\n'), JD_MAX.section),
  };
}

const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
/** Vị trí Drop-list ứng với tiêu đề JD: trùng tên, không thì tên dài nhất nằm trong tiêu đề; không chắc thì ''. */
export function matchPosition(title: string, positions: string[]): string {
  const t = norm(title);
  if (!t) return '';
  return positions.find((p) => norm(p) === t)
    ?? positions.filter((p) => norm(p).length >= 5 && ` ${t.replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${norm(p).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `)).sort((a, b) => b.length - a.length)[0]
    ?? '';
}
