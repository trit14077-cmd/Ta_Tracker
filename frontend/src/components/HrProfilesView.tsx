// Task 40 – tab "Hồ sơ nhân sự": mỗi người đã Joined một dòng, xem còn thiếu thông tin nhân sự nào,
// đã gửi form chưa, checklist WD xong bao nhiêu bước. Chỉ đọc (migration 0072).
import { ColumnTools } from './ColumnTools.tsx';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { EmptyState } from './EmptyState.tsx';
import { HR_STATUS_TONE, ToneChip } from './StatusChip.tsx';
import { FilterActions, FilterCard, FilterField, FIELD, TH, TH_R, BTN } from './ui.tsx';
import { hrProfileService, type HrProfileRow } from '../services/hrProfileService.ts';
import { HR_FIELDS, HR_FIELD_BY_KEY, HR_GROUPS, HR_STATUS_LABELS } from '../../../shared/hrInfoRules.ts';
import type { UserProfile } from '../services/authService.ts';
import { RefreshCw, X } from 'lucide-react';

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
  const [detail, setDetail] = useState<HrProfileRow | null>(null);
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
      <div data-tour="hrp-filters">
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
      </div>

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
        <div data-tour="hrp-table" className="bg-white rounded-xl border border-[#E6EAF1] shadow-sm overflow-x-auto">
<ColumnTools id="hr_profiles">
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
                    <td className="px-3 py-2 whitespace-nowrap"><ToneChip tone={HR_STATUS_TONE[r.info_status] ?? 'other'}>{INFO_LABEL[r.info_status]}</ToneChip></td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {missing.length === 0 ? (
                        <span className="text-emerald-700 font-semibold">Đủ</span>
                      ) : (
                        // bấm để mở popup danh sách trường còn thiếu, thay cho chuỗi dài làm vỡ dòng
                        <button
                          type="button"
                          onClick={() => setDetail(r)}
                          className="text-[#B45309] font-semibold underline decoration-dotted underline-offset-2 hover:text-[#92400E]"
                          title={missing.join(', ')}
                          data-no-i18n
                        >
                          {missing.length} trường
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums" data-no-i18n>{r.form_sent_count}{r.form_sent_last ? ` · ${ddmm(r.form_sent_last)}` : ''}</td>
                    <td className="px-3 py-2 text-right tabular-nums" data-no-i18n>{r.wd_done}/{r.wd_total}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
</ColumnTools>
        </div>
      )}

      {detail && <MissingFieldsModal row={detail} onClose={() => setDetail(null)} />}
    </div>
  );
};

/** Popup: các trường bắt buộc còn thiếu của một người, gom theo nhóm như form thông tin nhân sự. Không hiện dữ liệu cá nhân. */
const MissingFieldsModal: React.FC<{ row: HrProfileRow; onClose: () => void }> = ({ row, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const missing = new Set(row.missing_keys);
  const groups = HR_GROUPS
    .map((g) => ({ ...g, fields: HR_FIELDS.filter((f) => f.group === g.id && missing.has(f.key)) }))
    .filter((g) => g.fields.length > 0);
  // khóa không có trong HR_FIELDS (phòng khi danh sách trường đổi) vẫn hiện để không mất thông tin
  const unknown = row.missing_keys.filter((k) => !HR_FIELD_BY_KEY[k]);

  return (
    <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-[#EEF1F6]">
          <div>
            <h3 className="font-semibold text-[#0F1A3D]">Thông tin nhân sự còn thiếu</h3>
            <p className="text-xs text-slate-600 mt-0.5" data-no-i18n>
              {row.full_name || '–'} · {row.candidate_code} · {row.missing_keys.length}/{HR_FIELDS.filter((f) => f.required).length}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-slate-100 text-slate-500" aria-label="Đóng">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-3 space-y-3">
          {groups.map((g) => (
            <div key={g.id}>
              <div className="text-xs font-semibold uppercase tracking-wide text-[#10205E] mb-1">{g.title}</div>
              <ul className="space-y-0.5">
                {g.fields.map((f) => (
                  <li key={f.key} className="text-sm text-[#B45309] flex gap-2">
                    <span aria-hidden>•</span>
                    <span>{f.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {unknown.length > 0 && (
            <ul className="space-y-0.5" data-no-i18n>
              {unknown.map((k) => <li key={k} className="text-sm text-[#B45309]">• {k}</li>)}
            </ul>
          )}
        </div>
        <div className="px-4 py-3 border-t border-[#EEF1F6] flex justify-end">
          <button type="button" className={BTN.outline} onClick={onClose}>Đóng</button>
        </div>
      </div>
    </div>
  );
};
