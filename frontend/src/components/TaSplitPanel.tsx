// Chia target tuần theo kho · vị trí (thay tab TA_Target / TA_Split / TA_Chia của Sheet).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Settings2, Trash2, X } from 'lucide-react';
import { EmptyRow } from './EmptyState.tsx';
import { BTN } from './ui.tsx';
import type { DropdownDataResponse } from '../services/candidateService.ts';
import type { UserProfile } from '../services/authService.ts';
import { taSplitService, type TaSplitData } from '../services/taSplitService.ts';
import { isoWeekKey } from '../../../shared/opsRules.ts';
import { weekNumberOf } from '../../../shared/targetSplit.ts';
import { actionStatus, needsOfWeek, splitWeek, withActuals, STAGES, type SplitRow, type SplitSettings } from '../../../shared/taSplit.ts';

const input = 'h-9 px-2.5 text-sm border border-[#D5DBE6] rounded-lg bg-white';
const card = 'bg-white border border-[#E6EAF1] rounded-xl shadow-sm';

/** Thứ Hai và Chủ nhật của tuần ISO. */
function weekRange(year: number, week: number): [string, string] {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const monday = Date.UTC(year, 0, 4 - ((jan4.getUTCDay() || 7) - 1) + (week - 1) * 7);
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return [iso(monday), iso(monday + 6 * 864e5)];
}
const dm = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

type Editing = { site: string; position: string; needs: number; isNew: boolean; hasManual: boolean; rows: { pic: string; value: string }[] };

export const TaSplitPanel: React.FC<{ user: UserProfile; dropdowns: DropdownDataResponse }> = ({ user, dropdowns }) => {
  const [key, setKey] = useState(() => isoWeekKey(new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)));
  const [data, setData] = useState<TaSplitData | null>(null);
  const [error, setError] = useState('');
  const [pic, setPic] = useState('');
  const [region, setRegion] = useState('');
  const [edit, setEdit] = useState<Editing | null>(null);
  const [cfg, setCfg] = useState<SplitSettings | null>(null);
  const [busy, setBusy] = useState(false);

  const wk = weekNumberOf(key);
  const year = wk?.year ?? 0, week = wk?.week ?? 0;
  const [from, to] = useMemo(() => weekRange(year, week), [year, week]);
  const isAdmin = user.role === 'admin';
  const managed = user.managed_pics ?? [];
  const myRegions = (data?.settings.splitters ?? [])
    .filter((s) => s.username.trim().toLowerCase() === user.username.trim().toLowerCase())
    .map((s) => s.region);
  const canWrite = isAdmin || managed.length > 0 || myRegions.length > 0;
  const canSplit = (r: string) => isAdmin || managed.length > 0 || myRegions.includes(r);
  const allPics = (dropdowns.lists['pic'] || []).filter((o) => o.active).map((o) => o.value);
  const editablePics = isAdmin || myRegions.length > 0 ? allPics : allPics.filter((p) => managed.includes(p));

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await taSplitService.load(year, week, from, to));
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [year, week, from, to]);
  useEffect(() => { void load(); }, [load]);

  const needs = useMemo(() => (data ? needsOfWeek(data.positions, week) : []), [data, week]);
  const rows = useMemo(() => (data ? withActuals(splitWeek(needs, data.manual, data.settings), data.actuals) : []), [data, needs]);
  const shown = rows.filter((r) => (!pic || r.pic === pic) && (!region || r.region === region));
  const people = [...new Set(rows.map((r) => r.pic))].sort();
  const regions = [...new Set(rows.map((r) => r.region).filter(Boolean))];
  const funnel = data?.settings.funnel ?? [];
  const planOf = (target: number) => funnel.map((f) => target * f);

  const openEdit = (r: SplitRow) => {
    const same = rows.filter((x) => x.site === r.site && x.position === r.position);
    const hasManual = same.some((x) => x.manual);
    const base = hasManual ? same.filter((x) => x.manual) : same;
    setEdit({ site: r.site, position: r.position, needs: r.needs, isNew: false, hasManual, rows: base.map((x) => ({ pic: x.pic, value: String(x.target) })) });
  };

  const run = async (job: () => Promise<void>, done: () => void) => {
    setBusy(true);
    setError('');
    try {
      await job();
      done();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = () => {
    if (!edit) return;
    const list = edit.rows.filter((x) => x.pic).map((x) => ({ pic: x.pic, value: Math.round(Number(x.value)) }));
    if (!edit.site || !edit.position) { setError('Chọn kho và vị trí trước.'); return; }
    if (!list.length || list.some((x) => !Number.isFinite(x.value) || x.value < 0)) { setError('Mỗi dòng cần có người và số target từ 0 trở lên.'); return; }
    if (new Set(list.map((x) => x.pic)).size !== list.length) { setError('Một người đang xuất hiện ở hai dòng.'); return; }
    void run(() => taSplitService.setManual(year, week, edit.site, edit.position, list), () => setEdit(null));
  };

  const total = {
    target: sum(shown.map((r) => r.target)),
    actual: STAGES.map((_, i) => sum(shown.map((r) => r.actual[i]))),
  };
  const funnelCells = (target: number, actual: number[]) => {
    const plan = planOf(target);
    return STAGES.map((s, i) => (
      <td key={s} className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap" data-no-i18n>
        <b>{actual[i]}</b><span className="text-slate-400">/{Math.round(plan[i] ?? 0)}</span>
      </td>
    ));
  };

  const sites = [...new Set((data?.positions ?? []).map((p) => p.site).filter(Boolean))].sort();
  const splittableSites = sites.filter((s) => (data?.positions ?? []).some((p) => p.site === s && canSplit(p.region)));
  const positionsOfSite = [...new Set((data?.positions ?? []).filter((p) => !edit?.site || p.site === edit.site).map((p) => p.position))].sort();
  const editTotal = edit ? sum(edit.rows.map((x) => Number(x.value) || 0)) : 0;

  return (
    <div className="space-y-4">
      <div className={`${card} p-3 flex flex-wrap items-center gap-2`}>
        <input type="week" value={key} onChange={(e) => e.target.value && setKey(e.target.value)} className={input} />
        <span className="text-xs text-slate-500" data-no-i18n>{dm(from)} – {dm(to)}</span>
        <select value={pic} onChange={(e) => setPic(e.target.value)} className={input}>
          <option value="">Tất cả TA</option>
          {people.map((p) => <option key={p} value={p} data-no-i18n>{p}</option>)}
        </select>
        <select value={region} onChange={(e) => setRegion(e.target.value)} className={input}>
          <option value="">Tất cả miền</option>
          {regions.map((r) => <option key={r} value={r} data-no-i18n>{r}</option>)}
        </select>
        <div className="ml-auto flex gap-2">
          {canWrite && (
            <button type="button" className={BTN.outline} onClick={() => setEdit({ site: '', position: '', needs: 0, isNew: true, hasManual: false, rows: [{ pic: '', value: '' }] })}>
              <Plus className="w-4 h-4" /> Giao thêm kho, vị trí
            </button>
          )}
          {isAdmin && data && (
            <button type="button" className={BTN.outline} onClick={() => setCfg(structuredClone(data.settings))}>
              <Settings2 className="w-4 h-4" /> Cấu hình chia
            </button>
          )}
        </div>
      </div>

      {error && <p className="text-xs text-red-700">{error}</p>}
      {data && !needs.some((n) => n.needs > 0) && (
        <p className="text-xs text-slate-600">Tab FFM chưa có vị trí Critical hoặc Urgent nào cho tuần này, nên chưa có gì để chia tự động.</p>
      )}

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-2 py-2 text-left">Người phụ trách</th>
              <th className="px-2 py-2 text-left">Kho</th>
              <th className="px-2 py-2 text-left">Vị trí</th>
              <th className="px-2 py-2 text-left">Status</th>
              <th className="px-2 py-2 text-right">Needs</th>
              <th className="px-2 py-2 text-right">Target</th>
              <th className="px-2 py-2 text-right">GAP</th>
              {STAGES.map((s) => <th key={s} className="px-2 py-2 text-right" data-no-i18n>{s}</th>)}
              <th className="px-2 py-2 text-left">Trạng thái</th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {shown.length > 0 && (
              <tr className="border-t border-slate-100 bg-slate-50/60 font-semibold">
                <td className="px-2 py-1.5" colSpan={5}>Tổng</td>
                <td className="px-2 py-1.5 text-right tabular-nums" data-no-i18n>{total.target}</td>
                <td className="px-2 py-1.5 text-right tabular-nums" data-no-i18n>{Math.max(0, total.target - total.actual[5])}</td>
                {funnelCells(total.target, total.actual)}
                <td colSpan={2} />
              </tr>
            )}
            {shown.map((r) => (
              <tr key={`${r.site}|${r.position}|${r.pic}`} className="border-t border-slate-100">
                <td className="px-2 py-1.5 whitespace-nowrap">
                  <span data-no-i18n>{r.pic || '—'}</span>
                  {r.manual && <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">Chia tay</span>}
                </td>
                <td className="px-2 py-1.5" data-no-i18n>{r.site}</td>
                <td className="px-2 py-1.5">{r.position}</td>
                <td className="px-2 py-1.5" data-no-i18n>{r.status}</td>
                <td className="px-2 py-1.5 text-right tabular-nums" data-no-i18n>{r.needs}</td>
                <td className="px-2 py-1.5 text-right tabular-nums font-semibold" data-no-i18n>{r.target}</td>
                <td className="px-2 py-1.5 text-right tabular-nums" data-no-i18n>{Math.max(0, r.target - r.actual[5])}</td>
                {funnelCells(r.target, r.actual)}
                <td className="px-2 py-1.5 whitespace-nowrap">{actionStatus(planOf(r.target), r.actual)}</td>
                <td className="px-2 py-1.5 text-right">
                  {canSplit(r.region) && <button type="button" className="text-[#10205E] hover:underline" onClick={() => openEdit(r)}>Chia tay</button>}
                </td>
              </tr>
            ))}
            {data && shown.length === 0 && <EmptyRow colSpan={15} title="Không có dòng chia nào cho bộ lọc này." />}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-slate-500">Mỗi ô phễu là thực tế / kế hoạch. Leads theo ngày tạo hồ sơ, R1 là số Passed, LU là số hẹn R2, SU là số đã phỏng vấn R2, R2 là số Passed R2, OB là số Joined.</p>

      {edit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-xl bg-white p-4 shadow-lg space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Chia tay</h3>
                {!edit.isNew && <p className="text-xs text-slate-500" data-no-i18n>{edit.site} · {edit.position} · {key}</p>}
              </div>
              <button type="button" aria-label="Đóng" onClick={() => setEdit(null)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            {edit.isNew && (
              <div className="grid grid-cols-2 gap-2">
                <select className={input} value={edit.site} onChange={(e) => setEdit({ ...edit, site: e.target.value, position: '' })}>
                  <option value="">Chọn kho</option>
                  {splittableSites.map((s) => <option key={s} value={s} data-no-i18n>{s}</option>)}
                </select>
                <select className={input} value={edit.position} onChange={(e) => setEdit({ ...edit, position: e.target.value, needs: needs.find((n) => n.site === edit.site && n.position === e.target.value)?.needs ?? 0 })}>
                  <option value="">Chọn vị trí</option>
                  {positionsOfSite.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            )}
            {edit.rows.map((row, i) => (
              <div key={i} className="flex items-center gap-2">
                <select className={`${input} flex-1 min-w-0`} value={row.pic} onChange={(e) => setEdit({ ...edit, rows: edit.rows.map((x, j) => (j === i ? { ...x, pic: e.target.value } : x)) })}>
                  <option value="">Chọn người</option>
                  {[...new Set([...editablePics, ...(row.pic ? [row.pic] : [])])].map((p) => <option key={p} value={p} data-no-i18n>{p}</option>)}
                </select>
                <input className={`${input} w-20 text-right`} type="number" min={0} inputMode="numeric" value={row.value} aria-label="Target"
                  onChange={(e) => setEdit({ ...edit, rows: edit.rows.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} />
                <button type="button" aria-label="Xóa dòng" onClick={() => setEdit({ ...edit, rows: edit.rows.filter((_, j) => j !== i) })}><Trash2 className="w-4 h-4 text-slate-400 hover:text-red-600" /></button>
              </div>
            ))}
            <button type="button" className={BTN.outline} onClick={() => setEdit({ ...edit, rows: [...edit.rows, { pic: '', value: '' }] })}><Plus className="w-4 h-4" /> Thêm người</button>
            <p className={`text-xs ${edit.needs > 0 && editTotal !== edit.needs ? 'text-amber-700' : 'text-slate-600'}`} data-no-i18n>
              Đã giao <b>{editTotal}</b> / Needs <b>{edit.needs}</b>
            </p>
            {error && <p className="text-xs text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              {edit.hasManual && (
                <button type="button" className={`${BTN.outline} mr-auto`} disabled={busy} onClick={() => void run(() => taSplitService.setManual(year, week, edit.site, edit.position, []), () => setEdit(null))}>Về chia tự động</button>
              )}
              <button type="button" className={BTN.outline} onClick={() => setEdit(null)}>Hủy</button>
              <button type="button" className="h-9 px-3 text-sm rounded-lg bg-[#10205E] text-white disabled:opacity-50" disabled={busy} onClick={saveEdit}>Lưu</button>
            </div>
          </div>
        </div>
      )}

      {cfg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white p-4 shadow-lg space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">Cấu hình chia tự động</h3>
              <button type="button" aria-label="Đóng" onClick={() => setCfg(null)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>

            <section className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-700">Phần của Intern theo miền (%)</h4>
              {['Miền Bắc', 'Miền Trung', 'Miền Nam'].map((m) => (
                <label key={m} className="flex items-center gap-2 text-xs">
                  <span className="w-28" data-no-i18n>{m}</span>
                  <input className={`${input} w-24 text-right`} type="number" min={0} max={100} value={Math.round((cfg.internShare[m] ?? 0) * 100)}
                    onChange={(e) => setCfg({ ...cfg, internShare: { ...cfg.internShare, [m]: Math.min(100, Math.max(0, Number(e.target.value) || 0)) / 100 } })} />
                </label>
              ))}
              <label className="flex items-center gap-2 text-xs">
                <span className="w-28">Rank bắt đầu bằng</span>
                <input className={`${input} w-24`} value={cfg.rankPrefix} onChange={(e) => setCfg({ ...cfg, rankPrefix: e.target.value })} />
              </label>
              <label className="flex items-center gap-2 text-xs">
                <span className="w-28">Trừ kho có chữ</span>
                <input className={`${input} w-48`} value={cfg.excludeSite} onChange={(e) => setCfg({ ...cfg, excludeSite: e.target.value })} />
              </label>
            </section>

            <section className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-700">Intern nhận chia</h4>
              {cfg.interns.map((it, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select className={`${input} flex-1 min-w-0`} value={it.pic} onChange={(e) => setCfg({ ...cfg, interns: cfg.interns.map((x, j) => (j === i ? { ...x, pic: e.target.value } : x)) })}>
                    <option value="">Chọn người</option>
                    {[...new Set([...allPics, ...(it.pic ? [it.pic] : [])])].map((p) => <option key={p} value={p} data-no-i18n>{p}</option>)}
                  </select>
                  <select className={input} value={it.region} onChange={(e) => setCfg({ ...cfg, interns: cfg.interns.map((x, j) => (j === i ? { ...x, region: e.target.value } : x)) })}>
                    {['Miền Bắc', 'Miền Trung', 'Miền Nam'].map((m) => <option key={m} value={m} data-no-i18n>{m}</option>)}
                  </select>
                  <button type="button" aria-label="Xóa dòng" onClick={() => setCfg({ ...cfg, interns: cfg.interns.filter((_, j) => j !== i) })}><Trash2 className="w-4 h-4 text-slate-400 hover:text-red-600" /></button>
                </div>
              ))}
              <button type="button" className={BTN.outline} onClick={() => setCfg({ ...cfg, interns: [...cfg.interns, { pic: '', region: 'Miền Bắc' }] })}><Plus className="w-4 h-4" /> Thêm Intern</button>
            </section>

            <section className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-700">Người hỗ trợ (% nằm trong Needs)</h4>
              {cfg.support.map((s, i) => {
                const up = (patch: Partial<typeof s>) => setCfg({ ...cfg, support: cfg.support.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                return (
                  <div key={i} className="grid grid-cols-[1fr_1fr_1fr_5rem_auto] items-center gap-2">
                    <select className={`${input} min-w-0`} value={s.site} onChange={(e) => up({ site: e.target.value })}>
                      <option value="">Chọn kho</option>
                      {[...new Set([...sites, ...(s.site ? [s.site] : [])])].map((x) => <option key={x} value={x} data-no-i18n>{x}</option>)}
                    </select>
                    <select className={`${input} min-w-0`} value={s.position} onChange={(e) => up({ position: e.target.value })}>
                      <option value="">Chọn vị trí</option>
                      {[...new Set([...(data?.positions ?? []).filter((p) => p.site === s.site).map((p) => p.position), ...(s.position ? [s.position] : [])])].map((x) => <option key={x} value={x}>{x}</option>)}
                    </select>
                    <select className={`${input} min-w-0`} value={s.pic} onChange={(e) => up({ pic: e.target.value })}>
                      <option value="">Chọn người</option>
                      {[...new Set([...allPics, ...(s.pic ? [s.pic] : [])])].map((p) => <option key={p} value={p} data-no-i18n>{p}</option>)}
                    </select>
                    <input className={`${input} text-right`} type="number" min={0} max={100} aria-label="%" value={Math.round(s.pct * 100)} onChange={(e) => up({ pct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) / 100 })} />
                    <button type="button" aria-label="Xóa dòng" onClick={() => setCfg({ ...cfg, support: cfg.support.filter((_, j) => j !== i) })}><Trash2 className="w-4 h-4 text-slate-400 hover:text-red-600" /></button>
                  </div>
                );
              })}
              <button type="button" className={BTN.outline} onClick={() => setCfg({ ...cfg, support: [...cfg.support, { site: '', position: '', pic: '', pct: 0.1 }] })}><Plus className="w-4 h-4" /> Thêm người hỗ trợ</button>
            </section>

            <section className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-700">Kho, vị trí cố định số người mỗi Intern tuyển</h4>
              {cfg.overrides.map((o, i) => {
                const up = (patch: Partial<typeof o>) => setCfg({ ...cfg, overrides: cfg.overrides.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                return (
                  <div key={i} className="grid grid-cols-[1fr_1fr_5rem_auto] items-center gap-2">
                    <select className={`${input} min-w-0`} value={o.site} onChange={(e) => up({ site: e.target.value })}>
                      <option value="">Chọn kho</option>
                      {[...new Set([...sites, ...(o.site ? [o.site] : [])])].map((x) => <option key={x} value={x} data-no-i18n>{x}</option>)}
                    </select>
                    <select className={`${input} min-w-0`} value={o.position} onChange={(e) => up({ position: e.target.value })}>
                      <option value="">Chọn vị trí</option>
                      {[...new Set([...(data?.positions ?? []).filter((p) => p.site === o.site).map((p) => p.position), ...(o.position ? [o.position] : [])])].map((x) => <option key={x} value={x}>{x}</option>)}
                    </select>
                    <input className={`${input} text-right`} type="number" min={0} aria-label="Số người" value={o.perIntern} onChange={(e) => up({ perIntern: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
                    <button type="button" aria-label="Xóa dòng" onClick={() => setCfg({ ...cfg, overrides: cfg.overrides.filter((_, j) => j !== i) })}><Trash2 className="w-4 h-4 text-slate-400 hover:text-red-600" /></button>
                  </div>
                );
              })}
              <button type="button" className={BTN.outline} onClick={() => setCfg({ ...cfg, overrides: [...cfg.overrides, { site: '', position: '', perIntern: 1 }] })}><Plus className="w-4 h-4" /> Thêm dòng</button>
            </section>

            {error && <p className="text-xs text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className={BTN.outline} onClick={() => setCfg(null)}>Hủy</button>
              <button type="button" className="h-9 px-3 text-sm rounded-lg bg-[#10205E] text-white disabled:opacity-50" disabled={busy} onClick={() => void run(() => taSplitService.saveSettings(cfg), () => setCfg(null))}>Lưu cấu hình</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
