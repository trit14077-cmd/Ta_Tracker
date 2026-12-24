// Edge Function hr-form (M6-4, API_SPEC §4.7, D-08a) – Google Form "THÔNG TIN NHÂN VIÊN" của công ty (HrForm.gs).
//   {op:"link", record_id}     : tạo link form RIÊNG của ứng viên trên web (0107), trả link và danh sách các lần gửi.
//   Công khai, không đăng nhập (chỉ khóa anon của trang), xác thực bằng mã trong link:
//   {op:"open", token}         : trả họ tên nếu link còn dùng được. KHÔNG trả thông tin đã lưu.
//   {op:"submit", token, data, consent} : kiểm như TA nhập đủ rồi ghi thẳng vào Thông tin nhân sự; mỗi link gửi một lần.
//   {op:"response", record_id} : Google Form cũ: tra câu trả lời theo SĐT rồi CCCD (HR Info), lấy lần gửi mới nhất.
//   {op:"status", record_id}   : như response nhưng chỉ trả đã gửi chưa + lúc nào (cho thanh xanh trong hồ sơ).
//                                Đọc sheet bằng OAuth Gmail của hệ thống (secret GOOGLE_OAUTH_*, chung với Drive – M7-1);
//                                sheet + tab lấy ở app_settings.hr_form (Admin cấu hình), mặc định như hệ cũ.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { BODY_MAX_JSON, BodyTooLarge, corsHeaders, readJsonLimited, TOO_LARGE_MESSAGE } from '../admin-users/logic.ts';
import { hrEligible, validateHrInfo } from '../../../shared/hrInfoRules.ts';
import { HR_SHEET_DEFAULT_ID, HR_SHEET_DEFAULT_TAB } from '../../../shared/hrFormMap.ts';
import { googleConfigured, readSheet, SheetAccessError } from '../files/drive.ts';
import { findHrAnswer, LINK_DAYS, linkError, linkTokenHash, linkUrl, newLinkToken } from './logic.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean);
const db = createClient(URL_, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

interface ApiError { status: number; code: string; message: string; fields?: Record<string, string> }

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('Origin'), ALLOWED);
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  const fail = (e: ApiError) => json(e.status, { error: { code: e.code, message: e.message, ...(e.fields ? { fields: e.fields } : {}) } });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail({ status: 405, code: 'METHOD_NOT_ALLOWED', message: 'Chỉ nhận POST.' });

  let body: Record<string, unknown>;
  try {
    body = await readJsonLimited(req, BODY_MAX_JSON) as typeof body;
  } catch (e) {
    if (e instanceof BodyTooLarge) return fail({ status: 413, code: 'PAYLOAD_TOO_LARGE', message: TOO_LARGE_MESSAGE });
    return fail({ status: 400, code: 'BAD_JSON', message: 'Nội dung không phải JSON.' });
  }

  if (body?.op === 'open' || body?.op === 'submit') {
    try {
      const hash = await linkTokenHash(body.token);
      if (!hash) return fail(linkError('bad'));
      const { data: open, error } = await db.rpc('hr_link_open', { p_token_hash: hash });
      if (error) throw new Error(error.message);
      const link = open as { state: string; full_name?: string; record?: Record<string, unknown> };
      if (link.state !== 'ok') return fail(linkError(link.state));
      if (!hrEligible(link.record ?? {})) return fail(linkError('bad'));
      if (body.op === 'open') return json(200, { full_name: link.full_name ?? '' });

      if (body.consent !== true) return fail({ status: 422, code: 'VALIDATION_FAILED', message: 'Vui lòng đồng ý cho sử dụng thông tin trước khi gửi.' });
      const input = body.data && typeof body.data === 'object' && !Array.isArray(body.data) ? body.data as Record<string, unknown> : {};
      const v = validateHrInfo(input, 'submit');
      if (Object.keys(v.errors).length) return fail({ status: 422, code: 'VALIDATION_FAILED', message: 'Một số thông tin chưa đúng. Vui lòng kiểm tra lại các ô báo đỏ.', fields: v.errors });
      const { data: state, error: subErr } = await db.rpc('hr_link_submit', { p_token_hash: hash, p_data: v.clean, p_id_number: v.clean.id_number });
      if (subErr) throw new Error(subErr.message);
      if (state !== 'ok') return fail(linkError(String(state)));
      return json(200, { received: true });
    } catch (e) {
      console.error('hr-form link', (e as Error).message);
      return fail({ status: 503, code: 'BUSY', message: 'Hệ thống đang bận. Vui lòng thử lại sau vài giây.' });
    }
  }

  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: who } = await db.auth.getUser(jwt);
  if (!who?.user) return fail({ status: 401, code: 'UNAUTHORIZED', message: 'Phiên đăng nhập không hợp lệ.' });
  const { data: prof } = await db.from('profiles').select('id, username, role, pic_code, active').eq('id', who.user.id).maybeSingle();
  if (!prof || !prof.active) return fail({ status: 403, code: 'FORBIDDEN', message: 'Tài khoản đã bị khóa hoặc chưa được cấp quyền.' });

  const id = Number(body?.record_id);
  if (!Number.isInteger(id) || id <= 0) return fail({ status: 422, code: 'VALIDATION_FAILED', message: 'Thiếu hoặc sai record_id.' });

  try {
    const { data: row } = await db.from('recruitment_records').select('id, candidate_code, pic, phone, r1_status, r1_date, r2_status, r2_date, ob_status, ob_date').eq('id', id).maybeSingle();
    const { data: dg } = prof.role === 'pic' && prof.pic_code
      ? await db.from('pic_delegations').select('managed_pic').eq('manager_pic', prof.pic_code)
      : { data: [] as { managed_pic: string }[] };
    const mine = new Set([prof.pic_code, ...(dg ?? []).map((d) => d.managed_pic)]);
    const canSee = row && (prof.role === 'admin' || (!!row.pic && mine.has(row.pic)));
    if (!canSee) return fail({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy hồ sơ ứng viên.' });

    const sends = async () => {
      const { data } = await db.from('hr_form_sends').select('id, sent_by, sent_at').eq('record_id', id).order('sent_at');
      const ids = [...new Set((data ?? []).map((s) => s.sent_by).filter(Boolean))];
      const { data: users } = ids.length ? await db.from('profiles').select('id, username').in('id', ids) : { data: [] };
      const name = new Map((users ?? []).map((u) => [u.id, u.username]));
      return (data ?? []).map((s) => ({
        id: String(s.id), candidate_id: String(id), candidate_code: row.candidate_code, pic: row.pic ?? '', phone: row.phone ?? '',
        sent_by: name.get(s.sent_by) ?? '', sent_at: s.sent_at,
      }));
    };

    if (body.op === 'link') {
      if (!hrEligible(row as Record<string, unknown>)) return fail({ status: 400, code: 'NOT_ELIGIBLE', message: 'Chỉ gửi form thông tin nhân viên cho ứng viên đã đạt vòng 2.' });
      const token = newLinkToken();
      const { error } = await db.rpc('hr_link_create', { p_actor: prof.id, p_id: id, p_token_hash: await linkTokenHash(token), p_days: LINK_DAYS });
      if (error?.message === 'LOCKED') return fail({ status: 409, code: 'LOCKED', message: 'Thông tin nhân sự đã được xác nhận. Hãy mở lại trước khi gửi link.' });
      if (error) throw new Error(error.message);
      return json(200, { url: linkUrl(req.headers.get('Origin'), ALLOWED, token), personal: true, days: LINK_DAYS, sends: await sends() });
    }
    if (body.op === 'response' || body.op === 'status') {
      if (!googleConfigured()) {
        return fail({ status: 503, code: 'HR_SHEET_NOT_CONFIGURED', message: 'Chưa cấu hình tài khoản Google để đọc sheet trả lời của form.' });
      }
      const { data: cfg } = await db.from('app_settings').select('value').eq('key', 'hr_form').maybeSingle();
      const v = (cfg?.value ?? {}) as { sheet_id?: string; sheet_tab?: string };
      const { data: hr } = await db.from('hr_info').select('id_number').eq('record_id', id).maybeSingle();
      let values: unknown[][];
      try {
        values = await readSheet(String(v.sheet_id || HR_SHEET_DEFAULT_ID), String(v.sheet_tab || HR_SHEET_DEFAULT_TAB));
      } catch (e) {
        if (e instanceof SheetAccessError) {
          return fail({ status: 409, code: 'HR_SHEET_NO_ACCESS', message: 'Không mở được sheet trả lời. Hãy chia sẻ sheet (quyền xem) cho tài khoản Google của hệ thống và kiểm tra tên tab trong cấu hình form HR.' });
        }
        throw e;
      }
      const ans = findHrAnswer(values, String(row.phone ?? ''), String(hr?.id_number ?? ''));
      if (body.op === 'status') return json(200, { found: ans.found, submitted_at: ans.submitted_at ?? '' });
      return json(200, { ...ans, sends: await sends() });
    }
    return fail({ status: 422, code: 'INVALID_OP', message: 'op phải là link, response hoặc status.' });
  } catch (e) {
    console.error('hr-form', (e as Error).message);
    return fail({ status: 500, code: 'SERVER_ERROR', message: 'Lỗi máy chủ. Vui lòng thử lại.' });
  }
});
