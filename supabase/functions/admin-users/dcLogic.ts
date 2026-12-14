// Kiểm tra yêu cầu quản lý tài khoản xem DC Hub (0081). Hàm thuần để test bằng Vitest.
import { PASSWORD_MIN, type ApiError } from './logic.ts';

export type DcRequest =
  | { op: 'dc_create'; hub_id: number; username: string; temp_password: string }
  | { op: 'dc_reset_password'; id: string; temp_password: string }
  | { op: 'dc_set_active'; id: string; active: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const obj = (b: unknown) => (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;

export const isDcOp = (body: unknown): boolean => String(obj(body).op ?? '').startsWith('dc_');

export function parseDcRequest(body: unknown): { ok: true; req: DcRequest } | { ok: false; error: ApiError } {
  const b = obj(body);
  const bad = (message: string) => ({ ok: false as const, error: { status: 422, code: 'VALIDATION_FAILED', message } });
  const pw = typeof b.temp_password === 'string' ? b.temp_password : '';
  const id = typeof b.id === 'string' && UUID.test(b.id) ? b.id : '';
  const shortPw = `Mật khẩu cần ${PASSWORD_MIN}–72 ký tự.`;
  const pwOk = pw.length >= PASSWORD_MIN && pw.length <= 72;
  if (b.op === 'dc_create') {
    const username = typeof b.username === 'string' ? b.username.trim().toLowerCase() : '';
    const hub = Number(b.hub_id);
    if (!Number.isInteger(hub) || hub <= 0) return bad('Chưa chọn DC.');
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) return bad('Tên đăng nhập 3–40 ký tự, chỉ gồm chữ không dấu, số và . _ -');
    if (!pwOk) return bad(shortPw);
    return { ok: true, req: { op: 'dc_create', hub_id: hub, username, temp_password: pw } };
  }
  if (!id) return bad('Thiếu tài khoản.');
  if (b.op === 'dc_reset_password') return pwOk ? { ok: true, req: { op: 'dc_reset_password', id, temp_password: pw } } : bad(shortPw);
  if (b.op === 'dc_set_active' && typeof b.active === 'boolean') return { ok: true, req: { op: 'dc_set_active', id, active: b.active } };
  return bad('Yêu cầu không hợp lệ.');
}
