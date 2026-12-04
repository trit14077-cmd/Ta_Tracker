// Task 40 – tab "Hồ sơ nhân sự": mỗi người đã Joined một dòng, xem còn thiếu thông tin nhân sự nào,
// đã gửi form chưa, checklist WD xong bao nhiêu bước. Chỉ đọc (migration 0072).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { EmptyState } from './EmptyState.tsx';
import { FilterActions, FilterCard, FilterField, FIELD, TH, TH_R, BTN } from './ui.tsx';
import { hrProfileService, type HrProfileRow } from '../services/hrProfileService.ts';
import { HR_FIELD_BY_KEY, HR_STATUS_LABELS } from '../../../shared/hrInfoRules.ts';
import type { UserProfile } from '../services/authService.ts';
import { RefreshCw } from 'lucide-react';

type Filter = { q: string; site: string; missing: '' | 'yes' | 'no' };

const INFO_LABEL = HR_STATUS_LABELS;

function ddmm(iso: string | null | undefined): string {
  if (!iso) return '–';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : '–';
}

function daysSince(iso: string | null | undefined, today: Date): string {
  if (!iso) return '–';
  const t = new Date(iso.slice(0, 10) + 'T00:00:00');
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return String(Math.max(0, Math.round((base.getTime() - t.getTime()) / 86400000)));
}

export const HrProfilesView: React.FC<{ user: UserProfile }> = ({ user }) => {
  const [rows, setRows] = useState<HrProfileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>({ q: '', site: '', missing: '' });
  const today = useMemo(() => new Date(), []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await hrProfileService.list());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const sites = useMemo(() => [...new Set(rows.map((r) => r.site).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')), [rows]);
  const shown = useMemo(() => {
    const q = filter.q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter.site && r.site !== filter.site) return false;
      if (filter.missing === 'yes' && r.missing_keys.length === 0) return false;
      if (filter.missing === 'no' && r.missing_keys.length > 0) return false;
      if (q && !`${r.full_name} ${r.candidate_code} ${r.position}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rows, filter]);
  const missingCount = rows.filter((r) => r.missing_keys.length > 0).length;
  const set = <K extends keyof Filter>(k: K, v: Filter[K]) => setFilter((f) => ({ ...f, [k]: v }));

  return (
    <div className="space-y-3">
      <FilterCard>
        <FilterField label="Tìm kiếm" className="w-60">
          <input className={FIELD} value={filter.q} onChange={(e) => set('q', e.target.value)} placeholder="Tên, mã, vị trí…" />
        </FilterField>
        <FilterField label="Site" className="w-44">
          <select className={FIELD} value={filter.site} onChange={(e) => set('site', e.target.value)}>
            <option value="">Tất cả</option>
            {sites.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </FilterField>
        <FilterField label="Thông tin nhân sự" className="w-52">
          <select className={FIELD} value={filter.missing} onChange={(e) => set('missing', e.target.value as Filter['missing'])}>
            <option value="">Tất cả</option>
            <option value="yes">Còn thiếu</option>
            <option value="no">Đã đủ</option>
          </select>
        </FilterField>
        <FilterActions>
          <button className={BTN.outline} onClick={() => void load()} disabled={loading}><RefreshCw className="w-4 h-4" />Tải lại</button>
        </FilterActions>
      </FilterCard>

      <p className="text-xs text-slate-600">
        {loading ? 'Đang tải...' : `${rows.length} người đã Joined · còn thiếu thông tin: ${missingCount}`}
        {user.role !== 'admin' && ' · bạn chỉ thấy hồ sơ mình phụ trách'}
      </p>

      {error && <div className="text-sm rounded-lg px-3 py-2 border border-red-200 bg-red-50 text-red-700">{error}</div>}

      {!loading && !error && rows.length === 0 ? (
        <EmptyState title="Chưa có người nào đã Joined" hint="Khi hồ sơ chuyển sang OB Joined, người đó sẽ hiện ở đây." />
      ) : !loading && !error && shown.length === 0 ? (
        <EmptyState kind="filtered" title="Không có hồ sơ nào khớp bộ lọc" />
      ) : (
        <div className="bg-white rounded-xl border border-[#E6EAF1] shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className={TH}>Mã</th>
                <th className={TH}>Họ tên</th>
                <th className={TH}>Vị trí</th>
                <th className={TH}>Site</th>
                <th className={TH}>TA</th>
                <th className={TH}>Joined</th>
                <th className={TH_R}>Số ngày</th>
                <th className={TH}>Thông tin nhân sự</th>
                <th className={TH}>Còn thiếu</th>
                <th className={TH_R}>Form đã gửi</th>
                <th className={TH_R}>WD xong</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const missing = r.missing_keys.map((k) => HR_FIELD_BY_KEY[k]?.label ?? k);
                return (
                  <tr key={r.record_id} className="border-t border-[#EEF1F6]">
                    <td className="px-3 py-2 whitespace-nowrap font-mono-tabular text-xs" data-no-i18n>{r.candidate_code}</td>
                    <td className="px-3 py-2 font-semibold text-[#0F1A3D]" data-no-i18n>{r.full_name || '–'}</td>
                    <td className="px-3 py-2 whitespace-nowrap" data-no-i18n>{r.position || '–'}</td>
                    <td className="px-3 py-2 whitespace-nowrap" data-no-i18n>{r.site || '–'}</td>
                    <td className="px-3 py-2 whitespace-nowrap" data-no-i18n>{r.pic || '–'}</td>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums" data-no-i18n>{ddmm(r.ob_date)}</td>
                    <td className="px-3 py-2 text-right tabular-nums" data-no-i18n>{daysSince(r.ob_date, today)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{INFO_LABEL[r.info_status]}</td>
                    <td className="px-3 py-2 max-w-[320px]" title={missing.join(', ')}>
                      {missing.length === 0 ? (
                        <span className="text-emerald-700 font-semibold">Đủ</span>
                      ) : (
                        <span className="text-[#B45309]" data-no-i18n>{missing.length} trường: {missing.slice(0, 3).join(', ')}{missing.length > 3 ? '…' : ''}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums" data-no-i18n>{r.form_sent_count}{r.form_sent_last ? ` · ${ddmm(r.form_sent_last)}` : ''}</td>
                    <td className="px-3 py-2 text-right tabular-nums" data-no-i18n>{r.wd_done}/{r.wd_total}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
