// Trang hub của DC (0081). Phiên đăng nhập lưu riêng (storageKey), nên đăng nhập DC không đè phiên app chính trên cùng máy.
import { createClient } from '@supabase/supabase-js';
import { API_URL } from '../lib/apiBase.ts';
import { usernameToEmail } from '../../../supabase/functions/admin-users/logic.ts';
import type { DcHubViewData } from '../../../shared/dcHub.ts';

const client = createClient(API_URL || 'http://invalid.local', (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ta-dc-hub' },
});

export const hubViewService = {
  async hasSession(): Promise<boolean> {
    return Boolean((await client.auth.getSession()).data.session);
  },
  async login(username: string, password: string): Promise<void> {
    const { error } = await client.auth.signInWithPassword({ email: usernameToEmail(username), password });
    if (error) throw new Error('Sai tên đăng nhập hoặc mật khẩu.');
  },
  async logout(): Promise<void> {
    await client.auth.signOut({ scope: 'local' });
  },
  async load(): Promise<DcHubViewData> {
    const { data, error } = await client.rpc('dc_hub_view');
    if (!error) return data as DcHubViewData;
    if (error.code === 'PT403' || error.code === '42501') throw new Error('Tài khoản này không xem được hub (chưa gán DC, đã khóa hoặc hub đang tắt).');
    throw new Error('Không tải được dữ liệu hub.');
  },
};
