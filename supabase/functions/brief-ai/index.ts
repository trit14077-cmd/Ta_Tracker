// Edge Function brief-ai (task 31): Gemini viết 2 dòng kinh nghiệm của brief ứng viên từ CV đã che thông tin cá nhân.
//   {op:"status"}                                        -> {configured, enabled, limit, used, remaining}
//   {op:"write", record_id, cv, notes, confirmed:true}   -> {text, usage}
// - cv: chữ CV TA đã xem và che ở trình duyệt. Server che LẠI một lần nữa (giá trị trong hồ sơ + mẫu chung) cho chắc.
// - Lời nhắc dựng ở server từ đoạn mẫu trong app_settings 'brief_ai' (TA không sửa được mẫu).
// - Lượt: brief_ai_logs theo ngày giờ VN; mỗi lần gọi Gemini (kể cả lỗi) tính 1 lượt. Không lưu nội dung gửi / nhận.
// Biến môi trường: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ALLOWED_ORIGINS, GEMINI_API_KEY (secret; thiếu => nút AI ẩn).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { BODY_MAX_JSON, BodyTooLarge, corsHeaders, readJsonLimited, TOO_LARGE_MESSAGE } from '../admin-users/logic.ts';
import { canAccessPic, type Actor } from '../records-save/logic.ts';
import { briefCvPrompt, cleanAiOutput, normalizeBriefAi, redactCv, vnDay } from '../../../shared/briefAi.ts';
import { gate, geminiError, geminiRequest, geminiText, parseRequest, usage, type ApiError } from './logic.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const GEMINI_KEY = (Deno.env.get('GEMINI_API_KEY') ?? '').trim();
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean);
const db = createClient(URL_, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('Origin'), ALLOWED);
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  const fail = (e: ApiError) => json(e.status, { error: { code: e.code, message: e.message } });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail({ status: 405, code: 'METHOD_NOT_ALLOWED', message: 'Chỉ nhận POST.' });

  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: who } = await db.auth.getUser(jwt);
  if (!who?.user) return fail({ status: 401, code: 'UNAUTHORIZED', message: 'Phiên đăng nhập không hợp lệ.' });
  const { data: prof } = await db.from('profiles').select('id, username, role, pic_code, active').eq('id', who.user.id).maybeSingle();
  if (!prof || !prof.active) return fail({ status: 403, code: 'FORBIDDEN', message: 'Tài khoản đã bị khóa hoặc chưa được cấp quyền.' });

  let body: unknown;
  try {
    body = await readJsonLimited(req, BODY_MAX_JSON);
  } catch (e) {
    if (e instanceof BodyTooLarge) return fail({ status: 413, code: 'PAYLOAD_TOO_LARGE', message: TOO_LARGE_MESSAGE });
    return fail({ status: 400, code: 'BAD_JSON', message: 'Nội dung yêu cầu không hợp lệ.' });
  }
  const parsed = parseRequest(body);
  if (!parsed.ok) return fail(parsed.error);

  try {
    const { data: st } = await db.from('app_settings').select('value').eq('key', 'brief_ai').maybeSingle();
    const settings = normalizeBriefAi(st?.value);
    const day = vnDay();
    const { count } = await db.from('brief_ai_logs').select('id', { count: 'exact', head: true }).eq('actor_id', prof.id).eq('day', day);
    const u = usage(settings, Boolean(GEMINI_KEY), count ?? 0);
    if (parsed.req.op === 'status') return json(200, u);

    const blocked = gate(u);
    if (blocked) return json(blocked.status, { error: { code: blocked.code, message: blocked.message }, usage: u });

    // quyền hồ sơ như records-save (Admin, PIC của hồ sơ, hoặc quản lý được ủy quyền)
    const actor: Actor = { id: prof.id, role: prof.role, pic_code: prof.pic_code };
    if (prof.role === 'pic' && prof.pic_code) {
      const { data: dg } = await db.from('pic_delegations').select('managed_pic').eq('manager_pic', prof.pic_code);
      actor.managed_pics = (dg ?? []).map((d) => d.managed_pic as string);
    }
    const { data: rec } = await db
      .from('recruitment_records')
      .select('id, pic, position, full_name, phone, email, id_card, birth, address')
      .eq('id', parsed.req.record_id)
      .maybeSingle();
    if (!rec || !canAccessPic(actor, rec.pic)) return fail({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy hồ sơ ứng viên.' });

    // che lại lần nữa ở server (phòng TA sửa tay làm lộ lại)
    const cv = redactCv(parsed.req.cv, {
      fullName: String(rec.full_name ?? ''), phone: String(rec.phone ?? ''), email: String(rec.email ?? ''),
      idCard: String(rec.id_card ?? ''), birth: String(rec.birth ?? ''), address: String(rec.address ?? ''),
    }).text;
    const notes = redactCv(parsed.req.notes, { fullName: String(rec.full_name ?? ''), phone: String(rec.phone ?? '') }).text;
    const prompt = briefCvPrompt({ template: settings.template, position: String(rec.position ?? ''), cv, notes });

    const { data: log } = await db
      .from('brief_ai_logs')
      .insert({ day, actor_id: prof.id, actor_username: prof.username ?? '', record_id: rec.id, model: settings.model, chars_sent: prompt.length })
      .select('id')
      .single();
    const after = { ...u, used: u.used + 1, remaining: Math.max(0, u.remaining - 1) };
    const finish = (ok: boolean, code = '') => (log ? db.from('brief_ai_logs').update({ ok, error_code: code }).eq('id', log.id) : Promise.resolve());

    const g = geminiRequest(settings.model, prompt);
    let res: Response;
    try {
      res = await fetch(g.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
        body: JSON.stringify(g.body),
        signal: AbortSignal.timeout(45_000),
      });
    } catch (e) {
      console.error('brief-ai fetch', (e as Error).message);
      await finish(false, 'AI_UNAVAILABLE');
      return json(502, { error: { code: 'AI_UNAVAILABLE', message: 'Không kết nối được Gemini, thử lại sau.' }, usage: after });
    }
    if (!res.ok) {
      const e = geminiError(res.status);
      console.error('brief-ai gemini', res.status, (await res.text().catch(() => '')).slice(0, 300));
      await finish(false, e.code);
      return json(e.status, { error: { code: e.code, message: e.message }, usage: after });
    }
    const text = cleanAiOutput(geminiText(await res.json().catch(() => null)));
    if (!text) {
      await finish(false, 'AI_EMPTY');
      return json(502, { error: { code: 'AI_EMPTY', message: 'Gemini không trả về nội dung, thử lại hoặc viết tay.' }, usage: after });
    }
    await finish(true);
    return json(200, { text, usage: after });
  } catch (e) {
    console.error('brief-ai', (e as Error).message);
    return fail({ status: 500, code: 'SERVER_ERROR', message: 'Lỗi máy chủ. Vui lòng thử lại.' });
  }
});
