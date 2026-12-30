// Task 29: bộ lọc đã lưu của bảng ứng viên.
// - Bộ lọc riêng: user_preferences.filters (theo tài khoản, tối đa 10, 1 bộ làm mặc định).
// - Bộ lọc dùng chung: saved_views có config.kind = 'candidate_filter' (Admin tạo / sửa / xóa qua view_save / view_delete).
// Ô tìm mã / tên / SĐT không thuộc bộ lọc.
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import { compactFilters, FILTER_KIND, normName, parseStore, type FilterValues, type PersonalStore, type SavedFilter } from './savedFiltersLogic.ts';

export * from './savedFiltersLogic.ts';

function sharedFromRow(r: Record<string, unknown>): SavedFilter | null {
  const cfg = (r.config || {}) as Record<string, unknown>;
  if (cfg.kind !== FILTER_KIND || r.is_active === false) return null;
  return {
    key: `s:${r.id}`,
    name: String(r.name || ''),
    shared: true,
    filters: compactFilters((cfg.filters || {}) as Record<string, unknown>),
    sortBy: String(cfg.sortBy || 'id'),
    sortDir: cfg.sortDir === 'asc' ? 'asc' : 'desc',
  };
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export const savedFiltersService = {
  newId,

  async load(): Promise<{ personal: PersonalStore; shared: SavedFilter[] }> {
    const [p, s] = await Promise.all([
      supabase.from('user_preferences').select('filters').maybeSingle(),
      supabase.from('saved_views').select('id, name, config, is_active, sort_order').order('sort_order').order('name'),
    ]);
    if (p.error) throw new ApiError('Không tải được bộ lọc dùng chung.', 500, p.error.code || 'LOAD_FAILED');
    if (s.error) throw new ApiError('Không tải được bộ lọc dùng chung.', 500, s.error.code || 'LOAD_FAILED');
    const shared = (s.data || []).map((r) => sharedFromRow(r as Record<string, unknown>)).filter((x): x is SavedFilter => x !== null);
    return { personal: parseStore(p.data?.filters), shared };
  },

  async savePersonal(store: PersonalStore): Promise<void> {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw new ApiError('Chưa đăng nhập.', 401, 'UNAUTHENTICATED');
    const { error } = await supabase.from('user_preferences').upsert({ user_id: data.user.id, filters: store });
    if (error) throw new ApiError('Không lưu được bộ lọc.', 500, error.code || 'SAVE_FAILED');
  },

  /** Admin: tạo (id = null) hoặc sửa bộ lọc dùng chung. */
  async saveShared(id: number | null, name: string, filters: Partial<FilterValues>, sortBy: string, sortDir: 'asc' | 'desc'): Promise<void> {
    const { error } = await supabase.rpc('view_save', {
      p_id: id,
      p_values: {
        name: normName(name),
        audience: 'all',
        config: { kind: FILTER_KIND, filters: compactFilters(filters as Record<string, unknown>), sortBy, sortDir },
      },
    });
    if (error) throw new ApiError(error.details || 'Không lưu được bộ lọc dùng chung.', 400, error.message || 'SAVE_FAILED');
  },

  async renameShared(id: number, f: SavedFilter, name: string): Promise<void> {
    return this.saveShared(id, name, f.filters, f.sortBy, f.sortDir);
  },

  async deleteShared(id: number): Promise<void> {
    const { error } = await supabase.rpc('view_delete', { p_id: id });
    if (error) throw new ApiError(error.details || 'Không xóa được bộ lọc.', 400, error.message || 'DELETE_FAILED');
  },
};
