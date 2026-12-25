// Tab "Hiring Operation" (task 17, migration 0053): JD và điều kiện từng vị trí theo site (sheet Hiring Operation).
// Danh sách gọn + bảng chi tiết khi bấm một dòng. Mọi tài khoản xem được; chỉ admin thêm / sửa / xóa / dán từ Google Sheets.
import { BTN, FIELD, FilterActions, FilterCard, FilterField, SEG, segBtn, LINK_BTN, FIELD_SM, AREA, Loading, CARD, rowAction, useSort, Banner } from './ui.tsx';
import { useHeroKpis } from './PageHero.tsx';
import { DataTable, FilterChips, type DataColumn, type FilterChipItem } from './DataTable.tsx';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, ClipboardPaste, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { EmptyState } from './EmptyState.tsx';
import { HiringOverview } from './HiringOverview.tsx';
import { HiringLookup } from './HiringLookup.tsx';
import type { UserProfile } from '../services/authService.ts';
import type { DropdownDataResponse } from '../services/candidateService.ts';
import { hiringOperationService } from '../services/hiringOperationService.ts';
import {
  HO_COLUMNS,
  HO_LABELS,
  HO_LONG,
  emptyHoInput,
  HO_BUCKET_LABELS,
  filterHoLookup,
  siteLabel,
  type HoLookupFilter,
  parseHoPaste, withDropListPosition,
  safeHref,
  type HoInput,
  type HoKey,
  type HoRow,
} from '../../../shared/hiringOperation.ts';
import { Modal, confirmDialog } from './overlay.tsx';

type Notice = { ok: boolean; text: string } | null;

const LINKS: HoKey[] = ['map_link', 'jd_link'];

const Value: React.FC<{ k: HoKey; v: string }> = ({ k, v }) => {
  if (!v) return <span className="text-slate-300">-</span>;
  const href = LINKS.includes(k) ? safeHref(v) : null;
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" className={`${LINK_BTN} inline-flex items-center gap-1 break-all`}>{v}<ExternalLink className="w-3 h-3 shrink-0" /></a>;
  return <span className="whitespace-pre-line break-words">{v}</span>;
};

const Detail: React.FC<{ row: HoRow; onClose: () => void }> = ({ row, onClose }) => (
  <Modal onClose={onClose} title={<>{row.position}{row.ranking ? ` (${row.ranking})` : ''}</>} subtitle={[row.dept, row.region, row.site].filter(Boolean).join(' · ')} size="lg" align="top" bodyClassName="space-y-3 p-5">
<dl className="grid grid-cols-1 sm:grid-cols-[170px_1fr] gap-x-3 gap-y-2 text-xs">
        {HO_COLUMNS.filter((k) => !['dept', 'region', 'site', 'position', 'ranking'].includes(k)).map((k) => (
          <React.Fragment key={k}>
            <dt className="text-slate-500">{HO_LABELS[k]}</dt>
            <dd className="text-slate-800"><Value k={k} v={row[k]} /></dd>
          </React.Fragment>
        ))}
      </dl>
</Modal>
);

const RowForm: React.FC<{ positions: string[]; init: HoInput; title: string; busy: boolean; onCancel: () => void; onSave: (v: HoInput) => void }> = ({ positions, init, title, busy, onCancel, onSave }) => {
  const [v, setV] = useState<HoInput>(init);
  const set = (k: HoKey) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  return (
    <Modal onClose={onCancel} title={title} size="xl" align="top" dismissable={false} bodyClassName="space-y-3 p-5">
<div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {HO_COLUMNS.filter((k) => !HO_LONG.includes(k)).map((k) => (
            <label key={k} className={`block ${k === 'address' || k === 'work_time' ? 'col-span-2' : ''}`}>
              <span className="block text-xs text-slate-600 mb-0.5">{HO_LABELS[k]}{k === 'position' ? ' *' : ''}</span>
              {k === 'position' && positions.length > 0 ? (
                <select className={`${FIELD_SM} w-full`} value={v.position} onChange={(e) => setV((s) => ({ ...s, position: e.target.value }))}>
                  <option value="">Chọn vị trí</option>
                  {v.position && !positions.includes(v.position) && <option value={v.position}>{v.position} (chưa có trong Drop-list)</option>}
                  {positions.map((p) => <option key={p} value={p} data-no-i18n>{p}</option>)}
                </select>
              ) : (
                <input className={`${FIELD_SM} w-full`} value={v[k]} onChange={set(k)} />
              )}
            </label>
          ))}
        </div>
        {HO_LONG.map((k) => (
          <label key={k} className="block">
            <span className="block text-xs text-slate-600 mb-0.5">{HO_LABELS[k]}</span>
            <textarea rows={k === 'requirements' ? 6 : 3} className={AREA} value={v[k]} onChange={set(k)} />
          </label>
        ))}
        <div className="flex gap-2 justify-end">
          <button className={BTN.outlineSm} onClick={onCancel}>Hủy</button>
          <button className={BTN.primarySm} disabled={busy || !v.position.trim()} onClick={() => onSave(v)}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
        </div>
</Modal>
  );
};

const ImportPanel: React.FC<{ positions: string[]; hasData: boolean; onDone: (msg: string) => void; onCancel: () => void }> = ({ positions, hasData, onDone, onCancel }) => {
  const [text, setText] = useState('');
  const [replace, setReplace] = useState(hasData);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const parsed = useMemo(() => parseHoPaste(text), [text]);

  const submit = async () => {
    if (replace && hasData && !(await confirmDialog(`Xóa toàn bộ dữ liệu hiện tại và nạp lại ${parsed.rows.length} dòng?`))) return;
    setBusy(true);
    setErr('');
    try {
      const n = await hiringOperationService.importRows(parsed.rows.map((r) => withDropListPosition(r, positions)), replace);
      onDone(`Đã nạp ${n} dòng${replace ? ' (thay toàn bộ)' : ''}.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border border-blue-200 bg-blue-50/40 rounded-lg p-3 space-y-2">
      <div className="text-xs font-semibold text-slate-700">Dán dữ liệu từ Google Sheets</div>
      <p className="text-xs text-slate-600">
        Trong sheet <b>Hiring Operation</b>, chọn vùng A:W (có thể kèm dòng tiêu đề), nhấn Ctrl+C rồi dán vào ô dưới.
        Ô gộp để trống Dept / Vùng / Site sẽ tự lấy từ dòng trước.
      </p>
      <textarea rows={6} className={`${AREA} font-mono`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Dán vào đây..." />
      {text.trim() && (
        <div className="text-xs text-slate-700">
          Đọc được <b>{parsed.rows.length}</b> dòng.
          {parsed.skipped.length > 0 && (
            <span className="text-amber-700"> Bỏ {parsed.skipped.length} dòng ({parsed.skipped.slice(0, 5).map((s) => `dòng ${s.line}: ${s.reason}`).join('; ')}{parsed.skipped.length > 5 ? '...' : ''}).</span>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="inline-flex items-center gap-1"><input type="radio" checked={replace} onChange={() => setReplace(true)} /> Thay toàn bộ dữ liệu</label>
        <label className="inline-flex items-center gap-1"><input type="radio" checked={!replace} onChange={() => setReplace(false)} /> Thêm vào cuối</label>
      </div>
      {err && <div className="text-xs text-red-700">{err}</div>}
      <div className="flex gap-2 justify-end">
        <button className={BTN.outlineSm} onClick={onCancel}>Hủy</button>
        <button className={BTN.primarySm} disabled={busy || parsed.rows.length === 0} onClick={() => void submit()}>{busy ? 'Đang nạp...' : 'Nạp dữ liệu'}</button>
      </div>
    </div>
  );
};

const NO_FILTER: HoLookupFilter = { bucket: '', rank: '', dept: '', site: '', q: '' };

export const HiringOperationView: React.FC<{ user: UserProfile; dropdowns: DropdownDataResponse }> = ({ user, dropdowns }) => {
  const positions = useMemo(() => (dropdowns.lists.position || []).filter((o) => o.active).map((o) => o.value), [dropdowns]);
  const isAdmin = user.role === 'admin';
  const [rawRows, setRows] = useState<HoRow[]>([]);
  const rows = useMemo(() => rawRows.map((r) => withDropListPosition(r, positions)), [rawRows, positions]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [filter, setFilter] = useState<HoLookupFilter>(NO_FILTER);
  const [detail, setDetail] = useState<HoRow | null>(null);
  const [form, setForm] = useState<{ id: number | null; init: HoInput } | null>(null);
  const [importing, setImporting] = useState(false);
  const [mode, setMode] = useState<'overview' | 'search' | 'table'>('overview');
  const [selId, setSelId] = useState<number | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try { setRows(await hiringOperationService.list()); }
    catch (e) { setNotice({ ok: false, text: (e as Error).message }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const uniq = (vals: string[]) => [...new Set(vals.filter(Boolean))].sort((x, y) => x.localeCompare(y, 'vi'));
  const ranks = useMemo(() => uniq(rows.map((r) => r.ranking)), [rows]);
  const depts = useMemo(() => uniq(rows.map((r) => r.dept)), [rows]);
  const sites = useMemo(() => uniq(rows.map((r) => siteLabel(r))), [rows]);
  const list = useMemo(() => filterHoLookup(rows, filter), [rows, filter]);
  const table = useSort(list, (r, k: string) => r[HO_COLUMNS[Number(k.slice(1))]]);
  const toInput = (r: HoRow): HoInput => Object.fromEntries(HO_COLUMNS.map((k) => [k, r[k]])) as HoInput;

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setNotice(null);
    try { setNotice({ ok: true, text: await fn() }); setForm(null); await reload(); }
    catch (e) { setNotice({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };

  const askDelete = async (r: HoRow) => {
    if (!(await confirmDialog(`Xóa dòng "${r.position}" (${r.site})?`))) return;
    void run(async () => { await hiringOperationService.remove(r.id); return 'Đã xóa dòng.'; });
  };

  // key "#i": giữ độ rộng và cột ẩn người dùng đã lưu từ trước.
  const columns: DataColumn<HoRow>[] = HO_COLUMNS.map((k, i) => ({
    key: `#${i}`,
    header: HO_LABELS[k],
    pinned: k === 'position',
    cell: (r) => (HO_LONG.includes(k)
      ? <div className="line-clamp-4 whitespace-pre-line break-words">{r[k]}</div>
      : <div className="whitespace-normal"><Value k={k} v={r[k]} /></div>),
    cellProps: (r) => ({
      className: `align-top ${k === 'position' ? '' : HO_LONG.includes(k) ? 'min-w-[280px] max-w-[380px]' : 'min-w-[110px]'}`,
      title: HO_LONG.includes(k) ? r[k] || undefined : undefined,
      onClick: LINKS.includes(k) ? (e) => e.stopPropagation() : undefined,
    }),
  }));
  const setF = (k: keyof HoLookupFilter) => setFilter((f) => ({ ...f, [k]: '' }));
  const chips: FilterChipItem[] = [
    ...(filter.q.trim() ? [{ key: 'q', label: 'Tìm', value: filter.q.trim(), raw: true, onRemove: () => setF('q') }] : []),
    ...(filter.rank ? [{ key: 'rank', label: 'Rank', value: filter.rank, raw: true, onRemove: () => setF('rank') }] : []),
    ...(filter.dept ? [{ key: 'dept', label: 'Dept', value: filter.dept, raw: true, onRemove: () => setF('dept') }] : []),
    ...(filter.site ? [{ key: 'site', label: 'Site', value: filter.site, raw: true, onRemove: () => setF('site') }] : []),
    ...(filter.bucket ? [{ key: 'bucket', label: 'Vùng', value: HO_BUCKET_LABELS.find((b) => b.id === filter.bucket)?.label ?? filter.bucket, onRemove: () => setF('bucket') }] : []),
  ];
  // Giao diện mới: số vị trí lên đầu trang.
  useHeroKpis([
    { label: 'Vị trí đang xem', value: list.length },
    { label: 'Tổng vị trí', value: rows.length },
  ]);
  return (
    <div className="space-y-3">
      <div data-tour="ho-filters">
      <FilterCard>
        <FilterField label="Tìm kiếm" className="w-64">
          <input className={FIELD} placeholder="Vị trí, site, phòng ban, lương..." value={filter.q}
            onChange={(e) => setFilter((f) => ({ ...f, q: e.target.value }))} />
        </FilterField>
        <FilterField label="Rank" className="w-36">
          <select className={FIELD} value={filter.rank} onChange={(e) => setFilter((f) => ({ ...f, rank: e.target.value }))}>
            <option value="">Mọi Rank</option>{ranks.map((r) => <option key={r}>{r}</option>)}
          </select>
        </FilterField>
        <FilterField label="Dept">
          <select className={FIELD} value={filter.dept} onChange={(e) => setFilter((f) => ({ ...f, dept: e.target.value }))}>
            <option value="">Mọi Dept</option>{depts.map((d) => <option key={d}>{d}</option>)}
          </select>
        </FilterField>
        <FilterField label="Site">
          <select className={FIELD} value={filter.site} onChange={(e) => setFilter((f) => ({ ...f, site: e.target.value }))}>
            <option value="">Mọi site</option>{sites.map((s) => <option key={s}>{s}</option>)}
          </select>
        </FilterField>
        <FilterActions>
          <button className={BTN.outline} onClick={() => void reload()}>Tải lại</button>
          {isAdmin && (
            <>
              <button data-tour="ho-import" className={BTN.outline} onClick={() => setImporting((v) => !v)}><ClipboardPaste className="w-4 h-4" /> Dán từ Sheets</button>
              <button className={BTN.primary} onClick={() => setForm({ id: null, init: emptyHoInput() })}><Plus className="w-4 h-4" /> Thêm dòng</button>
            </>
          )}
        </FilterActions>
        <div className="w-full flex flex-wrap items-center gap-2">
        <div className={SEG} role="tablist">
          {([['overview', 'Tổng quát'], ['search', 'Chi tiết'], ['table', 'Bảng']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => setMode(id)}
              className={segBtn(mode === id)}>{label}</button>
          ))}
        </div>
        <div className={SEG}>
          {HO_BUCKET_LABELS.map((b) => (
            <button key={b.id} type="button" onClick={() => setFilter((f) => ({ ...f, bucket: b.id }))}
              className={segBtn(filter.bucket === b.id)}>{b.label}</button>
          ))}
        </div>
        </div>
      </FilterCard>
      </div>
      <FilterChips items={chips} onClear={() => setFilter(NO_FILTER)} />
      {notice && <Banner tone={notice.ok ? 'success' : 'error'}>{notice.text}</Banner>}
      {importing && isAdmin && (
        <ImportPanel positions={positions} hasData={rows.length > 0} onCancel={() => setImporting(false)}
          onDone={(msg) => { setImporting(false); setNotice({ ok: true, text: msg }); void reload(); }} />
      )}
      {loading ? (
        <Loading />
      ) : rows.length === 0 ? (
        <div className={CARD}>
          <EmptyState
            kind={isAdmin ? 'empty' : 'no_access'}
            icon={Building2}
            title="Chưa có dữ liệu Hiring Operation."
            hint={isAdmin ? undefined : 'Liên hệ admin để nạp dữ liệu.'}
            actions={isAdmin && !importing ? [{ label: 'Dán từ Sheets', icon: ClipboardPaste, onClick: () => setImporting(true) }] : []}
          />
        </div>
      ) : mode === 'overview' ? (
        <HiringOverview list={list} onOpen={(r) => { setSelId(r.id); setMode('search'); }} />
      ) : mode === 'search' ? (
        <HiringLookup list={list} all={rows} selId={selId} onSelect={setSelId} isAdmin={isAdmin}
          onEdit={(r) => setForm({ id: r.id, init: toInput(r) })}
          onAddSameSite={(r) => setForm({ id: null, init: { ...emptyHoInput(), dept: r.dept, region: r.region, site: r.site, address: r.address, map_link: r.map_link } })}
          onDelete={askDelete} />
      ) : (
        <div className={CARD}>
          <DataTable<HoRow>
            id="hiring_operation"
            sort={table.tools(HO_COLUMNS.map((_, i) => `#${i}`))}
            rows={table.sorted}
            columns={columns}
            rowKey={(r) => r.id}
            empty={{ kind: 'filtered', title: 'Không có vị trí nào khớp bộ lọc.', actions: [{ label: 'Xóa bộ lọc', onClick: () => setFilter(NO_FILTER) }] }}
            actionsKey="_act"
            actions={isAdmin ? (r) => [
              { label: 'Sửa', icon: <Pencil className="w-3.5 h-3.5" />, quick: true, onClick: () => setForm({ id: r.id, init: toInput(r) }) },
              { label: 'Xóa', icon: <Trash2 className="w-3.5 h-3.5" />, onClick: () => void askDelete(r) },
            ] : undefined}
            actionsLabel={(r) => `Thao tác: ${r.position}`}
            rowProps={(r) => ({ ...rowAction(() => setDetail(r)), className: `cursor-pointer ${r.active ? '' : '[&>td>*]:opacity-50'}` })}
            maxHeight="max(360px, calc(100dvh - 140px))"
          />
        </div>
      )}
      {detail && <Detail row={detail} onClose={() => setDetail(null)} />}
      {form && (
        <RowForm positions={positions} init={form.init} busy={busy} title={form.id === null ? 'Thêm dòng Hiring Operation' : 'Sửa dòng Hiring Operation'}
          onCancel={() => setForm(null)}
          onSave={(v) => void run(async () => {
            if (form.id === null) await hiringOperationService.add(v);
            else await hiringOperationService.update(form.id, v);
            return 'Đã lưu.';
          })} />
      )}
    </div>
  );
};
