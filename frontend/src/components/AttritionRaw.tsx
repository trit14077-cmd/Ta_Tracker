// Tab Attrition > Data raw: danh sách người nghỉ việc. Upload chỉ thêm ca chưa có và điền ô còn trống; ô khác nhau thì giữ số cũ và báo ra.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UserMinus } from 'lucide-react';
import { ATTRITION_FIELDS, blanksOf, labelOf, parseAttrition, planMerge, tenureOf, type AttritionField, type CaseConflict, type MergePlan, type SavedCase, type SkippedRow } from '../../../shared/attrition.ts';
import { attritionService } from '../services/attritionService.ts';
import { EmptyState } from './EmptyState.tsx';
import { Banner, BTN, CARD, FIELD, FilterField, H, LINK_BTN, Loading, Pagination, TH } from './ui.tsx';

const DATES = new Set<string>(ATTRITION_FIELDS.filter((f) => 'date' in f).map((f) => f.key));
const show = (key: AttritionField, v: string) => (DATES.has(key) && v ? v.split('-').reverse().join('/') : v);
const monthKey = (c: SavedCase) => c.leave_date.slice(0, 7);
const PAGE = 100;

interface Pending { file: string; plan: MergePlan; skipped: SkippedRow[] }

export function AttritionRaw({ isAdmin }: { isAdmin: boolean }) {
  const [rows, setRows] = useState<SavedCase[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [conflicts, setConflicts] = useState<CaseConflict[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [q, setQ] = useState('');
  const [month, setMonth] = useState('');
  const [site, setSite] = useState('');
  const [missing, setMissing] = useState(false);
  const [page, setPage] = useState(1);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError(null);
    try { setRows(await attritionService.list()); } catch (e) { setError((e as Error).message); setRows([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => setPage(1), [q, month, site, missing]);

  const months = useMemo(() => [...new Set((rows ?? []).map(monthKey))].sort().reverse(), [rows]);
  const sites = useMemo(() => [...new Set((rows ?? []).map((r) => r.site).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')), [rows]);
  const shown = useMemo(() => {
    const k = q.normalize('NFC').trim().toLowerCase();
    return (rows ?? []).filter((r) => (!month || monthKey(r) === month) && (!site || r.site === site) && (!missing || blanksOf(r).length > 0)
      && (!k || `${r.emp_code} ${r.full_name} ${r.job_title}`.toLowerCase().includes(k)));
  }, [rows, q, month, site, missing]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try { await work(); } catch (e) { setNote({ tone: 'error', text: (e as Error).message }); } finally { setBusy(false); }
  };
  const read = (file: File) => run(async () => {
    setPending(null);
    setConflicts([]);
    const parsed = parseAttrition(await attritionService.readFile(file));
    if (parsed.missing.length) throw new Error(`File thiếu cột: ${parsed.missing.join(', ')}.`);
    // Lấy lại danh sách mới nhất trước khi so, phòng người khác vừa upload.
    const saved = await attritionService.list();
    setRows(saved);
    setPending({ file: file.name, plan: planMerge(saved, parsed.cases), skipped: parsed.skipped });
  });
  const save = (p: Pending) => run(async () => {
    const r = await attritionService.merge(p.plan);
    setConflicts(p.plan.conflicts);
    setPending(null);
    setNote({ tone: 'success', text: `Đã thêm ${r.added} ca mới, điền thêm thông tin cho ${r.filled} ca.` });
    await load();
  });
  const accept = (c: CaseConflict) => run(async () => {
    await attritionService.setField(c.id, c.field, c.now);
    setConflicts((list) => list.filter((x) => x !== c));
    await load();
  });

  if (rows === null) return <Loading>Đang tải danh sách nghỉ việc…</Loading>;

  const conflictTable = (list: CaseConflict[], act: boolean) => (
    <div className="max-h-72 overflow-auto">
      <table className="w-full text-xs">
        <thead><tr>{['Mã NV', 'Họ và tên', 'Cột', 'Đang có', 'File mới', ...(act ? [''] : [])].map((h, i) => <th key={i} className={TH}>{h}</th>)}</tr></thead>
        <tbody>{list.map((c) => (
          <tr key={`${c.id}-${c.field}-${c.now}`} className="border-b border-line">
            <td className="px-2 py-1.5">{c.emp_code}</td><td className="px-2 py-1.5" data-no-i18n>{c.full_name}</td><td className="px-2 py-1.5">{labelOf(c.field)}</td>
            <td className="px-2 py-1.5" data-no-i18n>{show(c.field, c.old)}</td><td className="px-2 py-1.5 font-semibold" data-no-i18n>{show(c.field, c.now)}</td>
            {act && <td className="px-2 py-1.5"><button type="button" className={LINK_BTN} disabled={busy} onClick={() => void accept(c)}>Lấy số mới</button></td>}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
  const plan = pending?.plan;

  return (
    <div className="space-y-3">
      {error && <Banner tone="error" action={<button type="button" className={LINK_BTN} onClick={() => void load()}>Thử lại</button>}><span>Không tải được danh sách nghỉ việc.</span> <span data-no-i18n>{error}</span></Banner>}
      {note && <Banner tone={note.tone} onClose={() => setNote(null)}>{note.text}</Banner>}
      <div className="flex flex-wrap items-end gap-2">
        <FilterField label="Tìm kiếm"><input className={FIELD} value={q} placeholder="Mã NV, họ tên, chức danh" onChange={(e) => setQ(e.target.value)} /></FilterField>
        <FilterField label="Tháng nghỉ"><select className={FIELD} value={month} onChange={(e) => setMonth(e.target.value)}><option value="">Tất cả</option>{months.map((m) => <option key={m} value={m}>{m.split('-').reverse().join('/')}</option>)}</select></FilterField>
        <FilterField label="Kho"><select className={FIELD} value={site} onChange={(e) => setSite(e.target.value)}><option value="">Tất cả</option>{sites.map((s) => <option key={s} value={s}>{s}</option>)}</select></FilterField>
        <label className="flex h-9 items-center gap-1.5 text-xs text-ink-soft"><input type="checkbox" checked={missing} onChange={(e) => setMissing(e.target.checked)} />Còn thiếu thông tin</label>
        {isAdmin && (
          <>
            <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void read(f); }} />
            <button type="button" className={`${BTN.excel} ml-auto`} disabled={busy || !!error} onClick={() => input.current?.click()}>{busy ? 'Đang xử lý…' : 'Upload data'}</button>
          </>
        )}
      </div>
      {pending && plan && (
        <div className={`${CARD} space-y-2 p-3`}>
          <h3 className={H.card}>Xem trước: <span data-no-i18n>{pending.file}</span></h3>
          <ul className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-ink-soft">
            <li><b className="text-good">{plan.inserts.length}</b> ca mới sẽ thêm</li>
            <li><b className="text-brand">{plan.fills.length}</b> ca được điền thêm ô trống</li>
            <li><b className="text-ink">{plan.unchanged}</b> ca đã đủ, bỏ qua</li>
            <li><b className="text-warn">{plan.conflicts.length}</b> ô khác nhau, giữ số cũ</li>
            <li><b className="text-bad">{pending.skipped.length}</b> dòng không đọc được</li>
          </ul>
          {pending.skipped.length > 0 && <p className="text-xs text-bad">{pending.skipped.slice(0, 20).map((s) => `Dòng ${s.row}: ${s.why}`).join(' · ')}</p>}
          {plan.conflicts.length > 0 && conflictTable(plan.conflicts, false)}
          <div className="flex gap-2">
            <button type="button" className={BTN.primary} disabled={busy || (!plan.inserts.length && !plan.fills.length && !plan.conflicts.length)} onClick={() => void save(pending)}>Lưu</button>
            <button type="button" className={BTN.outline} disabled={busy} onClick={() => setPending(null)}>Hủy</button>
          </div>
        </div>
      )}
      {conflicts.length > 0 && (
        <div className={`${CARD} space-y-2 p-3`}>
          <div className="flex items-center gap-3"><h3 className={H.card}>Ô khác nhau, đang giữ số cũ ({conflicts.length})</h3><button type="button" className={LINK_BTN} onClick={() => setConflicts([])}>Đóng</button></div>
          {conflictTable(conflicts, true)}
        </div>
      )}
      {!rows.length ? !error && <div className={CARD}><EmptyState icon={UserMinus} title="Chưa có danh sách nghỉ việc." hint={isAdmin ? 'Bấm "Upload data" và chọn file có tab Attrition.' : 'Liên hệ admin để nạp dữ liệu.'} /></div> : (
        <div className={CARD}>
          <div className="max-h-[65vh] overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 z-10"><tr>{ATTRITION_FIELDS.map((f) => <React.Fragment key={f.key}><th className={TH}>{f.label}</th>{f.key === 'leave_date' && <th className={TH}>Thâm niên</th>}</React.Fragment>)}</tr></thead>
              <tbody data-no-i18n>
                {shown.slice((page - 1) * PAGE, page * PAGE).map((r) => (
                  <tr key={r.id} className="border-b border-line hover:bg-tint">
                    {ATTRITION_FIELDS.map((f) => (
                      <React.Fragment key={f.key}>
                        <td className={`max-w-[260px] truncate whitespace-nowrap px-2 py-1.5 ${r[f.key] ? '' : 'bg-warn-soft'}`} title={r[f.key]}>{show(f.key, r[f.key])}</td>
                        {f.key === 'leave_date' && <td className="whitespace-nowrap px-2 py-1.5">{tenureOf(r)}</td>}
                      </React.Fragment>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={Math.max(1, Math.ceil(shown.length / PAGE))} onPage={setPage} total={shown.length} pageSize={PAGE} />
        </div>
      )}
    </div>
  );
}
