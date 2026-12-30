// Task 38 – tab "Yêu cầu tuyển dụng" (migration 0069): theo dõi yêu cầu tuyển khối văn phòng / quản lý (cấp 3–5) theo
// phòng ban. Số phễu tự đếm từ hồ sơ được gắn vào yêu cầu; 3 chỉ số On time rate, Time to fill, Accept offer rate
// (định nghĩa: shared/hiringRequests.ts). Mọi tài khoản xem; admin thêm / sửa / xóa / dán từ Google Sheets;
// TA gắn hồ sơ của mình vào yêu cầu.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardPaste, Link2, Pencil, Plus, Search, Trash2, Unlink } from 'lucide-react';
import { BTN, FIELD, FilterActions, FilterCard, FilterField, subTab, AREA, LINK_DANGER, Loading, H, CARD, useSort, rowAction, Banner } from './ui.tsx';
import { useHeroKpis } from './PageHero.tsx';
import { EmptyState } from './EmptyState.tsx';
import { DataTable, FilterChips, type DataColumn, type FilterChipItem } from './DataTable.tsx';
import type { RowAction } from './RowActionsMenu.tsx';
import { ToneChip, type Tone } from './StatusChip.tsx';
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
import { Modal, confirmDialog } from './overlay.tsx';

type Notice = { ok: boolean; text: string } | null;

const TONE: Record<HrStatus, Tone> = {
  sourcing: 'other',
  interviewing: 'info',
  waiting_ob: 'wait',
  filled: 'ok',
  hold: 'hold',
  canceled: 'fail',
};
const Chip: React.FC<{ s: HrStatus }> = ({ s }) => <ToneChip tone={TONE[s]}>{HR_STATUS_LABELS[s]}</ToneChip>;

const ddmm = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '–');
const num = (n: number) => (n ? n.toLocaleString('vi-VN') : '–');
const days = (n: number | null) => (n === null ? '–' : `${n} ngày`);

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
      <input className={FIELD} value={v[k]} onChange={(e) => set(k, e.target.value)} />
    </label>
  );
  return (
    <Modal title={title} onClose={onCancel} size="lg" align="top" dismissable={false} bodyClassName="space-y-4 p-5">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {text('position', 'Vị trí *', 'col-span-2')}
        {text('rank', 'Rank')}
        {text('dept', 'Phòng ban (Function)')}
        {text('region', 'Miền')}
        {text('site', 'Đơn vị (Unit)')}
        <label className="block">
          <span className="block text-xs text-slate-600 mb-1">Số người cần tuyển</span>
          <input type="number" min={1} max={500} className={FIELD} value={v.hc} onChange={(e) => set('hc', Math.max(1, Math.min(500, Number(e.target.value) || 1)))} />
        </label>
        <label className="block">
          <span className="block text-xs text-slate-600 mb-1">Ngày yêu cầu *</span>
          <input type="date" className={FIELD} value={v.request_date} onChange={(e) => set('request_date', e.target.value)} />
        </label>
        <label className="block">
          <span className="block text-xs text-slate-600 mb-1">Hạn cần có người</span>
          <input type="date" className={FIELD} value={v.need_by} onChange={(e) => set('need_by', e.target.value)} />
        </label>
        <label className="block">
          <span className="block text-xs text-slate-600 mb-1">Tình trạng</span>
          <select className={FIELD} value={v.state} onChange={(e) => set('state', e.target.value as HrState)}>
            {(Object.keys(HR_STATE_LABELS) as HrState[]).map((k) => <option key={k} value={k}>{HR_STATE_LABELS[k]}</option>)}
          </select>
        </label>
        <label className="block col-span-2 sm:col-span-3">
          <span className="block text-xs text-slate-600 mb-1">Ghi chú</span>
          <textarea rows={3} className={AREA} value={v.remarks} onChange={(e) => set('remarks', e.target.value)} />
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
    if (replace && hasData && !(await confirmDialog(`Xóa toàn bộ yêu cầu hiện tại (kể cả hồ sơ đã gắn) và nạp lại ${parsed.rows.length} dòng?`))) return;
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
    <Modal title="Dán yêu cầu tuyển từ Google Sheets" onClose={onCancel} size="lg" align="top" dismissable={false} bodyClassName="space-y-4 p-5">
      <p className="text-sm text-slate-600">
        Trong file theo dõi tuyển dụng BO, chọn cả bảng (nên kèm dòng tiêu đề <b>No, Function, Region, Unit, Position…</b>), nhấn Ctrl+C rồi dán vào ô dưới.
        Hệ thống lấy Phòng ban, Miền, Đơn vị, Vị trí, Rank, Số người, Ngày yêu cầu, Hạn, Ghi chú; trạng thái Hold thành Tạm dừng.
        Các cột CV, R1, R2, Offer, OB… không lấy: hệ thống tự đếm từ hồ sơ được gắn.
      </p>
      <textarea rows={8} className={`${AREA} font-mono`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Dán vào đây..." />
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
    <Modal title={`${view.position}${view.rank ? ` (${view.rank})` : ''}`} onClose={onClose} size="xl" align="top" bodyClassName="space-y-4 p-5">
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
          <div key={l} className="rounded-lg border border-line py-2">
            <div className="text-2xs text-slate-500">{l}</div>
            <div className="text-lg font-extrabold text-ink tabular-nums" data-no-i18n>{n}</div>
          </div>
        ))}
      </div>
      <div className="text-sm text-slate-600">
        Đủ người: <b data-no-i18n>{ddmm(view.filled_on)}</b> · Time to fill: <b>{days(view.ttf)}</b> · Đúng hạn: <b>{view.on_time === null ? '–' : view.on_time ? 'Có' : 'Không'}</b>
      </div>

      <section className="space-y-2">
        <h4 className={H.card}>Hồ sơ đã gắn</h4>
        {linked === null ? (
          <Loading />
        ) : linked.length === 0 && hidden === 0 ? (
          <div className="text-sm text-slate-500">Chưa gắn hồ sơ nào. Tìm hồ sơ ở phần dưới để gắn.</div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="tbl w-full">
              <thead><tr><th className="px-3 py-2 text-left">Mã</th><th className="px-3 py-2 text-left">Họ tên</th><th className="px-3 py-2 text-left">TA</th><th className="px-3 py-2 text-left">Vị trí</th><th className="px-3 py-2 text-left">Bước</th><th className="px-3 py-2" /></tr></thead>
              <tbody>
                {linked.map((c) => (
                  <tr key={c.id} className="border-t border-line">
                    <td className="px-3 py-1.5 font-mono text-xs" data-no-i18n>{c.candidate_code}</td>
                    <td className="px-3 py-1.5" data-no-i18n>{c.full_name}</td>
                    <td className="px-3 py-1.5" data-no-i18n>{c.pic}</td>
                    <td className="px-3 py-1.5" data-no-i18n>{c.position}</td>
                    <td className="px-3 py-1.5" data-no-i18n>{stage(c)}</td>
                    <td className="px-3 py-1.5 text-right">
                      <button className={`${LINK_DANGER} inline-flex items-center gap-1 text-xs`} disabled={busy} onClick={() => void link([c.id], false)}><Unlink className="w-3.5 h-3.5" />Gỡ</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {hidden > 0 && <div className="px-3 py-2 text-xs text-slate-500 border-t border-line">Và {hidden} hồ sơ của TA khác (bạn không xem được chi tiết).</div>}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h4 className={H.card}>Gắn thêm hồ sơ (cấp 3–5, hồ sơ bạn xem được)</h4>
        <div className="flex gap-2">
          <input className={FIELD} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void search()} placeholder="Tên, mã hồ sơ hoặc vị trí" />
          <button className={BTN.outline} disabled={busy || q.trim().length < 2} onClick={() => void search()}><Search className="w-4 h-4" />Tìm</button>
          <button className={BTN.primary} disabled={busy || pick.size === 0} onClick={() => void link([...pick], true)}><Link2 className="w-4 h-4" />Gắn {pick.size || ''}</button>
        </div>
        {found && (candidates.length === 0 ? (
          <div className="text-sm text-slate-500">Không có hồ sơ nào khớp.</div>
        ) : (
          <div className="max-h-72 overflow-y-auto rounded-lg border border-line">
            <table className="tbl w-full">
              <tbody>
                {candidates.map((c) => (
                  <tr key={c.id} className="border-t border-line first:border-t-0 hover:bg-slate-50 cursor-pointer" onClick={() => setPick((p) => { const n = new Set(p); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })}>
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
      {msg && <Banner tone={msg.ok ? 'success' : 'error'}>{msg.text}</Banner>}
    </Modal>
  );
};

// ============ bảng ============
type TableState = Pick<React.ComponentProps<typeof DataTable>, 'failed' | 'empty'>;
type ListKey = 'dept' | 'region' | 'site' | 'position' | 'rank' | 'status' | 'hc' | 'request_date' | 'need_by' | 'cvs' | 'r1' | 'r2' | 'offer' | 'joined' | 'waiting_ob' | 'gap' | 'remarks';
const LIST_COLS: [ListKey, string][] = [
  ['dept', 'Phòng ban'], ['region', 'Miền'], ['site', 'Đơn vị'], ['position', 'Vị trí'], ['rank', 'Rank'], ['status', 'Trạng thái'], ['hc', 'Cần'],
  ['request_date', 'Ngày YC'], ['need_by', 'Hạn'], ['cvs', 'CV'], ['r1', 'R1'], ['r2', 'R2'], ['offer', 'Offer'], ['joined', 'OB'], ['waiting_ob', 'Chờ OB'], ['gap', 'GAP'], ['remarks', 'Ghi chú'],
];
const listValue = (v: HrView, k: ListKey): unknown =>
  k === 'cvs' || k === 'r1' || k === 'r2' || k === 'offer' || k === 'joined' || k === 'waiting_ob' ? v.stats[k] : k === 'status' ? HR_STATUS_LABELS[v.status] : v[k];

const NO_FILTER: HrFilter = { q: '', dept: '', region: '', status: '', year: '' };
const NUM_CELL = 'tabular-nums';
const ListTable: React.FC<{ views: HrView[]; total: HrSummary; onOpen: (v: HrView) => void; loading: boolean; failed: TableState['failed']; empty: TableState['empty']; actions?: (v: HrView) => RowAction[] }> = ({ views, total, onOpen, loading, failed, empty, actions }) => {
  const { sorted, tools } = useSort(views, listValue);
  const totals: Partial<Record<ListKey, React.ReactNode>> = {
    position: `Tổng ${total.requests} yêu cầu`, hc: num(total.hc), cvs: num(total.cvs), offer: num(total.offer), joined: num(total.joined), waiting_ob: num(total.waiting_ob), gap: num(total.gap),
  };
  const cell = (v: HrView, k: ListKey): React.ReactNode => {
    switch (k) {
      case 'position': return <div className="whitespace-normal">{v.position}</div>;
      case 'status': return <Chip s={v.status} />;
      case 'hc': return v.hc;
      case 'request_date': return ddmm(v.request_date);
      case 'need_by': return ddmm(v.need_by);
      case 'gap': return num(v.gap);
      case 'remarks': return v.remarks;
      case 'dept': case 'region': case 'site': case 'rank': return v[k] || '–';
      default: return num(v.stats[k]);
    }
  };
  const columns: DataColumn<HrView>[] = LIST_COLS.map(([k, header], i) => ({
    key: k, header, raw: k !== 'status', pinned: k === 'position', align: i >= 6 && i <= 15 ? 'right' : undefined, total: totals[k],
    cell: (v) => cell(v, k),
    cellProps: (v) => ({
      title: k === 'remarks' ? v.remarks : undefined,
      className: k === 'need_by' ? `${NUM_CELL} ${v.on_time === false ? 'text-red-700 font-semibold' : ''}`
        : k === 'gap' ? `${NUM_CELL} font-semibold ${v.gap ? 'text-amber-700' : 'text-slate-400'}`
          : k === 'remarks' ? 'text-slate-600 max-w-[260px] truncate' : i >= 6 ? NUM_CELL : '',
    }),
  }));
  return (
    <div className={CARD}>
      <DataTable<HrView>
        id="hiring_requests" sort={tools(LIST_COLS.map(([k]) => k))} totals="top"
        rows={sorted} columns={columns} rowKey={(v) => v.id} loading={loading} failed={failed} empty={empty}
        actions={actions} actionsLabel={(v) => `Thao tác: ${v.position}`}
        rowProps={(v) => ({ ...rowAction(() => onOpen(v)), className: 'cursor-pointer' })}
        maxHeight="max(360px, calc(100dvh - 140px))"
      />
    </div>
  );
};

type DeptKey = 'key' | 'requests' | 'open' | 'hc' | 'joined' | 'waiting_ob' | 'gap' | 'on_time_rate' | 'ttf_avg' | 'accept_rate';
const DEPT_COLS: [DeptKey, string][] = [
  ['key', 'Phòng ban'], ['requests', 'Yêu cầu'], ['open', 'Đang mở'], ['hc', 'Cần tuyển'], ['joined', 'Đã nhận việc'], ['waiting_ob', 'Chờ OB'], ['gap', 'Còn thiếu'],
  ['on_time_rate', 'On time rate'], ['ttf_avg', 'Time to fill'], ['accept_rate', 'Accept offer rate'],
];
const deptCell = (s: HrSummary, k: DeptKey): React.ReactNode => {
  const base = (n: number) => (n ? <span className="text-xs text-slate-400"> /{n}</span> : null);
  if (k === 'key') return s.key;
  if (k === 'on_time_rate') return <>{pct(s.on_time_rate)}{base(s.on_time_base)}</>;
  if (k === 'ttf_avg') return days(s.ttf_avg);
  if (k === 'accept_rate') return <>{pct(s.accept_rate)}{base(s.accept_base)}</>;
  return num(s[k]);
};

const DeptTable: React.FC<{ rows: HrSummary[]; total: HrSummary }> = ({ rows, total }) => {
  const { sorted, tools } = useSort(rows, (s, k: DeptKey) => s[k]);
  return (
    <div className={CARD}>
      <DataTable<HrSummary>
        id="hiring_requests_dept" sort={tools(DEPT_COLS.map(([k]) => k))} totals="bottom"
        rows={sorted} rowKey={(s) => s.key} empty={{ kind: 'filtered', title: 'Không có yêu cầu nào khớp bộ lọc' }}
        columns={DEPT_COLS.map(([k, header], i) => ({
          key: k, header, raw: true, pinned: i === 0, align: i ? 'right' : undefined, cell: (s) => deptCell(s, k),
          cellProps: () => ({ className: i ? NUM_CELL : '' }), total: i ? deptCell(total, k) : 'Tổng',
        }))}
      />
      <p className="px-3 py-2 text-xs text-slate-500 border-t border-line">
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
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [tab, setTab] = useState<'list' | 'dept'>('list');
  const [filter, setFilter] = useState<HrFilter>(NO_FILTER);
  const [openId, setOpenId] = useState<number | null>(null);
  const [form, setForm] = useState<{ id: number | null; init: HrInput } | null>(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([hiringRequestService.list(), hiringRequestService.stats()]);
      setRows(r);
      setStats(s);
      setLoadFailed(false);
    } catch (e) {
      setLoadFailed(true);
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
  const chips: FilterChipItem[] = ([
    ['q', 'Tìm', filter.q.trim()], ['dept', 'Phòng ban', filter.dept], ['region', 'Miền', filter.region],
    ['status', 'Trạng thái', filter.status && HR_STATUS_LABELS[filter.status]], ['year', 'Năm yêu cầu', filter.year],
  ] as const).filter(([, , v]) => v).map(([k, label, value]) => ({ key: k, label, value, raw: k !== 'status', onRemove: () => set(k, '') }));
  const save = async (v: HrInput) => {
    if (form?.id) await hiringRequestService.update(form.id, v);
    else await hiringRequestService.add(v);
    setForm(null);
    setNotice({ ok: true, text: form?.id ? 'Đã lưu yêu cầu.' : 'Đã thêm yêu cầu.' });
    await load();
  };
  const remove = async (v: HrView) => {
    if (!(await confirmDialog(`Xóa yêu cầu "${v.position}"? Các hồ sơ đã gắn sẽ được gỡ (hồ sơ không bị xóa).`))) return;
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
            {isAdmin && <button data-tour="hir-import" className={BTN.outline} onClick={() => setImporting(true)}><ClipboardPaste className="w-4 h-4" />Dán từ Google Sheets</button>}
            <button data-tour="hir-add" className={BTN.primary} onClick={() => setForm({ id: null, init: emptyHrInput(today) })}><Plus className="w-4 h-4" />Thêm yêu cầu</button>
          </FilterActions>
        )}
      </FilterCard>

      {notice && (
        <Banner tone={notice.ok ? 'success' : 'error'}>{notice.text}</Banner>
      )}

      <div className="flex gap-2 border-b border-line">
        <button className={subTab(tab === 'list')} onClick={() => setTab('list')}>Danh sách yêu cầu</button>
        <button className={subTab(tab === 'dept')} onClick={() => setTab('dept')}>Theo phòng ban</button>
      </div>

      <FilterChips items={chips} onClear={() => setFilter(NO_FILTER)} />

      {tab === 'list' ? (
        <ListTable
          views={shown}
          total={total}
          onOpen={(v) => setOpenId(v.id)}
          loading={loading}
          failed={loadFailed && rows.length === 0 ? { title: 'Không tải được yêu cầu tuyển dụng', onRetry: () => { setLoading(true); void load(); } } : null}
          empty={views.length === 0
            ? { title: canEdit ? 'Chưa có yêu cầu nào. Bấm “Thêm yêu cầu” để bắt đầu.' : 'Chưa có yêu cầu nào. Admin hoặc TA sẽ nhập yêu cầu tuyển dụng.' }
            : { kind: 'filtered', title: 'Không có yêu cầu nào khớp bộ lọc', actions: [{ label: 'Xóa bộ lọc', onClick: () => setFilter(NO_FILTER) }] }}
          actions={canEdit ? (v) => [
            { label: 'Sửa', icon: <Pencil className="w-3.5 h-3.5" />, quick: true, onClick: () => setForm({ id: v.id, init: editInput(v) }) },
            { label: 'Xóa', icon: <Trash2 className="w-3.5 h-3.5" />, onClick: () => void remove(v) },
          ] : undefined}
        />
      ) : loading ? (
        <Loading />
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
