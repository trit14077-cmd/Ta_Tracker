// Tạo frontend/.env.gcp (đã gitignore) trỏ vào stack local. Chạy frontend: cd frontend && npm run dev:gcp
// Không đụng frontend/.env.local (trỏ Supabase thật).
import { readFileSync, writeFileSync } from 'node:fs';
const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n').filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
writeFileSync(new URL('../../frontend/.env.gcp', import.meta.url), `VITE_SUPABASE_URL=${env.API_EXTERNAL_URL}\nVITE_SUPABASE_ANON_KEY=${env.ANON_KEY}\n`);
console.log('Đã tạo frontend/.env.gcp');
