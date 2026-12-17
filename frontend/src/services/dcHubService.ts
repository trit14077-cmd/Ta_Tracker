// DC Hub (0080, 0081): đọc bảng dc_hubs / dc_staff / dc_accounts, ghi qua RPC và Edge admin-users. Chỉ admin.
import { ApiError } from './candidateService.ts';
import type { DcAccount, DcHub, DcHubInput, DcHubTab, DcMoveKind, DcRequestStatus, DcStaff, DcStaffRow } from '../../../shared/dcHub.ts';
import { supabase } from '../lib/supabase.ts';

export interface DcAdminRequest {
  id: number; hub_id: number; position: string; rank: string; hc: number; need_by: string | null; note: string;
  status: DcRequestStatus; decision_note: string; created_at: string;
}

const DETAIL: Record<string, string> = {
  not_pending: 'Yêu cầu này đã được xử lý hoặc DC đã rút.',
  note: 'Từ chối cần ghi lý do (tối đa 500 ký tự).',
  duplicate_hub: 'Mã DC hoặc tên miền con đã dùng cho DC khác.',
  date: 'Ngày hiệu lực phải từ ngày vào trở đi và không ở tương lai.',
  reason: 'Chưa chọn lý do nghỉ.',
  to_hub: 'Chọn DC chuyển đến khác DC hiện tại.',
  position: 'Vị trí mới phải khác vị trí hiện tại.',
  not_latest: 'Chỉ hoàn tác được thao tác gần nhất của người này.',
};

function dbError(e: { code?: string; message: string; details?: string | null }): ApiError {
  const detail = e.details ?? '';
  if (e.code === 'PT403' || e.code === '42501') return new ApiError('Chỉ Admin được dùng DC Hub.', 403, 'FORBIDDEN');
  if (e.code === 'PGRST202' || e.code === '42P01' || e.code === 'PGRST205') return new ApiError('Máy chủ chưa áp migration 0080 (DC Hub).', 500, 'MISSING_MIGRATION');
  if (detail.startsWith('exists:')) return new ApiError('Mã NV đang làm việc hoặc trùng thời gian đã có: ' + detail.slice(7), 422, 'INVALID_INPUT');
  if (detail.startsWith('row:')) return new ApiError('Dữ liệu chưa hợp lệ ở dòng ' + detail.slice(4) + '.', 422, 'INVALID_INPUT');
  if (DETAIL[detail]) return new ApiError(DETAIL[detail], 422, 'INVALID_INPUT');
  return new ApiError(e.message, 500, 'DB_ERROR');
}

async function all<T>(table: 'dc_hubs' | 'dc_staff'): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select('*').order('id').range(from, from + 999);
    if (error) throw dbError(error);
    out.push(...(data as T[]));
    if (data.length < 1000) return out;
  }
}

async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw dbError(error);
  return data;
}

async function callAccounts(body: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.functions.invoke('admin-users', { body });
  if (!error) return;
  const ctx = (error as { context?: Response }).context;
  const j = await ctx?.json?.().catch(() => null);
  // Bản admin-users cũ trên máy chủ không biết các lệnh dc_*.
  if (j?.error?.code === 'INVALID_OP') throw new Error('Máy chủ chưa cập nhật chức năng tài khoản DC.');
  throw new Error(j?.error?.message || 'Thao tác không thành công.');
}

export const dcHubService = {
  /** accounts = null khi máy chủ chưa áp 0081: phần còn lại của tab vẫn dùng được. */
  async load(): Promise<{ hubs: DcHub[]; staff: DcStaff[]; accounts: DcAccount[] | null }> {
    const [hubs, staff, acc] = await Promise.all([
      all<DcHub>('dc_hubs'), all<DcStaff>('dc_staff'),
      supabase.from('dc_accounts').select('user_id, hub_id, username, active').order('username'),
    ]);
    return { hubs, staff, accounts: acc.error ? null : (acc.data as DcAccount[]) };
  },
  createAccount: (hubId: number, username: string, password: string) =>
    callAccounts({ op: 'dc_create', hub_id: hubId, username, temp_password: password }),
  resetAccountPassword: (id: string, password: string) => callAccounts({ op: 'dc_reset_password', id, temp_password: password }),
  setAccountActive: (id: string, active: boolean) => callAccounts({ op: 'dc_set_active', id, active }),
  /** requests = null khi máy chủ chưa áp 0082. */
  async loadRequests(): Promise<{ requests: DcAdminRequest[] | null; sites: string[] }> {
    const [req, ffm] = await Promise.all([
      supabase.from('dc_requests').select('id, hub_id, position, rank, hc, need_by, note, status, decision_note, created_at').order('id', { ascending: false }).limit(500),
      supabase.from('ffm_positions').select('site').limit(5000),
    ]);
    const sites = [...new Set(((ffm.data ?? []) as { site: string }[]).map((r) => r.site.trim()).filter(Boolean))];
    return { requests: req.error ? null : (req.data as DcAdminRequest[]), sites: sites.sort((a, b) => a.localeCompare(b, 'vi')) };
  },
  decideRequest: (id: number, approve: boolean, note: string) => rpc('dc_request_decide', { p_id: id, p_approve: approve, p_note: note }),
  setHubTabs: (id: number, hidden: DcHubTab[]) => rpc('dc_hub_set_tabs', { p_id: id, p_hidden: hidden }),
  saveHub: (h: DcHubInput) => rpc('dc_hub_save', { p: h }),
  addStaff: (hubId: number, rows: DcStaffRow[]) => rpc('dc_staff_add', { p_hub: hubId, p_rows: rows }),
  move: (p: { id: number; kind: DcMoveKind; date: string; reason?: string; to_hub?: number; position?: string; rank?: string }) =>
    rpc('dc_staff_move', { p }),
  undo: (id: number) => rpc('dc_staff_undo', { p_id: id }),
};
