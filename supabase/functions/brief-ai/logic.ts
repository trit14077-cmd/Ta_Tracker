// Edge Function brief-ai (task 31) – phần thuần, test được bằng vitest.
import { CV_MAX_CHARS, NOTES_MAX_CHARS, type BriefAiSettings } from '../../../shared/briefAi.ts';

export interface ApiError { status: number; code: string; message: string }

/** Người gọi. Giống Actor của records-save (chép lại để gói deploy không kéo theo validation/fieldCatalog). */
export interface Actor { id: string; role: string; pic_code: string | null; managed_pics?: string[] }

/** = records-save canAccessPic (test brief-ai.test.ts đối chiếu): Admin mọi PIC; TA PIC mình + PIC được ủy quyền. */
export function canAccessPic(actor: Actor, pic: unknown): boolean {
  if (actor.role === 'admin') return true;
  const p = typeof pic === 'string' ? pic : '';
  return !!p && !!actor.pic_code && (p === actor.pic_code || (actor.managed_pics ?? []).includes(p));
}

export type BriefAiRequest =
  | { op: 'status' }
  | { op: 'write'; record_id: number; cv: string; notes: string; confirmed: true };

export function parseRequest(body: unknown): { ok: true; req: BriefAiRequest } | { ok: false; error: ApiError } {
  const bad = (message: string) => ({ ok: false as const, error: { status: 422, code: 'VALIDATION_FAILED', message } });
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('Thiếu nội dung yêu cầu.');
  const b = body as Record<string, unknown>;
  if (b.op === 'status') return { ok: true, req: { op: 'status' } };
  if (b.op !== 'write') return bad('Thao tác không hợp lệ.');
  const id = Number(b.record_id);
  if (!Number.isInteger(id) || id <= 0) return bad('Thiếu hồ sơ ứng viên.');
  const cv = typeof b.cv === 'string' ? b.cv.trim() : '';
  const notes = typeof b.notes === 'string' ? b.notes.trim() : '';
  if (cv.length < 50) return bad('CV quá ngắn hoặc không đọc được chữ.');
  if (cv.length > CV_MAX_CHARS) return bad(`CV quá dài (tối đa ${CV_MAX_CHARS.toLocaleString('vi-VN')} ký tự).`);
  if (notes.length > NOTES_MAX_CHARS) return bad(`Nhận xét quá dài (tối đa ${NOTES_MAX_CHARS.toLocaleString('vi-VN')} ký tự).`);
  if (b.confirmed !== true) return bad('Cần xác nhận đã kiểm tra, không còn thông tin cá nhân.');
  return { ok: true, req: { op: 'write', record_id: id, cv, notes, confirmed: true } };
}

export interface Usage { configured: boolean; enabled: boolean; limit: number; used: number; remaining: number }

export function usage(s: BriefAiSettings, configured: boolean, used: number): Usage {
  return { configured, enabled: s.enabled, limit: s.daily_limit, used, remaining: Math.max(0, s.daily_limit - used) };
}

/** Chặn trước khi gọi Gemini: chưa có khóa, Admin tắt, hết lượt. */
export function gate(u: Usage): ApiError | null {
  if (!u.configured) return { status: 503, code: 'AI_NOT_CONFIGURED', message: 'Chưa cài khóa Gemini cho hệ thống.' };
  if (!u.enabled) return { status: 403, code: 'AI_DISABLED', message: 'Admin đang tắt tính năng AI viết brief.' };
  if (u.remaining <= 0) return { status: 429, code: 'AI_DAILY_LIMIT', message: `Bạn đã dùng hết ${u.limit} lượt hôm nay. Mai dùng tiếp, hoặc dùng cách copy lời nhắc.` };
  return null;
}

export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export function geminiRequest(model: string, prompt: string) {
  return {
    url: `${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent`,
    body: {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
    },
  };
}

/** Lấy chữ từ phản hồi Gemini; rỗng = bị chặn / không có kết quả. */
export function geminiText(data: unknown): string {
  const c = (data as { candidates?: Array<{ content?: { parts?: Array<{ text?: unknown; thought?: unknown }> } }> })?.candidates?.[0];
  return (c?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text as string)
    .join('')
    .trim();
}

/** Mã lỗi HTTP của Gemini → thông báo cho TA (không lộ chi tiết khóa). */
export function geminiError(status: number): ApiError {
  if (status === 429) return { status: 429, code: 'AI_QUOTA', message: 'Gemini đang hết lượt miễn phí, thử lại sau ít phút hoặc dùng cách copy lời nhắc.' };
  if (status === 400 || status === 404) return { status: 502, code: 'AI_BAD_REQUEST', message: 'Gemini không nhận yêu cầu (có thể sai tên model). Báo Admin kiểm tra cài đặt.' };
  if (status === 401 || status === 403) return { status: 502, code: 'AI_KEY_INVALID', message: 'Khóa Gemini không hợp lệ. Báo Admin kiểm tra.' };
  return { status: 502, code: 'AI_UNAVAILABLE', message: 'Gemini đang lỗi, thử lại sau.' };
}
