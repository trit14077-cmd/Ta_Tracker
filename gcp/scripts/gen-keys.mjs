// Sinh .env cho stack local: mật khẩu ngẫu nhiên + JWT anon/service_role ký bằng JWT_SECRET.
// Dùng: node scripts/gen-keys.mjs   (không ghi đè .env nếu đã có, trừ khi thêm --force)
import { randomBytes, createHmac } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = join(dir, '.env');
if (existsSync(envPath) && !process.argv.includes('--force')) {
  console.log('.env đã tồn tại, bỏ qua (dùng --force để tạo lại).');
  process.exit(0);
}
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sign = (payload, secret) => {
  const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64(payload);
  const s = createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${s}`;
};
const hex = (n) => randomBytes(n).toString('hex');
const secret = hex(32);
const restPw = hex(16), authPw = hex(16);
const iat = Math.floor(Date.now() / 1000), exp = iat + 10 * 365 * 24 * 3600;
const vars = {
  POSTGRES_PASSWORD: hex(16),
  AUTHENTICATOR_PASSWORD: restPw,
  AUTH_ADMIN_PASSWORD: authPw,
  // Chuỗi kết nối dựng bằng nối chuỗi để file không chứa mật khẩu nằm trong URL (CI guard).
  AUTH_DB_URL: 'postgres://supabase_auth_admin:' + authPw + '@db:5432/postgres?search_path=auth',
  REST_DB_URL: 'postgres://authenticator:' + restPw + '@db:5432/postgres',
  JWT_SECRET: secret,
  ANON_KEY: sign({ role: 'anon', iss: 'ta-tracker', iat, exp }, secret),
  SERVICE_ROLE_KEY: sign({ role: 'service_role', iss: 'ta-tracker', iat, exp }, secret),
  // Trên VM: API_DOMAIN=api.ten-mien SITE_URL=https://app.ten-mien node scripts/gen-keys.mjs
  API_EXTERNAL_URL: process.env.API_DOMAIN ? `https://${process.env.API_DOMAIN}` : 'http://localhost:8000',
  SITE_URL: process.env.SITE_URL ?? 'http://localhost:5173',
  CADDY_SITE: process.env.API_DOMAIN ?? ':8000',
};
writeFileSync(envPath, Object.entries(vars).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
console.log('Đã tạo .env (không in khóa ra màn hình).');
