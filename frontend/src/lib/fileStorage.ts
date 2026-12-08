import { supabase } from './supabase.ts';
import { API_URL } from './apiBase.ts';

// Lưu file: mặc định dùng Supabase Storage. Đặt VITE_STORAGE_MODE=vm (xem gcp/) để dùng handler `storage` trên ổ VM.
// Cùng hình dạng kết quả với supabase.storage.from(...) cho các hàm đang dùng: upload, remove, createSignedUrl.
const vmMode = import.meta.env.VITE_STORAGE_MODE === 'vm';
const base = API_URL.replace(/\/$/, '');
const anon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';

const objUrl = (bucket: string, path: string) => `${base}/functions/v1/storage/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;

async function headers(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  return { apikey: anon, Authorization: `Bearer ${data.session?.access_token ?? anon}`, ...extra };
}

function vmBucket(bucket: string) {
  return {
    async upload(path: string, file: File, opts?: { contentType?: string; upsert?: boolean }) {
      const r = await fetch(objUrl(bucket, path), { method: 'PUT', headers: await headers({ 'content-type': opts?.contentType || file.type || 'application/octet-stream' }), body: file });
      return r.ok ? { data: { path }, error: null } : { data: null, error: new Error(`HTTP ${r.status}`) };
    },
    async remove(paths: string[]) {
      for (const p of paths) {
        const r = await fetch(objUrl(bucket, p), { method: 'DELETE', headers: await headers() });
        if (!r.ok) return { data: null, error: new Error(`HTTP ${r.status}`) };
      }
      return { data: paths, error: null };
    },
    async createSignedUrl(path: string, expiresIn: number, opts?: { download?: string | boolean }) {
      const r = await fetch(`${base}/functions/v1/storage/sign`, {
        method: 'POST',
        headers: await headers({ 'content-type': 'application/json' }),
        body: JSON.stringify({ bucket, path, expires: expiresIn, download: typeof opts?.download === 'string' ? opts.download : undefined }),
      });
      if (!r.ok) return { data: null, error: new Error(`HTTP ${r.status}`) };
      // Link ký do VM trả về mang tên miền API riêng; đổi sang cùng tên miền với giao diện để đi qua Cloudflare.
      const u = new URL((await r.json()).signedUrl as string);
      return { data: { signedUrl: `${base}${u.pathname}${u.search}` }, error: null };
    },
  };
}

export const fileStorage = {
  from: (bucket: string) => (vmMode ? vmBucket(bucket) : supabase.storage.from(bucket)),
};
