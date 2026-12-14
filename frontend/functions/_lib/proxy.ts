// Chuyển tiếp /auth/v1, /rest/v1, /functions/v1 sang VM.
// Địa chỉ VM chọn theo thứ tự:
//   1) biến VM_ORIGIN của Cloudflare (nếu có; không áp cho bản triển khai bằng wrangler);
//   2) địa chỉ mặc định, CHỈ cho các host: bản thử gcp-test.*, tên miền production (recruitment, tracker cũ) và tên miền hub của DC.
// Host khác → 404 như chưa có route.
// Lưu ý: giao diện chỉ gọi đường dẫn cùng tên miền khi build với VITE_SUPABASE_URL=self. Production hiện build theo Supabase,
// nên việc có các host đó trong danh sách KHÔNG đổi hành vi cho tới khi đặt biến đó và deploy lại.
import { hubSlugFromHost } from '../../../shared/dcHub.ts';

interface Ctx { request: Request; env: { VM_ORIGIN?: string } }

const VM_ORIGIN_DEFAULT = 'https://ta-api.thesupra-masangroup.vn';
const PREVIEW_HOST_PREFIX = 'gcp-test.';
const PRODUCTION_HOSTS = ['recruitment.thesupra-masangroup.vn', 'tracker.thesupra-masangroup.vn'];

export function resolveOrigin(hostname: string, envOrigin?: string): string {
  const fromEnv = (envOrigin ?? '').trim();
  const host = hostname.toLowerCase();
  const allowed = host.startsWith(PREVIEW_HOST_PREFIX) || PRODUCTION_HOSTS.includes(host) || hubSlugFromHost(host) !== null;
  return (fromEnv || (allowed ? VM_ORIGIN_DEFAULT : '')).replace(/\/$/, '');
}

export async function proxy({ request, env }: Ctx): Promise<Response> {
  const url = new URL(request.url);
  const origin = resolveOrigin(url.hostname, env.VM_ORIGIN);
  if (!origin) return new Response('Not found', { status: 404 });
  const upstream = new Request(origin + url.pathname + url.search, request);
  upstream.headers.delete('cf-connecting-ip');
  upstream.headers.set('x-forwarded-host', url.host);
  const res = await fetch(upstream, { redirect: 'manual' });
  const out = new Response(res.body, res);
  out.headers.set('cache-control', 'no-store');
  return out;
}
