// Tìm câu trả lời Google Form "THÔNG TIN NHÂN VIÊN" của 1 ứng viên trong sheet trả lời (Edge hr-form op:"response").
// Theo mã hồ sơ trong link riêng trước (gõ sai SĐT vẫn đúng người), rồi SĐT, rồi CCCD (đã lưu ở HR Info).
// Nhiều lần gửi => lấy lần MỚI NHẤT theo thời gian gửi (HR có xếp lại dòng trong sheet nên không dựa vào vị trí).
// Cột tìm theo chữ ở tiêu đề (mapHrFormHeaders), không theo vị trí. Không gọi mạng – test được bằng vitest.
import { mapHrFormHeaders, normalizeCccd, normalizeFormPhone } from '../../../shared/hrFormMap.ts';

/** Mã trong link riêng: HS<id hồ sơ>-<6 ký tự kiểm tra>. Không đoán được mã của người khác từ mã của mình. */
export async function hrFormCode(recordId: number, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`hr-form:${recordId}`)));
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return `HS${recordId}-${[...sig.slice(0, 6)].map((b) => abc[b % 32]).join('')}`;
}
const cleanCode = (v: string) => v.replace(/\s+/g, '').toUpperCase();
const codeOwner = (v: string) => /^HS(\d+)-[A-Z0-9]{6}$/.exec(cleanCode(v))?.[1] ?? '';

/** Số entry của câu hỏi "Mã hồ sơ" trong HTML công khai của Google Form; '' nếu form chưa có câu này. */
export function findCodeEntry(html: string): string {
  const m = /FB_PUBLIC_LOAD_DATA_ = ([\s\S]*?);<\/script>/.exec(html);
  if (!m) return '';
  try {
    const items = (JSON.parse(m[1]) as any)?.[1]?.[1] ?? []; // eslint-disable-line @typescript-eslint/no-explicit-any -- cấu trúc của Google, không có kiểu
    for (const q of items) {
      if (String(q?.[1] ?? '').normalize('NFC').toLowerCase().includes('mã hồ sơ') && q?.[4]?.[0]?.[0]) return String(q[4][0][0]);
    }
  } catch { /* Google đổi cấu trúc trang: dùng link chung */ }
  return '';
}

export function personalFormUrl(formUrl: string, entry: string, code: string): string {
  const u = new URL(formUrl);
  u.searchParams.set('usp', 'pp_url');
  u.searchParams.set(`entry.${entry}`, code);
  return u.toString();
}

/** "24/12/2026 9:55:33" -> số để so sánh; không đọc được thì 0. */
function sentTime(v: string): number {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(v);
  return m ? Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)) : 0;
}

export interface HrAnswer {
  found: boolean;
  reason?: 'empty' | 'no_match';
  searched?: { phone: string; cccd: boolean };
  match_by?: 'code' | 'phone' | 'cccd';
  /** Khớp theo mã nhưng SĐT gõ trong form khác SĐT hồ sơ. */
  phone_differs?: boolean;
  count?: number;
  row?: number;
  submitted_at?: string;
  answers?: { header: string; value: string; key: string }[];
  mapped?: Record<string, string>;
}

export function findHrAnswer(values: unknown[][], phone: string, cccd: string, code = ''): HrAnswer {
  const headers = (values[0] ?? []).map((h) => String(h ?? ''));
  const rows = values.slice(1).filter((r) => r.some((c) => String(c ?? '').trim() !== ''));
  const searched = { phone, cccd: Boolean(cccd) };
  if (!rows.length) return { found: false, reason: 'empty', searched };

  const map = mapHrFormHeaders(headers);
  const cell = (r: unknown[], key: string) => (map[key] === undefined ? '' : String(r[map[key]] ?? '').trim());

  let match_by: 'code' | 'phone' | 'cccd' = 'code';
  let hits = code ? rows.filter((r) => cleanCode(cell(r, 'record_code')) === code) : [];
  // Câu trả lời mang mã của hồ sơ khác thì không ghép theo SĐT/CCCD vào hồ sơ này.
  const mine = codeOwner(code);
  const free = rows.filter((r) => { const o = codeOwner(cell(r, 'record_code')); return !o || !mine || o === mine; });
  if (!hits.length) {
    match_by = 'phone';
    hits = phone && map.phone !== undefined ? free.filter((r) => normalizeFormPhone(cell(r, 'phone')) === phone) : [];
  }
  if (!hits.length && cccd && map.id_number !== undefined) {
    match_by = 'cccd';
    hits = free.filter((r) => normalizeCccd(cell(r, 'id_number')) === cccd);
  }
  if (!hits.length) return { found: false, reason: 'no_match', searched };

  const last = hits.reduce((a, b) => (sentTime(cell(b, 'submitted_at')) >= sentTime(cell(a, 'submitted_at')) ? b : a));
  const keyOf: Record<number, string> = {};
  for (const [k, i] of Object.entries(map)) keyOf[i] = k;
  const mapped: Record<string, string> = {};
  for (const k of Object.keys(map)) if (k !== 'submitted_at' && k !== 'record_code' && cell(last, k)) mapped[k] = cell(last, k);
  return {
    found: true, match_by, count: hits.length, row: values.indexOf(last) + 1, submitted_at: cell(last, 'submitted_at'), searched,
    phone_differs: match_by === 'code' && !!phone && normalizeFormPhone(cell(last, 'phone')) !== phone,
    answers: headers.map((h, i) => ({ header: h, value: String(last[i] ?? '').trim(), key: keyOf[i] ?? '' })).filter((a) => a.header.trim()),
    mapped,
  };
}
