// Tab "CTV" (task 18, migration 0058): danh sách CTV, hồ sơ, file đính kèm, hiệu quả, ghi nhận trả tiền.
// Admin thấy và sửa tất cả; TA chỉ thấy và sửa CTV do mình phụ trách (RLS). Trả tiền: chỉ admin ghi, TA phụ trách chỉ xem.
import { BTN, FIELD, FilterActions, FilterCard, FilterField, SEG, segBtn, FIELD_SM, AREA, LINK_BTN, ICON_BTN_DANGER, LoadingRows, SortTh, useSort, rowAction, CARD, CARD_PAD } from './ui.tsx';
import { CtvCandidates, CtvSheet } from './CtvSheet.tsx';
import { ToneChip } from './StatusChip.tsx';
import { useHeroKpis } from './PageHero.tsx';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Handshake, Paperclip, Plus, Trash2, Upload } from 'lucide-react';
import { EmptyRow } from './EmptyState.tsx';
import type { UserProfile } from '../services/authService.ts';
import { ctvService } from '../services/ctvService.ts';
import {
  emptyCtv, filterCtv, maskAccount, paymentTotals, performanceByCtv, validateCtv,
  type Ctv, type CtvFilter, type CtvInput, type CtvPayment, type CtvPerformance, type CtvCandidate, type CtvRecord,
} from '../../../shared/ctv.ts';
import type { CtvFile } from '../../../shared/ctvFiles.ts';
import { ALLOWED_EXTENSIONS, formatSize } from '../../../shared/interviewFiles.ts';
import { confirmDialog } from './overlay.tsx';

type Notice = { ok: boolean; text: string } | null;

const FILE_ACCEPT = ALLOWED_EXTENSIONS.filter((e) => e !== 'ppt' && e !== 'pptx').map((e) => `.${e}`).join(',');
const money = (n: number) => `${n.toLocaleString('en-US')} đ`;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export function CtvView({ user }: { user: UserProfile }) {
  const isAdmin = user.role === 'admin';
  const [rows, setRows] = useState<Ctv[]>([]);
  const [records, setRecords] = useState<CtvRecord[]>([]);
  const [cands, setCands] = useState<CtvCandidate[]>([]);
  const [view, setView] = useState<'profile' | 'sheet' | 'candidates'>('profile');
  const [pics, setPics] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<CtvFilter>({ text: '', pic: '', region: '', activeOnly: true });
  const [selected, setSelected] = useState<number | null>(null);
  const [draft, setDraft] = useState<CtvInput | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [list, recs, cs, ps] = await Promise.all([ctvService.list(), ctvService.records(), ctvService.candidates(), isAdmin ? ctvService.pics() : Promise.resolve([] as string[])]);
      setRows(list); setRecords(recs); setCands(cs); setPics(ps);
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);
  useEffect(() => { void reload(); }, [reload]);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    try { setNotice({ ok: true, text: await fn() }); await reload(); }
    catch (e) { setNotice({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };

  const perf = useMemo(() => performanceByCtv(records), [records]);
  const shown = useMemo(() => filterCtv(rows, filter), [rows, filter]);
  const ctvSort = useSort(shown, (c, k: 'name' | 'phone' | 'pic' | 'active' | 'referred' | 'joined') => (k === 'referred' || k === 'joined' ? perf.get(c.id)?.[k] ?? 0 : k === 'active' ? (c.active ? 0 : 1) : c[k]));
  const sel = rows.find((r) => r.id === selected) ?? null;
  // Giao diện mới: số CTV lên đầu trang.
  useHeroKpis([
    { label: 'Tổng CTV', value: rows.length },
    { label: 'Đang hoạt động', value: rows.filter((r) => r.active).length },
  ]);
  const canEdit = (c: Ctv) => isAdmin || (Boolean(user.pic_code) && c.pic === user.pic_code);

  const startNew = () => { setView('profile'); setSelected(null); setDraft(emptyCtv(isAdmin ? '' : user.pic_code ?? '')); };
  const save = () => {
    if (!draft) return;
    const bad = validateCtv(draft);
    if (bad) { setNotice({ ok: false, text: bad }); return; }
    void run(async () => {
      const id = await ctvService.save({ ...draft, name: draft.name.trim(), phone: draft.phone.trim() });
      setDraft(null); setSelected(id);
      return 'Đã lưu CTV.';
    });
  };

  return (
    <div className="space-y-3">
      <div data-tour="ctv-filters">
      <FilterCard>
        <FilterField label="Tìm kiếm" className="w-56">
          <input className={FIELD} placeholder="Tên, SĐT, TA" value={filter.text} onChange={(e) => setFilter({ ...filter, text: e.target.value })} />
        </FilterField>
        {isAdmin && (
          <FilterField label="TA" className="w-40">
            <select className={FIELD} value={filter.pic} onChange={(e) => setFilter({ ...filter, pic: e.target.value })}>
              <option value="">Tất cả TA</option>
              {pics.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </FilterField>
        )}
        <FilterField label="Vùng" className="w-36">
          <select className={FIELD} value={filter.region} onChange={(e) => setFilter({ ...filter, region: e.target.value as CtvFilter['region'] })}>
            <option value="">Mọi vùng</option>
            <option value="North">North</option>
            <option value="South">South</option>
          </select>
        </FilterField>
        <label className="inline-flex items-center gap-1.5 h-10 text-sm text-slate-600">
          <input type="checkbox" checked={filter.activeOnly} onChange={(e) => setFilter({ ...filter, activeOnly: e.target.checked })} /> Chỉ đang hoạt động
        </label>
        <FilterActions>
          <button data-tour="ctv-add" className={BTN.primary} disabled={busy} onClick={startNew}><Plus className="w-4 h-4" /> Thêm CTV</button>
        </FilterActions>
      </FilterCard>
      </div>
      {notice && <p className={`text-xs ${notice.ok ? 'text-green-700' : 'text-red-700'}`}>{notice.text}</p>}

      <div className={SEG} role="tablist">
        {([['profile', 'Hồ sơ CTV'], ['sheet', 'Sheet quản lý'], ['candidates', `Ứng viên của CTV (${cands.length})`]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} className={segBtn(view === id)} onClick={() => setView(id)}>{label}</button>
        ))}
      </div>

      {view === 'sheet' && <CtvSheet rows={shown} perf={perf} onOpen={(id) => { setSelected(id); setDraft(null); setView('profile'); }} onError={(text) => setNotice({ ok: false, text })} />}
      {view === 'candidates' && (
        <CtvCandidates rows={cands.filter((r) => !filter.pic || r.pic === filter.pic)} ctvs={rows} busy={busy || loading}
          canLink={(r) => isAdmin || (Boolean(user.pic_code) && r.pic === user.pic_code)}
          onLink={(r, id) => void run(async () => { await ctvService.linkRecord(r.record_id, id); return id == null ? `Đã bỏ gán CTV của ${r.full_name}.` : `Đã gán CTV cho ${r.full_name}.`; })}
          onError={(text) => setNotice({ ok: false, text })} />
      )}
      {view === 'profile' && <div className="grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className={`${CARD} overflow-x-auto`}>
          <table className="tbl w-full">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <SortTh k="name" sort={ctvSort.sort} toggle={ctvSort.toggle}>Tên</SortTh>
                <SortTh k="phone" sort={ctvSort.sort} toggle={ctvSort.toggle}>SĐT</SortTh>
                <SortTh k="pic" sort={ctvSort.sort} toggle={ctvSort.toggle}>TA</SortTh>
                <SortTh k="active" sort={ctvSort.sort} toggle={ctvSort.toggle}>Trạng thái</SortTh>
                <SortTh k="referred" sort={ctvSort.sort} toggle={ctvSort.toggle} right>Giới thiệu</SortTh>
                <SortTh k="joined" sort={ctvSort.sort} toggle={ctvSort.toggle} right>Joined</SortTh>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <LoadingRows cols={6} />
              ) : shown.length === 0 ? (
                rows.length > 0 ? (
                  <EmptyRow colSpan={6} compact kind="filtered" title="Không có CTV khớp bộ lọc."
                    actions={[{ label: 'Xóa bộ lọc', onClick: () => setFilter({ text: '', pic: '', region: '', activeOnly: false }) }]} />
                ) : (
                  <EmptyRow colSpan={6} compact icon={Handshake} title="Chưa có CTV nào."
                    actions={busy ? [] : [{ label: 'Thêm CTV', icon: Plus, onClick: startNew }]} />
                )
              ) : ctvSort.sorted.map((c) => {
                const p = perf.get(c.id);
                return (
                  <tr key={c.id} className={`border-t border-slate-100 cursor-pointer hover:bg-slate-50 ${c.id === selected ? 'bg-blue-50' : ''} ${c.active ? '' : 'text-slate-500'}`}
                    {...rowAction(() => { setSelected(c.id); setDraft(null); })}>
                    <td className="px-2 py-1.5 font-semibold text-ink whitespace-nowrap">{c.name}</td>
                    <td className="px-2 py-1.5">{c.phone}</td>
                    <td className="px-2 py-1.5">{c.pic || '—'}</td>
                    <td className="px-2 py-1.5"><ToneChip tone={c.active ? 'ok' : 'other'}>{c.active ? 'Hoạt động' : 'Ngừng'}</ToneChip></td>
                    <td className="px-2 py-1.5 text-right">{p?.referred ?? 0}</td>
                    <td className="px-2 py-1.5 text-right">{p?.joined ?? 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div data-tour="ctv-panel" className={`${CARD_PAD} min-h-[120px] space-y-4`}>
          {draft ? (
            <CtvForm draft={draft} isAdmin={isAdmin} pics={pics} busy={busy} onChange={setDraft} onSave={save} onCancel={() => setDraft(null)} />
          ) : sel ? (
            <CtvDetail key={sel.id} ctv={sel} canEdit={canEdit(sel)} isAdmin={isAdmin} perf={perf.get(sel.id)} records={records.filter((r) => r.freelancer_id === sel.id)}
              busy={busy} setNotice={setNotice} onEdit={() => setDraft({ ...sel })} />
          ) : (
            <p className="text-xs text-slate-500 italic">Chọn một CTV để xem hồ sơ, hoặc bấm Thêm CTV.</p>
          )}
        </div>
      </div>}
    </div>
  );
}

function CtvForm({ draft, isAdmin, pics, busy, onChange, onSave, onCancel }: {
  draft: CtvInput; isAdmin: boolean; pics: string[]; busy: boolean; onChange: (d: CtvInput) => void; onSave: () => void; onCancel: () => void;
}) {
  const set = <K extends keyof CtvInput>(k: K, v: CtvInput[K]) => onChange({ ...draft, [k]: v });
  const field = (label: string, node: React.ReactNode) => (
    <label className="block space-y-0.5"><span className="text-xs font-medium text-slate-500">{label}</span>{node}</label>
  );
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium text-slate-800">{draft.id == null ? 'Thêm CTV' : 'Sửa CTV'}</div>
      <div className="grid gap-2 sm:grid-cols-2">
        {field('Tên CTV', <input className={`${FIELD_SM} w-full`} value={draft.name} onChange={(e) => set('name', e.target.value)} />)}
        {field('Số điện thoại', <input className={`${FIELD_SM} w-full`} value={draft.phone} onChange={(e) => set('phone', e.target.value)} />)}
        {field('Vùng', (
          <select className={`${FIELD_SM} w-full`} value={draft.region} onChange={(e) => set('region', e.target.value as CtvInput['region'])}>
            <option value="">—</option><option value="North">North</option><option value="South">South</option>
          </select>
        ))}
        {field('TA phụ trách', isAdmin ? (
          <select className={`${FIELD_SM} w-full`} value={draft.pic} onChange={(e) => set('pic', e.target.value)}>
            <option value="">Chưa gán</option>
            {pics.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        ) : <input className={`${FIELD_SM} w-full`} value={draft.pic} disabled />)}
        {field('Ngân hàng', <input className={`${FIELD_SM} w-full`} value={draft.bank_name} onChange={(e) => set('bank_name', e.target.value)} />)}
        {field('Số tài khoản', <input className={`${FIELD_SM} w-full`} value={draft.bank_account} onChange={(e) => set('bank_account', e.target.value)} />)}
        {field('Mã số thuế', <input className={`${FIELD_SM} w-full`} value={draft.tax_code} onChange={(e) => set('tax_code', e.target.value)} />)}
        <label className="inline-flex items-center gap-1 text-xs text-slate-600 self-end pb-1">
          <input type="checkbox" checked={draft.active} onChange={(e) => set('active', e.target.checked)} /> Đang hoạt động
        </label>
      </div>
      {field('Ghi chú', <textarea className={AREA} rows={2} value={draft.note} onChange={(e) => set('note', e.target.value)} />)}
      <div className="flex gap-2">
        <button className={BTN.primarySm} disabled={busy} onClick={onSave}>Lưu</button>
        <button className={BTN.outlineSm} disabled={busy} onClick={onCancel}>Hủy</button>
      </div>
    </div>
  );
}

function CtvDetail({ ctv, canEdit, isAdmin, perf, records, busy, setNotice, onEdit }: {
  ctv: Ctv; canEdit: boolean; isAdmin: boolean; perf: CtvPerformance | undefined;
  records: CtvRecord[]; busy: boolean; setNotice: (n: Notice) => void; onEdit: () => void;
}) {
  const info = (k: string, v: string) => (<div><div className="text-xs text-slate-500">{k}</div><div className="text-xs text-slate-800 break-words">{v || '—'}</div></div>);
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-slate-800">{ctv.name}</div>
          {!ctv.active && <div className="text-xs text-slate-500">Ngừng hoạt động</div>}
        </div>
        {canEdit && <button className={BTN.outlineSm} disabled={busy} onClick={onEdit}>Sửa</button>}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {info('Số điện thoại', ctv.phone)}
        {info('Vùng', ctv.region)}
        {info('TA phụ trách', ctv.pic)}
        {info('Ngân hàng', ctv.bank_name)}
        {info('Số tài khoản', maskAccount(ctv.bank_account))}
        {info('Mã số thuế', ctv.tax_code)}
      </div>
      {ctv.note && <p className="text-xs text-slate-600 whitespace-pre-wrap">{ctv.note}</p>}

      <section className="space-y-1">
        <div className="text-xs font-medium text-slate-500">Hiệu quả</div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center text-xs">
          {([['Giới thiệu', perf?.referred ?? 0], ['Joined', perf?.joined ?? 0], ['Đã nghỉ', perf?.resigned ?? 0], ['Passed', perf?.passed ?? 0], ['Failed', perf?.failed ?? 0], ['Tỷ lệ Joined', pct(perf?.joinRate ?? 0)]] as [string, number | string][]).map(([k, v]) => (
            <div key={k} className="border border-slate-200 rounded-md py-1"><div className="font-semibold text-slate-800">{v}</div><div className="text-xs text-slate-500">{k}</div></div>
          ))}
        </div>
        {records.length > 0 && (
          <ul className="max-h-40 overflow-y-auto divide-y divide-slate-100 text-xs border border-slate-200 rounded-md">
            {records.map((r) => (
              <li key={r.record_id} className="flex items-center gap-2 px-2 py-1">
                <span className="font-mono text-xs text-slate-500">{r.candidate_code}</span>
                <span className="min-w-0 flex-1 truncate">{r.full_name} · {r.position}</span>
                <span className="text-xs text-slate-500">{r.ob_status || '—'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CtvFiles ctvId={ctv.id} canEdit={canEdit} setNotice={setNotice} />
      <CtvPayments ctvId={ctv.id} isAdmin={isAdmin} setNotice={setNotice} />
    </>
  );
}

function CtvFiles({ ctvId, canEdit, setNotice }: { ctvId: number; canEdit: boolean; setNotice: (n: Notice) => void }) {
  const [files, setFiles] = useState<CtvFile[]>([]);
  const [busy, setBusy] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const load = useCallback(() => { void ctvService.listFiles(ctvId).then(setFiles).catch((e: Error) => setNotice({ ok: false, text: e.message })); }, [ctvId, setNotice]);
  useEffect(load, [load]);
  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    try { setNotice({ ok: true, text: await fn() }); load(); }
    catch (e) { setNotice({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };
  return (
    <section className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-medium text-slate-500">File hồ sơ</div>
        {canEdit && (
          <>
            <input ref={pick} type="file" multiple accept={FILE_ACCEPT} className="hidden" onChange={(e) => {
              const list = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (list.length) void run(async () => { for (const f of list) await ctvService.uploadFile(ctvId, f); return 'Đã tải file lên.'; });
            }} />
            <button className={BTN.outlineSm} disabled={busy} onClick={() => pick.current?.click()}><Upload className="w-3.5 h-3.5" /> Tải file lên</button>
          </>
        )}
      </div>
      {files.length === 0 ? <p className="text-xs text-slate-500 italic">Chưa có file hồ sơ.</p> : (
        <ul className="space-y-1">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-2 text-xs border border-slate-200 rounded-md px-2 py-1.5">
              <Paperclip className="w-3.5 h-3.5 shrink-0 text-slate-500" />
              <button className={`${LINK_BTN} min-w-0 flex-1 text-left truncate`} title={f.name}
                onClick={() => void ctvService.fileUrl(f).then((u) => window.open(u, '_blank', 'noopener')).catch((e: Error) => setNotice({ ok: false, text: e.message }))}>{f.name}</button>
              <span className="shrink-0 text-xs text-slate-500">{formatSize(f.size)}</span>
              {canEdit && (
                <button title="Xóa" disabled={busy} className={ICON_BTN_DANGER} onClick={async () => {
                  if (!(await confirmDialog(`Xóa file ${f.name}?`))) return;
                  void run(async () => { await ctvService.removeFile(f); return 'Đã xóa file.'; });
                }}><Trash2 className="w-3.5 h-3.5" /></button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CtvPayments({ ctvId, isAdmin, setNotice }: { ctvId: number; isAdmin: boolean; setNotice: (n: Notice) => void }) {
  const [pays, setPays] = useState<CtvPayment[]>([]);
  const [due, setDue] = useState<Map<string, number>>(new Map());
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    void Promise.all([ctvService.payments(ctvId), isAdmin ? ctvService.dueByPeriod(ctvId) : Promise.resolve(new Map<string, number>())])
      .then(([p, d]) => { setPays(p); setDue(d); }).catch((e: Error) => setNotice({ ok: false, text: e.message }));
  }, [ctvId, isAdmin, setNotice]);
  useEffect(load, [load]);

  const periods = useMemo(() => [...new Set([...pays.map((p) => p.period_key), ...due.keys()])].sort().reverse(), [pays, due]);
  const byKey = new Map(pays.map((p) => [p.period_key, p]));
  const totals = paymentTotals(pays);
  const save = async (key: string, patch: Parameters<typeof ctvService.savePayment>[2]) => {
    setBusy(true);
    try { await ctvService.savePayment(ctvId, key, patch); load(); }
    catch (e) { setNotice({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };

  return (
    <section className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-medium text-slate-500">Trả tiền theo kỳ</div>
        <div className="text-xs text-slate-500">Đã trả {money(totals.paid)} · Chưa trả {money(totals.unpaid)}</div>
      </div>
      {periods.length === 0 ? <p className="text-xs text-slate-500 italic">Chưa có khoản nào.</p> : (
        <table className="tbl w-full">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="text-left px-2 py-1">Kỳ</th>
              <th className="text-right px-2 py-1">Thực nhận</th>
              <th className="text-left px-2 py-1">Trạng thái</th>
              <th className="text-left px-2 py-1">Ngày trả</th>
              <th className="text-left px-2 py-1">Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {periods.map((k) => {
              const p = byKey.get(k);
              const amount = p?.amount ?? due.get(k) ?? 0;
              return (
                <tr key={k} className="border-t border-slate-100">
                  <td className="px-2 py-1">{k}</td>
                  <td className="px-2 py-1 text-right">{money(amount)}</td>
                  <td className="px-2 py-1">
                    {isAdmin ? (
                      <button className={BTN.outlineSm} disabled={busy} onClick={() => void save(k, { amount, paid: !p?.paid })}>{p?.paid ? 'Đã trả (bỏ)' : 'Đánh dấu đã trả'}</button>
                    ) : (p?.paid ? 'Đã trả' : 'Chưa trả')}
                  </td>
                  <td className="px-2 py-1">
                    {isAdmin && p?.paid ? (
                      <input type="date" className={`${FIELD_SM} w-full`} value={p.paid_date ?? ''} disabled={busy} onChange={(e) => void save(k, { paid_date: e.target.value || null })} />
                    ) : (p?.paid_date ?? '—')}
                  </td>
                  <td className="px-2 py-1">
                    {isAdmin ? (
                      <input className={`${FIELD_SM} w-full`} defaultValue={p?.note ?? ''} disabled={busy} onBlur={(e) => { if (e.target.value !== (p?.note ?? '')) void save(k, { amount, note: e.target.value }); }} />
                    ) : (p?.note || '—')}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
