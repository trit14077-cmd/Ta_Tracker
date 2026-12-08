// Gom 11 edge function vào 1 tiến trình Deno (thay cho Supabase Edge Runtime).
// Mỗi function gọi Deno.serve(handler) ở top-level: ta chặn Deno.serve khi import để lấy handler, KHÔNG sửa mã function.
// Định tuyến: /functions/v1/<tên>[/...]. Thay cổng Supabase: kiểm JWT HS256 (trừ function công khai).
const NAMES = [
  'admin-users', 'apply', 'audit-purge', 'brief-ai', 'drive-check', 'files',
  'hr-form', 'hr-info-save', 'records-import', 'records-save', 'sheet-backup',
];
const PUBLIC = new Set((Deno.env.get('PUBLIC_FNS') ?? 'apply').split(/\s+/).filter(Boolean)); // giống deploy-dev.yml
const JWT_SECRET = Deno.env.get('JWT_SECRET')!;
const PORT = Number(Deno.env.get('PORT') ?? 9000);

import { handleStorage } from './storage.ts';

type Handler = (req: Request) => Response | Promise<Response>;
const handlers = new Map<string, Handler>();
const realServe = Deno.serve.bind(Deno);

for (const name of NAMES) {
  let captured: Handler | undefined;
  // deno-lint-ignore no-explicit-any
  (Deno as any).serve = (...a: any[]) => {
    const h = a.length >= 2 ? a[1] : (typeof a[0] === 'function' ? a[0] : a[0]?.handler);
    captured = h;
    return { finished: Promise.resolve(), shutdown: () => Promise.resolve(), ref() {}, unref() {}, addr: { hostname: '', port: 0, transport: 'tcp' } };
  };
  await import(`./supabase/functions/${name}/index.ts`);
  if (!captured) throw new Error(`function ${name} không đăng ký handler`);
  handlers.set(name, captured);
}
// deno-lint-ignore no-explicit-any
(Deno as any).serve = realServe;

const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(JWT_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
const b64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));

async function jwtOk(req: Request): Promise<boolean> {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '');
  if (!m) return false;
  const [h, p, s] = m[1].split('.');
  if (!h || !p || !s) return false;
  try {
    if (JSON.parse(new TextDecoder().decode(b64u(h))).alg !== 'HS256') return false;
    if (!(await crypto.subtle.verify('HMAC', key, b64u(s), new TextEncoder().encode(`${h}.${p}`)))) return false;
    const exp = JSON.parse(new TextDecoder().decode(b64u(p))).exp;
    return typeof exp !== 'number' || exp * 1000 > Date.now();
  } catch { return false; }
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

realServe({ port: PORT, hostname: '0.0.0.0' }, async (req) => {
  const url = new URL(req.url);
  const name = url.pathname.replace(/^\/functions\/v1\//, '/').split('/').filter(Boolean)[0] ?? '';
  if (name === 'health') return json(200, { ok: true, functions: [...handlers.keys()] });
  if (name === 'storage') return handleStorage(req); // tự kiểm quyền (có link ký công khai)
  const h = handlers.get(name);
  if (!h) return json(404, { code: 'NOT_FOUND', message: `Function ${name} không tồn tại` });
  if (req.method !== 'OPTIONS' && !PUBLIC.has(name) && !(await jwtOk(req))) {
    return json(401, { code: 401, message: 'Invalid JWT' });
  }
  return h(req);
});
console.log(`functions: ${handlers.size} handler, cổng ${PORT}`);
