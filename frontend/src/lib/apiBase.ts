// Địa chỉ API (Supabase hoặc stack tự dựng trên VM).
// VITE_SUPABASE_URL=self: gọi cùng tên miền với giao diện (/auth/v1, /rest/v1, /functions/v1); Cloudflare Pages Functions
// (frontend/functions/) chuyển tiếp sang VM. Nhờ đó trình duyệt không bao giờ gọi trực tiếp tên miền API riêng.
const raw = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '').trim();
export const API_URL = raw === 'self' ? (typeof window !== 'undefined' ? window.location.origin : '') : raw;
