// Tìm câu trả lời Google Form "THÔNG TIN NHÂN VIÊN" của 1 ứng viên trong sheet trả lời (Edge hr-form op:"response").
// Theo SĐT trước, không thấy thì theo CCCD (đã lưu ở HR Info). Chỉ còn dùng cho người đã nhận link Google Form cũ.
// Nhiều lần gửi => lấy lần MỚI NHẤT theo thời gian gửi (HR có xếp lại dòng trong sheet nên không dựa vào vị trí).
// Cột tìm theo chữ ở tiêu đề (mapHrFormHeaders), không theo vị trí. Không gọi mạng – test được bằng vitest.
import { mapHrFormHeaders, normalizeCccd, normalizeFormPhone } from '../../../shared/hrFormMap.ts';

export const LINK_DAYS = 14;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
/** Mã 256 bit trong link riêng của ứng viên. Database chỉ giữ SHA-256 của mã. */
export function newLinkToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function linkTokenHash(token: unknown): Promise<string> {
  const t = String(token ?? '');
  if (!TOKEN.test(t)) return '';
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
  return [...d].map((x) => x.toString(16).padStart(2, '0')).join('');
}
/** Trang form nằm cùng tên miền với app đang mở; origin lạ thì dùng tên miền chính. */
export function linkUrl(origin: string | null, allowed: string[], token: string): string {
  const base = origin && allowed.includes(origin) ? origin : allowed[0];
  return `${base}/nhan-su.html?k=${token}`;
}

export type LinkState = 'ok' | 'bad' | 'expired' | 'used';
export function linkError(state: string): { status: number; code: string; message: string } {
  if (state === 'used') return { status: 409, code: 'LINK_USED', message: 'Thông tin đã được gửi. Nếu cần sửa, vui lòng liên hệ chuyên viên tuyển dụng để nhận link mới.' };
  if (state === 'expired') return { status: 410, code: 'LINK_EXPIRED', message: 'Link đã hết hạn. Vui lòng liên hệ chuyên viên tuyển dụng để nhận link mới.' };
  return { status: 404, code: 'BAD_LINK', message: 'Link không đúng. Vui lòng kiểm tra lại hoặc liên hệ chuyên viên tuyển dụng.' };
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
  match_by?: 'phone' | 'cccd';
  count?: number;
  row?: number;
  submitted_at?: string;
  answers?: { header: string; value: string; key: string }[];
  mapped?: Record<string, string>;
}

export function findHrAnswer(values: unknown[][], phone: string, cccd: string): HrAnswer {
  const headers = (values[0] ?? []).map((h) => String(h ?? ''));
  const rows = values.slice(1).filter((r) => r.some((c) => String(c ?? '').trim() !== ''));
  const searched = { phone, cccd: Boolean(cccd) };
  if (!rows.length) return { found: false, reason: 'empty', searched };

  const map = mapHrFormHeaders(headers);
  const cell = (r: unknown[], key: string) => (map[key] === undefined ? '' : String(r[map[key]] ?? '').trim());

  let match_by: 'phone' | 'cccd' = 'phone';
  let hits = phone && map.phone !== undefined ? rows.filter((r) => normalizeFormPhone(cell(r, 'phone')) === phone) : [];
  if (!hits.length && cccd && map.id_number !== undefined) {
    match_by = 'cccd';
    hits = rows.filter((r) => normalizeCccd(cell(r, 'id_number')) === cccd);
  }
  if (!hits.length) return { found: false, reason: 'no_match', searched };

  const last = hits.reduce((a, b) => (sentTime(cell(b, 'submitted_at')) >= sentTime(cell(a, 'submitted_at')) ? b : a));
  const keyOf: Record<number, string> = {};
  for (const [k, i] of Object.entries(map)) keyOf[i] = k;
  const mapped: Record<string, string> = {};
  for (const k of Object.keys(map)) if (k !== 'submitted_at' && cell(last, k)) mapped[k] = cell(last, k);
  return {
    found: true, match_by, count: hits.length, row: values.indexOf(last) + 1, submitted_at: cell(last, 'submitted_at'), searched,
    answers: headers.map((h, i) => ({ header: h, value: String(last[i] ?? '').trim(), key: keyOf[i] ?? '' })).filter((a) => a.header.trim()),
    mapped,
  };
}
