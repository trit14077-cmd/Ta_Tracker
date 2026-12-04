// Task 38 – tab "Yêu cầu tuyển dụng" (migration 0069): theo dõi yêu cầu tuyển khối văn phòng / quản lý (cấp 3–5) theo
// phòng ban. Số phễu tự đếm từ hồ sơ được gắn vào yêu cầu; 3 chỉ số On time rate, Time to fill, Accept offer rate
// (định nghĩa: shared/hiringRequests.ts). Mọi tài khoản xem; admin thêm / sửa / xóa / dán từ Google Sheets;
// TA gắn hồ sơ của mình vào yêu cầu.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardPaste, Link2, Pencil, Plus, Search, Trash2, Unlink, X } from 'lucide-react';
import { BTN, FIELD, FilterActions, FilterCard, FilterField, subTab } from './ui.tsx';
import { useHeroKpis } from './PageHero.tsx';
import { EmptyState } from './EmptyState.tsx';
import { localIso } from './overviewCalc.ts';
import type { UserProfile } from '../services/authService.ts';
import { hiringRequestService, type HrCandidate } from '../services/hiringRequestService.ts';
import {
  HR_STATE_LABELS,
  HR_STATUS_LABELS,
  buildViews,
  emptyHrInput,
  filterViews,
  parseHrPaste,
  pct,
  summarize,
  summarizeByDept,
  type HrFilter,
  type HrInput,
  type HrRow,
  type HrState,
  type HrStats,
  type HrStatus,
  type HrSummary,
  type HrView,
} from '../../../shared/hiringRequests.ts';

type Notice = { ok: boolean; text: string } | null;

const TONE: Record<HrStatus, string> = {
  sourcing: 'bg-slate-400 text-slate-600',
  interviewing: 'bg-sky-500 text-sky-700',
  waiting_ob: 'bg-amber-500 text-amber-700',
  filled: 'bg-emerald-500 text-emerald-700',
  hold: 'bg-violet-400 text-violet-700',
  canceled: 'bg-red-400 text-red-700',
};
const Chip: React.FC<{ s: HrStatus }> = ({ s }) => {
  const [dot, text] = TONE[s].split(' ');
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold ${text}`}>
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden />
      {HR_STATUS_LABELS[s]}
    </span>
  );
};

const ddmm = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '–');
const num = (n: number) => (n ? n.toLocaleString('vi-VN') : '–');
const days = (n: number | null) => (n === null ? '–' : `${n} ngày`);
const input = 'w-full h-9 px-2.5 rounded-lg border border-[#D5DBE6] bg-white text-[13px] text-slate-800 focus:outline-none focus:border-[#10205E]';

const Modal: React.FC<{ title: string; wide?: boolean; onClose: () => void; children: React.ReactNode }> = ({ title, wide, onClose, children }) => (
  <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-3 sm:p-6 overflow-y-auto" onClick={onClose}>
    <div className={`w-full ${wide ? 'max-w-5xl' : 'max-w-2xl'} bg-white rounded-xl shadow-xl border border-slate-200 p-5 space-y-4`} onClick={(e) => e.stopPropagation()}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-bold text-[#0F1A3D]">{title}</h3>
        <button className="text-slate-500 hover:text-slate-800" onClick={onClose} aria-label="Đóng"><X className="w-5 h-5" /></button>
      </div>
      {children}
    </div>
  </div>
);

// ============ thêm / sửa yêu cầu ============
const RequestForm: React.FC<{ init: HrInput; title: string; onCancel: () => void; onSave: (v: HrInput) => Promise<void> }> = ({ init, title, onCancel, onSave }) => {
  const [v, setV] = useState<HrInput>(init);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = <K extends keyof HrInput>(k: K, val: HrInput[K]) => setV((s) => ({ ...s, [k]: val }));
  const bad = !v.position.trim() ? 'Nhập vị trí.' : !v.request_date ? 'Nhập ngày yêu cầu.' : v.need_by && v.need_by < v.request_date ? 'Hạn phải sau ngày yêu cầu.' : '';
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      await onSave({ ...v, position: v.position.trim() });
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  const text = (k: 'dept' | 'region' | 'site' | 'position' | 'rank', label: string, cls = '') => (
    <label className={`block ${cls}`}>
      <span className="block text-xs text-slate-600 mb-1">{label}</span>
      <input className={input} value={v[k]} onChange={(e) => set(k, e.target.value)} />
    </label>
  );
  return (
    <Modal title={title} onClose={onCancel}>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {text('position', 'Vị trí *', 'col-span-2')}
        {text('rank', 'Rank')}
        {text('dept', 'Phòng ban (Function)')}
        {text('region', 'Miền')}
        {text('site', 'Đơn vị (Unit)')}
        <label className="block">
          <span className="block text-xs text-slate-600 mb-1">Số người cần tuyển</span>
          <input type="number" min={1} max={500} className={input} value={v.hc} onChange={(e) => set('hc', Math.max(1, Math.min(500, Number(e.target.value) || 1)))} />
        </label>
        <label className="block">
          <span className="block text-xs text-slate-600 mb-1">Ngày yêu cầu *</span>
          <input type="date" className={input} value={v.request_date} onChange={(e) => set('request_date', e.target.value)} />
        </label>
        <label className="block">
          <span className="block text-xs text-slate-600 mb-1">Hạn cần có người</span>
          <input type="date" className={input} value={v.need_by} onChange={(e) => set('need_by', e.target.value)} />
        </label>
        <label className="block">
          <span className="block text-xs text-slate-600 mb-1">Tình trạng</span>
          <select className={input} value={v.state} onChange={(e) => set('state', e.target.value as HrState)}>
            {(Object.keys(HR_STATE_LABELS) as HrState[]).map((k) => <option key={k} value={k}>{HR_STATE_LABELS[k]}</option>)}
          </select>
        </label>
        <label className="block col-span-2 sm:col-span-3">
          <span className="block text-xs text-slate-600 mb-1">Ghi chú</span>
          <textarea rows={3} className={`${input} h-auto py-2`} value={v.remarks} onChange={(e) => set('remarks', e.target.value)} />
        </label>
      </div>
      <p className="text-xs text-slate-500">Đang tìm CV / Đang phỏng vấn / Chờ nhận việc / Đủ người do hệ thống tự suy ra từ hồ sơ được gắn. Chỉ chọn Tạm dừng hoặc Đã hủy khi cần.</p>
      {(err || bad) && <div className="text-xs text-red-700">{err || bad}</div>}
      <div className="flex gap-2 justify-end">
        <button className={BTN.outline} onClick={onCancel}>Hủy</button>
        <button className={BTN.primary} disabled={busy || Boolean(bad)} onClick={() => void save()}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
      </div>
    </Modal>
  );
};

// ============ dán từ Google Sheets ============
const ImportPanel: React.FC<{ hasData: boolean; onDone: (msg: string) => void; onCancel: () => void }> = ({ hasData, onDone, onCancel }) => {
  const [text, setText] = useState('');
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const parsed = useMemo(() => parseHrPaste(text), [text]);
  const submit = async () => {
    if (replace && hasData && !window.confirm(`Xóa toàn bộ yêu cầu hiện tại (kể cả hồ sơ đã gắn) và nạp lại ${parsed.rows.length} dòng?`)) return;
    setBusy(true);
    setErr('');
    try {
      const n = await hiringRequestService.importRows(parsed.rows, replace);
      onDone(`Đã nạp ${n} yêu cầu${replace ? ' (thay toàn bộ)' : ''}.`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Modal title="Dán yêu cầu tuyển từ Google Sheets" onClose={onCancel}>
      <p className="text-sm text-slate-600">
        Trong file theo dõi tuyển dụng BO, chọn cả bảng (nên kèm dòng tiêu đề <b>No, Function, Region, Unit, Position…</b>), nhấn Ctrl+C rồi dán vào ô dưới.
        Hệ thống lấy Phòng ban, Miền, Đơn vị, Vị trí, Rank, Số người, Ngày yêu cầu, Hạn, Ghi chú; trạng thái Hold thành Tạm dừng.
        Các cột CV, R1, R2, Offer, OB… không lấy: hệ thống tự đếm từ hồ sơ được gắn.
      </p>
      <textarea rows={8} className={`${input} h-auto py-2 font-mono text-xs`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Dán vào đây..." />
      {text.trim() && (
        <div className="text-sm text-slate-700">
          Đọc được <b>{parsed.rows.length}</b> yêu cầu.
          {parsed.skipped.length > 0 && (
            <span className="text-amber-700"> Bỏ {parsed.skipped.length} dòng ({parsed.skipped.slice(0, 5).map((s) => `dòng ${s.line}: ${s.reason}`).join('; ')}{parsed.skipped.length > 5 ? '...' : ''}).</span>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="inline-flex items-center gap-1.5"><input type="radio" checked={!replace} onChange={() => setReplace(false)} /> Thêm vào danh sách</label>
        <label className="inline-flex items-center gap-1.5"><input type="radio" checked={replace} onChange={() => setReplace(true)} /> Thay toàn bộ</label>
      </div>
      {err && <div className="text-xs text-red-700">{err}</div>}
      <div className="flex gap-2 justify-end">
        <button className={BTN.outline} onClick={onCancel}>Hủy</button>
        <button className={BTN.primary} disabled={busy || parsed.rows.length === 0} onClick={() => void submit()}>{busy ? 'Đang nạp...' : 'Nạp dữ liệu'}</button>
      </div>
    </Modal>
  );
};

// ============ chi tiết + gắn hồ sơ ============
const stage = (c: HrCandidate) =>
  c.ob_status ? `OB ${c.ob_status}` : c.r2_status ? `R2 ${c.r2_status}` : c.r1_status ? `R1 ${c.r1_status}` : 'Chưa phỏng vấn';

const Detail: React.FC<{ view: HrView; isAdmin: boolean; onClose: () => void; onEdit: () => void; onDelete: () => void; onChanged: () => void }> = ({ view, isAdmin, onClose, onEdit, onDelete, onChanged }) => {
  const [linked, setLinked] = useState<HrCandidate[] | null>(null);
  const [q, setQ] = useState(view.position);
  const [found, setFound] = useState<HrCandidate[] | null>(null);
  const [pick, setPick] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Notice>(null);

  const loadLinked = useCallback(async () => {
    try {
      setLinked(await hiringRequestService.linked(view.id));
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }, [view.id]);
  useEffect(() => { void loadLinked(); }, [loadLinked]);

  const search = async () => {
    setBusy(true);
    setMsg(null);
    try {
      setFound(await hiringRequestService.search(q));
      setPick(new Set());
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const link = async (ids: number[], on: boolean) => {
    if (!ids.length) return;
    setBusy(true);
    setMsg(null);
    try {
      const n = await hiringRequestService.link(view.id, ids, on);
      setMsg({ ok: true, text: on ? `Đã gắn ${n} hồ sơ.` : `Đã gỡ ${n} hồ sơ.` });
      setPick(new Set());
      await loadLinked();
      if (found) setFound(found.map((c) => (ids.includes(c.id) ? { ...c, request_id: on ? view.id : null } : c)));
      onChanged();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const s = view.stats;
  const hidden = linked ? s.cvs - linked.length : 0;
  const candidates = (found || []).filter((c) => c.request_id !== view.id);

  return (
    <Modal title={`${view.position}${view.rank ? ` (${view.rank})` : ''}`} wide onClose={onClose}>
      <div className="flex flex-wrap items-center justify-between gap-3 -mt-2">
        <div className="text-sm text-slate-600">
          {[view.dept, view.region, view.site].filter(Boolean).join(' · ')} · Cần <b>{view.hc}</b> người · Yêu cầu {ddmm(view.request_date)} · Hạn {ddmm(view.need_by)} · <Chip s={view.status} />
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <button className={BTN.outline} onClick={onEdit}><Pencil className="w-4 h-4" />Sửa</button>
            <button className={BTN.outline} onClick={onDelete}><Trash2 className="w-4 h-4" />Xóa</button>
          </div>
        )}
      </div>
      {view.remarks && <p className="text-sm text-slate-700 whitespace-pre-line bg-slate-50 rounded-lg px-3 py-2">{view.remarks}</p>}
      <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 text-center">
        {([['CV', s.cvs], ['R1', s.r1], ['R2', s.r2], ['Offer', s.offer], ['Nhận việc', s.joined], ['Chờ OB', s.waiting_ob], ['Từ chối offer', s.offer_rejected], ['Còn thiếu', view.gap]] as const).map(([l, n]) => (
          <div key={l} className="rounded-lg border border-[#E6EAF1] py-2">
            <div className="text-[11px] text-slate-500">{l}</div>
            <div className="text-lg font-extrabold text-[#0F1A3D] tabular-nums" data-no-i18n>{n}</div>
          </div>
        ))}
      </div>
      <div className="text-sm text-slate-600">
        Đủ người: <b data-no-i18n>{ddmm(view.filled_on)}</b> · Time to fill: <b>{days(view.ttf)}</b> · Đúng hạn: <b>{view.on_time === null ? '–' : view.on_time ? 'Có' : 'Không'}</b>
      </div>

      <section className="space-y-2">
        <h4 className="text-sm font-bold text-[#0F1A3D]">Hồ sơ đã gắn</h4>
        {linked === null ? (
          <div className="text-sm text-slate-500">Đang tải...</div>
        ) : linked.length === 0 && hidden === 0 ? (
          <div className="text-sm text-slate-500">Chưa gắn hồ sơ nào. Tìm hồ sơ ở phần dưới để gắn.</div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#E6EAF1]">
            <table className="w-full text-sm">
              <thead><tr><th className="px-3 py-2 text-left">Mã</th><th className="px-3 py-2 text-left">Họ tên</th><th className="px-3 py-2 text-left">TA</th><th className="px-3 py-2 text-left">Vị trí</th><th className="px-3 py-2 text-left">Bước</th><th className="px-3 py-2" /></tr></thead>
              <tbody>
                {linked.map((c) => (
                  <tr key={c.id} className="border-t border-[#EEF1F6]">
                    <td className="px-3 py-1.5 font-mono text-xs" data-no-i18n>{c.candidate_code}</td>
                    <td className="px-3 py-1.5" data-no-i18n>{c.full_name}</td>
                    <td className="px-3 py-1.5" data-no-i18n>{c.pic}</td>
                    <td className="px-3 py-1.5" data-no-i18n>{c.position}</td>
                    <td className="px-3 py-1.5" data-no-i18n>{stage(c)}</td>
                    <td className="px-3 py-1.5 text-right">
                      <button className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline disabled:opacity-40" disabled={busy} onClick={() => void link([c.id], false)}><Unlink className="w-3.5 h-3.5" />Gỡ</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {hidden > 0 && <div className="px-3 py-2 text-xs text-slate-500 border-t border-[#EEF1F6]">Và {hidden} hồ sơ của TA khác (bạn không xem được chi tiết).</div>}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h4 className="text-sm font-bold text-[#0F1A3D]">Gắn thêm hồ sơ (cấp 3–5, hồ sơ bạn xem được)</h4>
        <div className="flex gap-2">
          <input className={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void search()} placeholder="Tên, mã hồ sơ hoặc vị trí" />
          <button className={BTN.outline} disabled={busy || q.trim().length < 2} onClick={() => void search()}><Search className="w-4 h-4" />Tìm</button>
          <button className={BTN.primary} disabled={busy || pick.size === 0} onClick={() => void link([...pick], true)}><Link2 className="w-4 h-4" />Gắn {pick.size || ''}</button>
        </div>
        {found && (candidates.length === 0 ? (
          <div className="text-sm text-slate-500">Không có hồ sơ nào khớp.</div>
        ) : (
          <div className="max-h-72 overflow-y-auto rounded-lg border border-[#E6EAF1]">
            <table className="w-full text-sm">
              <tbody>
                {candidates.map((c) => (
                  <tr key={c.id} className="border-t border-[#EEF1F6] first:border-t-0 hover:bg-slate-50 cursor-pointer" onClick={() => setPick((p) => { const n = new Set(p); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })}>
                    <td className="px-3 py-1.5 w-8"><input type="checkbox" readOnly checked={pick.has(c.id)} aria-label={`Chọn ${c.candidate_code}`} /></td>
                    <td className="px-3 py-1.5 font-mono text-xs" data-no-i18n>{c.candidate_code}</td>
                    <td className="px-3 py-1.5" data-no-i18n>{c.full_name}</td>
                    <td className="px-3 py-1.5" data-no-i18n>{c.position} {c.rank && `(${c.rank})`}</td>
                    <td className="px-3 py-1.5" data-no-i18n>{[c.dept, c.site].filter(Boolean).join(' · ')}</td>
                    <td className="px-3 py-1.5" data-no-i18n>{stage(c)}</td>
                    <td className="px-3 py-1.5 text-xs text-amber-700">{c.request_id ? 'Đang gắn yêu cầu khác' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>
      {msg && <div className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-red-700'}`}>{msg.text}</div>}
    </Modal>
  );
};

// ============ bảng ============
const ListTable: React.FC<{ views: HrView[]; total: HrSummary; onOpen: (v: HrView) => void; emptyHint?: string }> = ({ views, total, onOpen, emptyHint }) => (
  <div className="bg-white rounded-xl border border-[#E6EAF1] shadow-sm overflow-x-auto">
    <table className="w-full text-sm">
      <thead>
        <tr>
          {['Phòng ban', 'Miền', 'Đơn vị', 'Vị trí', 'Rank', 'Trạng thái', 'Cần', 'Ngày YC', 'Hạn', 'CV', 'R1', 'R2', 'Offer', 'OB', 'Chờ OB', 'GAP', 'Ghi chú'].map((h, i) => (
            <th key={h} className={`px-3 py-2.5 whitespace-nowrap ${i >= 6 && i <= 15 ? 'text-right' : 'text-left'}`}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr className="bg-[#F5F7FB] font-bold text-[#0F1A3D]">
          <td className="px-3 py-2" colSpan={6}>Tổng {total.requests} yêu cầu</td>
          <td className="px-3 py-2 text-right tabular-nums" data-no-i18n>{num(total.hc)}</td>
          <td colSpan={2} />
          <td className="px-3 py-2 text-right tabular-nums" data-no-i18n>{num(total.cvs)}</td>
          <td colSpan={2} />
          <td className="px-3 py-2 text-right tabular-nums" data-no-i18n>{num(total.offer)}</td>
          <td className="px-3 py-2 text-right tabular-nums" data-no-i18n>{num(total.joined)}</td>
          <td className="px-3 py-2 text-right tabular-nums" data-no-i18n>{num(total.waiting_ob)}</td>
          <td className="px-3 py-2 text-right tabular-nums" data-no-i18n>{num(total.gap)}</td>
          <td />
        </tr>
        {emptyHint && (
          <tr className="border-t border-[#EEF1F6]"><td className="px-3 py-6 text-center text-slate-500" colSpan={17}>{emptyHint}</td></tr>
        )}
        {views.map((v) => (
          <tr key={v.id} className="border-t border-[#EEF1F6] hover:bg-slate-50 cursor-pointer" onClick={() => onOpen(v)}>
            <td className="px-3 py-2 whitespace-nowrap" data-no-i18n>{v.dept || '–'}</td>
            <td className="px-3 py-2 whitespace-nowrap" data-no-i18n>{v.region || '–'}</td>
            <td className="px-3 py-2 whitespace-nowrap" data-no-i18n>{v.site || '–'}</td>
            <td className="px-3 py-2 font-semibold text-[#0F1A3D] min-w-[180px]" data-no-i18n>{v.position}</td>
            <td className="px-3 py-2 whitespace-nowrap" data-no-i18n>{v.rank || '–'}</td>
            <td className="px-3 py-2"><Chip s={v.status} /></td>
            <td className="px-3 py-2 text-right tabular-nums" data-no-i18n>{v.hc}</td>
            <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap" data-no-i18n>{ddmm(v.request_date)}</td>
            <td className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${v.on_time === false ? 'text-red-700 font-semibold' : ''}`} data-no-i18n>{ddmm(v.need_by)}</td>
            {[v.stats.cvs, v.stats.r1, v.stats.r2, v.stats.offer, v.stats.joined, v.stats.waiting_ob].map((n, i) => (
              <td key={i} className="px-3 py-2 text-right tabular-nums" data-no-i18n>{num(n)}</td>
            ))}
            <td className={`px-3 py-2 text-right tabular-nums font-semibold ${v.gap ? 'text-amber-700' : 'text-slate-400'}`} data-no-i18n>{num(v.gap)}</td>
            <td className="px-3 py-2 text-slate-600 max-w-[260px] truncate" title={v.remarks} data-no-i18n>{v.remarks}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const DeptTable: React.FC<{ rows: HrSummary[]; total: HrSummary }> = ({ rows, total }) => {
  const line = (s: HrSummary, isTotal = false) => (
    <tr key={s.key || '__total'} className={isTotal ? 'bg-[#F5F7FB] font-bold text-[#0F1A3D] border-t-2 border-[#D5DBE6]' : 'border-t border-[#EEF1F6]'}>
      <td className="px-3 py-2 font-semibold" data-no-i18n={!isTotal || undefined}>{isTotal ? 'Tổng' : s.key}</td>
      {[s.requests, s.open, s.hc, s.joined, s.waiting_ob, s.gap].map((n, i) => (
        <td key={i} className="px-3 py-2 text-right tabular-nums" data-no-i18n>{num(n)}</td>
      ))}
      <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap" data-no-i18n>{pct(s.on_time_rate)}{s.on_time_base ? <span className="text-xs text-slate-400"> /{s.on_time_base}</span> : null}</td>
      <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap" data-no-i18n>{days(s.ttf_avg)}</td>
      <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap" data-no-i18n>{pct(s.accept_rate)}{s.accept_base ? <span className="text-xs text-slate-400"> /{s.accept_base}</span> : null}</td>
    </tr>
  );
  return (
    <div className="bg-white rounded-xl border border-[#E6EAF1] shadow-sm overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr>
            {['Phòng ban', 'Yêu cầu', 'Đang mở', 'Cần tuyển', 'Đã nhận việc', 'Chờ OB', 'Còn thiếu', 'On time rate', 'Time to fill', 'Accept offer rate'].map((h, i) => (
              <th key={h} className={`px-3 py-2.5 whitespace-nowrap ${i ? 'text-right' : 'text-left'}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => line(r))}
          {line(total, true)}
        </tbody>
      </table>
      <p className="px-3 py-2 text-xs text-slate-500 border-t border-[#EEF1F6]">
        On time rate = yêu cầu đủ người trong hạn ÷ yêu cầu đã tới hạn hoặc đã đủ người (số nhỏ = số yêu cầu được tính; không tính Tạm dừng, Đã hủy, chưa ghi hạn).
        Time to fill = số ngày trung bình từ ngày yêu cầu tới ngày người cuối cùng nhận việc. Accept offer rate = nhận việc ÷ (nhận việc + từ chối offer); offer = đạt R2.
      </p>
    </div>
  );
};

// ============ màn hình ============
export const HiringRequestsView: React.FC<{ user: UserProfile }> = ({ user }) => {
  const isAdmin = user.role === 'admin';
  // Admin và TA (role pic) đều thêm / sửa / xóa yêu cầu; dán từ Google Sheets chỉ admin.
  const canEdit = isAdmin || user.role === 'pic';
  const today = localIso();
  const [rows, setRows] = useState<HrRow[]>([]);
  const [stats, setStats] = useState<HrStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice>(null);
  const [tab, setTab] = useState<'list' | 'dept'>('list');
  const [filter, setFilter] = useState<HrFilter>({ q: '', dept: '', region: '', status: '', year: '' });
  const [openId, setOpenId] = useState<number | null>(null);
  const [form, setForm] = useState<{ id: number | null; init: HrInput } | null>(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([hiringRequestService.list(), hiringRequestService.stats()]);
      setRows(r);
      setStats(s);
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const views = useMemo(() => buildViews(rows, stats, today), [rows, stats, today]);
  const shown = useMemo(() => filterViews(views, filter), [views, filter]);
  const total = useMemo(() => summarize(shown), [shown]);
  const byDept = useMemo(() => summarizeByDept(shown), [shown]);
  const opts = useMemo(() => {
    const uniq = (f: (v: HrView) => string) => [...new Set(views.map(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
    return { dept: uniq((v) => v.dept), region: uniq((v) => v.region), year: uniq((v) => v.request_date.slice(0, 4)).reverse() };
  }, [views]);
  const open = openId === null ? null : views.find((v) => v.id === openId) ?? null;

  useHeroKpis([
    { label: 'Yêu cầu đang mở', value: total.open },
    { label: 'Còn thiếu người', value: total.gap },
    { label: 'On time rate', value: pct(total.on_time_rate) },
    { label: 'Time to fill', value: days(total.ttf_avg) },
    { label: 'Accept offer rate', value: pct(total.accept_rate) },
  ]);

  const set = <K extends keyof HrFilter>(k: K, v: HrFilter[K]) => setFilter((f) => ({ ...f, [k]: v }));
  const save = async (v: HrInput) => {
    if (form?.id) await hiringRequestService.update(form.id, v);
    else await hiringRequestService.add(v);
    setForm(null);
    setNotice({ ok: true, text: form?.id ? 'Đã lưu yêu cầu.' : 'Đã thêm yêu cầu.' });
    await load();
  };
  const remove = async (v: HrView) => {
    if (!window.confirm(`Xóa yêu cầu "${v.position}"? Các hồ sơ đã gắn sẽ được gỡ (hồ sơ không bị xóa).`)) return;
    try {
      await hiringRequestService.remove(v.id);
      setOpenId(null);
      setNotice({ ok: true, text: 'Đã xóa yêu cầu.' });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    }
  };
  const editInput = (v: HrView): HrInput => ({
    dept: v.dept, region: v.region, site: v.site, position: v.position, rank: v.rank, hc: v.hc,
    request_date: v.request_date, need_by: v.need_by || '', state: v.state, remarks: v.remarks,
  });

  return (
    <div className="space-y-3">
      <FilterCard>
        <FilterField label="Tìm kiếm" className="w-60">
          <input className={FIELD} value={filter.q} onChange={(e) => set('q', e.target.value)} placeholder="Vị trí, đơn vị, ghi chú…" />
        </FilterField>
        <FilterField label="Phòng ban">
          <select className={FIELD} value={filter.dept} onChange={(e) => set('dept', e.target.value)}>
            <option value="">Tất cả</option>
            {opts.dept.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </FilterField>
        <FilterField label="Miền" className="w-32">
          <select className={FIELD} value={filter.region} onChange={(e) => set('region', e.target.value)}>
            <option value="">Tất cả</option>
            {opts.region.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </FilterField>
        <FilterField label="Trạng thái">
          <select className={FIELD} value={filter.status} onChange={(e) => set('status', e.target.value as HrStatus | '')}>
            <option value="">Tất cả</option>
            {(Object.keys(HR_STATUS_LABELS) as HrStatus[]).map((k) => <option key={k} value={k}>{HR_STATUS_LABELS[k]}</option>)}
          </select>
        </FilterField>
        <FilterField label="Năm yêu cầu" className="w-28">
          <select className={FIELD} value={filter.year} onChange={(e) => set('year', e.target.value)}>
            <option value="">Tất cả</option>
            {opts.year.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </FilterField>
        {canEdit && (
          <FilterActions>
            {isAdmin && <button className={BTN.outline} onClick={() => setImporting(true)}><ClipboardPaste className="w-4 h-4" />Dán từ Google Sheets</button>}
            <button className={BTN.primary} onClick={() => setForm({ id: null, init: emptyHrInput(today) })}><Plus className="w-4 h-4" />Thêm yêu cầu</button>
          </FilterActions>
        )}
      </FilterCard>

      {notice && (
        <div className={`text-sm rounded-lg px-3 py-2 border ${notice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-700'}`}>{notice.text}</div>
      )}

      <div className="flex gap-2 border-b border-[#E6EAF1]">
        <button className={subTab(tab === 'list')} onClick={() => setTab('list')}>Danh sách yêu cầu</button>
        <button className={subTab(tab === 'dept')} onClick={() => setTab('dept')}>Theo phòng ban</button>
      </div>

      {loading ? (
        <div className="text-sm text-slate-500 py-6 text-center">Đang tải...</div>
      ) : tab === 'list' ? (
        <ListTable
          views={shown}
          total={total}
          onOpen={(v) => setOpenId(v.id)}
          emptyHint={views.length === 0 ? (canEdit ? 'Chưa có yêu cầu nào. Bấm “Thêm yêu cầu” để bắt đầu.' : 'Chưa có yêu cầu nào. Admin hoặc TA sẽ nhập yêu cầu tuyển dụng.') : shown.length === 0 ? 'Không có yêu cầu nào khớp bộ lọc' : undefined}
        />
      ) : views.length === 0 ? (
        <EmptyState
          title="Chưa có yêu cầu tuyển dụng nào"
          hint={canEdit ? 'Thêm yêu cầu ở tab Danh sách yêu cầu để bắt đầu.' : 'Admin hoặc TA sẽ nhập các yêu cầu tuyển dụng.'}
        />
      ) : shown.length === 0 ? (
        <EmptyState kind="filtered" title="Không có yêu cầu nào khớp bộ lọc" />
      ) : (
        <DeptTable rows={byDept} total={total} />
      )}

      {open && !form && (
        <Detail
          view={open}
          isAdmin={canEdit}
          onClose={() => setOpenId(null)}
          onEdit={() => setForm({ id: open.id, init: editInput(open) })}
          onDelete={() => void remove(open)}
          onChanged={() => void load()}
        />
      )}
      {form && <RequestForm init={form.init} title={form.id ? 'Sửa yêu cầu tuyển' : 'Thêm yêu cầu tuyển'} onCancel={() => setForm(null)} onSave={save} />}
      {importing && (
        <ImportPanel
          hasData={rows.length > 0}
          onCancel={() => setImporting(false)}
          onDone={(m) => { setImporting(false); setNotice({ ok: true, text: m }); void load(); }}
        />
      )}
    </div>
  );
};
