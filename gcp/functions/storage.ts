// Thay Supabase Storage: lưu file trên ổ đĩa VM (volume STORAGE_DIR). Quyền kiểm bằng RPC public.storage_can (JWT người dùng).
// Giao diện cho frontend (xem frontend/src/lib/fileStorage.ts):
//   PUT    /functions/v1/storage/object/<bucket>/<path>          (Bearer user)  tải lên, không ghi đè (409 nếu đã có)
//   DELETE /functions/v1/storage/object/<bucket>/<path>          (Bearer user)  xóa
//   POST   /functions/v1/storage/sign {bucket,path,expires,download} (Bearer user) → {signedUrl}
//   GET    /functions/v1/storage/object/<bucket>/<path>?token=…  (không cần Bearer, token ký HMAC, hết hạn)
import { join, normalize, dirname } from 'node:path';
import { mkdir, rename, rm, stat } from 'node:fs/promises';

const ROOT = Deno.env.get('STORAGE_DIR') ?? '/data/storage';
const API = (Deno.env.get('API_EXTERNAL_URL') ?? '').replace(/\/$/, '');
const REST = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const ANON = Deno.env.get('ANON_KEY') ?? '';
const SECRET = Deno.env.get('JWT_SECRET')!;
const ORIGIN = Deno.env.get('ALLOWED_ORIGINS') ?? '';

const OFFICE = [
  'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv', 'text/plain', 'image/png', 'image/jpeg',
];
const BUCKETS: Record<string, { max: number; mime: string[] }> = {
  'interview-flow': { max: 10485760, mime: [...OFFICE, 'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'] },
  'ctv-docs': { max: 10485760, mime: OFFICE },
};

const cors = { 'access-control-allow-origin': ORIGIN, 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-upsert', 'access-control-allow-methods': 'GET, PUT, POST, DELETE, OPTIONS', vary: 'Origin' };
const json = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'content-type': 'application/json' } });
const err = (s: number, code: string, message: string) => json(s, { error: { code, message } });

const enc = new TextEncoder();
const hmacKey = await crypto.subtle.importKey('raw', enc.encode('storage:' + SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
async function signToken(p: { b: string; p: string; e: number; d?: string }) {
  const body = b64(enc.encode(JSON.stringify(p)));
  return `${body}.${b64(new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, enc.encode(body))))}`;
}
async function readToken(t: string): Promise<{ b: string; p: string; e: number; d?: string } | null> {
  const [body, sig] = t.split('.');
  if (!body || !sig) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', hmacKey, unb64(sig), enc.encode(body)))) return null;
    const p = JSON.parse(new TextDecoder().decode(unb64(body)));
    return p.e * 1000 > Date.now() ? p : null;
  } catch { return null; }
}

/** Đường dẫn an toàn dưới ROOT, hoặc null nếu có dấu hiệu thoát thư mục. */
function safePath(bucket: string, name: string): string | null {
  if (!BUCKETS[bucket] || !name || name.includes('\0') || name.includes('\\') || name.startsWith('/')) return null;
  if (name.split('/').some((s) => s === '' || s === '.' || s === '..')) return null;
  const full = normalize(join(ROOT, bucket, name));
  return full.startsWith(join(ROOT, bucket) + '/') ? full : null;
}

async function can(req: Request, bucket: string, name: string, op: 'select' | 'insert' | 'delete'): Promise<boolean> {
  const r = await fetch(`${REST}/rest/v1/rpc/storage_can`, {
    method: 'POST',
    headers: { apikey: ANON, authorization: req.headers.get('authorization') ?? '', 'content-type': 'application/json' },
    body: JSON.stringify({ p_bucket: bucket, p_name: name, p_op: op }),
  });
  return r.ok && (await r.json()) === true;
}

export async function handleStorage(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const url = new URL(req.url);
  const rest = url.pathname.replace(/^\/functions\/v1\/storage/, '');
  const dec = (s: string) => { try { return decodeURIComponent(s); } catch { return ''; } };

  if (req.method === 'POST' && rest === '/sign') {
    let b: { bucket?: string; path?: string; expires?: number; download?: string };
    try { b = await req.json(); } catch { return err(400, 'BAD_JSON', 'Nội dung không phải JSON.'); }
    if (!b.bucket || !b.path || !safePath(b.bucket, b.path)) return err(400, 'BAD_PATH', 'Đường dẫn không hợp lệ.');
    if (!(await can(req, b.bucket, b.path, 'select'))) return err(403, 'FORBIDDEN', 'Không có quyền.');
    const e = Math.floor(Date.now() / 1000) + Math.min(Math.max(Number(b.expires) || 120, 10), 3600);
    const token = await signToken({ b: b.bucket, p: b.path, e, d: b.download });
    return json(200, { signedUrl: `${API}/functions/v1/storage/object/${b.bucket}/${b.path.split('/').map(encodeURIComponent).join('/')}?token=${token}` });
  }

  const m = /^\/object\/([^/]+)\/(.+)$/.exec(rest);
  if (!m) return err(404, 'NOT_FOUND', 'Không tìm thấy.');
  const bucket = dec(m[1]), name = m[2].split('/').map(dec).join('/');
  const full = safePath(bucket, name);
  if (!full) return err(400, 'BAD_PATH', 'Đường dẫn không hợp lệ.');

  if (req.method === 'GET') {
    const t = await readToken(url.searchParams.get('token') ?? '');
    if (!t || t.b !== bucket || t.p !== name) return err(403, 'FORBIDDEN', 'Liên kết không hợp lệ hoặc đã hết hạn.');
    try {
      const st = await stat(full);
      const f = await Deno.open(full, { read: true });
      const headers: Record<string, string> = { ...cors, 'content-length': String(st.size), 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' };
      const meta = await Deno.readTextFile(full + '.mime').catch(() => '');
      if (meta) headers['content-type'] = meta;
      if (t.d) headers['content-disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(t.d)}`;
      return new Response(f.readable, { headers });
    } catch { return err(404, 'NOT_FOUND', 'File không tồn tại.'); }
  }

  if (!(req.headers.get('authorization') ?? '').startsWith('Bearer ')) return err(401, 'UNAUTHORIZED', 'Thiếu đăng nhập.');

  if (req.method === 'PUT' || req.method === 'POST') {
    if (!(await can(req, bucket, name, 'insert'))) return err(403, 'FORBIDDEN', 'Không có quyền.');
    const cfg = BUCKETS[bucket];
    const mime = (req.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (!cfg.mime.includes(mime)) return err(415, 'BAD_MIME', 'Loại file không được phép.');
    if (Number(req.headers.get('content-length') ?? 0) > cfg.max) return err(413, 'PAYLOAD_TOO_LARGE', 'File quá lớn.');
    if (await stat(full).then(() => true, () => false)) return err(409, 'EXISTS', 'File đã tồn tại.');
    await mkdir(dirname(full), { recursive: true });
    const tmp = `${full}.${crypto.randomUUID()}.part`;
    const out = await Deno.open(tmp, { write: true, create: true });
    let size = 0;
    try {
      if (!req.body) return err(400, 'EMPTY', 'Thiếu nội dung file.');
      const reader = req.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > cfg.max) throw new RangeError('big');
        await out.write(value);
      }
      out.close();
      await Deno.writeTextFile(full + '.mime', mime);
      await rename(tmp, full);
      return json(200, { path: name, size });
    } catch (e) {
      try { out.close(); } catch { /* đã đóng */ }
      await rm(tmp, { force: true });
      return e instanceof RangeError ? err(413, 'PAYLOAD_TOO_LARGE', 'File quá lớn.') : err(500, 'UPLOAD', 'Không lưu được file.');
    }
  }

  if (req.method === 'DELETE') {
    if (!(await can(req, bucket, name, 'delete'))) return err(403, 'FORBIDDEN', 'Không có quyền.');
    await rm(full, { force: true }); await rm(full + '.mime', { force: true });
    return json(200, { ok: true });
  }
  return err(405, 'METHOD_NOT_ALLOWED', 'Phương thức không hỗ trợ.');
}
