// Chia target tuần theo kho · vị trí (thay tab TA_Target / TA_Split / TA_Chia của Sheet).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Settings2, Trash2 } from 'lucide-react';
import { EmptyRow } from './EmptyState.tsx';
import { HeaderFilter } from './HeaderFilter.tsx';
import { BTN, FIELD_BASE, FIELD_SM, ICON_BTN_DANGER, LINK_BTN, H, CARD } from './ui.tsx';
import type { DropdownDataResponse } from '../services/candidateService.ts';
import type { UserProfile } from '../services/authService.ts';
import { ApiError } from '../services/candidateService.ts';
import { taSplitService, type TaSplitData } from '../services/taSplitService.ts';
import { isoWeekKey } from '../../../shared/opsRules.ts';
import { weekNumberOf } from '../../../shared/targetSplit.ts';
import { actionStatus, needsOfWeek, removeFromSplit, splitWeek, withActuals, STAGES, type SplitRow, type SplitSettings } from '../../../shared/taSplit.ts';
import { confirmDialog, Modal } from './overlay.tsx';
import { GiveByPerson } from './GiveByPerson.tsx';

const card = CARD;

/** Thứ Hai và Chủ nhật của tuần ISO. */
function weekRange(year: number, week: number): [string, string] {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const monday = Date.UTC(year, 0, 4 - ((jan4.getUTCDay() || 7) - 1) + (week - 1) * 7);
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return [iso(monday), iso(monday + 6 * 864e5)];
}
const dm = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

type Editing = { site: string; position: string; needs: number; hasManual: boolean; rows: { pic: string; value: string }[] };

export const TaSplitPanel: React.FC<{ user: UserProfile; dropdowns: DropdownDataResponse }> = ({ user, dropdowns }) => {
  const [key, setKey] = useState(() => isoWeekKey(new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)));
  const [data, setData] = useState<TaSplitData | null>(null);
  const [error, setError] = useState('');
  const [pic, setPic] = useState<string[]>();
  const [region, setRegion] = useState<string[]>();
  const [site, setSite] = useState<string[]>();
  const [status, setStatus] = useState<string[]>();
  const [edit, setEdit] = useState<Editing | null>(null);
  const [giving, setGiving] = useState(false);
  const [cfg, setCfg] = useState<SplitSettings | null>(null);
  const [busy, setBusy] = useState(false);

  const wk = weekNumberOf(key);
  const year = wk?.year ?? 0, week = wk?.week ?? 0;
  const [from, to] = useMemo(() => weekRange(year, week), [year, week]);
  const isAdmin = user.role === 'admin';
  const managed = user.group_pics ?? [];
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
  const shown = rows.filter((r) => (!pic || pic.includes(r.pic)) && (!region || region.includes(r.region)) && (!site || site.includes(r.site)) && (!status || status.includes(r.status)));
  const people = [...new Set(rows.map((r) => r.pic))].sort();
  const regions = [...new Set(rows.map((r) => r.region).filter(Boolean))];
  const funnel = data?.settings.funnel ?? [];
  const planOf = (target: number) => funnel.map((f) => target * f);

  const openEdit = (r: SplitRow) => {
    const same = rows.filter((x) => x.site === r.site && x.position === r.position);
    const hasManual = same.some((x) => x.manual);
    const base = hasManual ? same.filter((x) => x.manual) : same;
    setEdit({ site: r.site, position: r.position, needs: r.needs, hasManual, rows: base.map((x) => ({ pic: x.pic, value: String(x.target) })) });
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
    if (!list.length || list.some((x) => !Number.isFinite(x.value) || x.value < 0)) { setError('Mỗi dòng cần có người và số target từ 0 trở lên.'); return; }
    if (new Set(list.map((x) => x.pic)).size !== list.length) { setError('Một người đang xuất hiện ở hai dòng.'); return; }
    void run(() => setManual(edit, list), () => setEdit(null));
  };

  /** Bị từ chối quyền thì nói rõ kho thuộc miền nào để biết cần Admin cấp gì. */
  const setManual = async (e: { site: string; position: string }, list: { pic: string; value: number }[]) => {
    try {
      await taSplitService.setManual(year, week, e.site, e.position, list);
    } catch (err) {
      const at = (data?.positions ?? []).filter((p) => p.site === e.site);
      const lacking = [...new Set((at.some((p) => p.position === e.position) ? at.filter((p) => p.position === e.position) : at).map((p) => p.region))].filter((r) => r && !myRegions.includes(r));
      if (!(err instanceof ApiError && err.code === 'FORBIDDEN') || !lacking.length) throw err;
      throw new ApiError(`Bạn chưa được cấp quyền chia ${lacking.join(', ')}. Nhờ Admin vào Target → Phân quyền chia và tick miền này.`, 403, 'FORBIDDEN');
    }
  };

  const removeRow = async (r: SplitRow) => {
    if (!(await confirmDialog(`Xóa target ${r.target} của ${r.pic} ở ${r.site} · ${r.position}, tuần ${key}? Target của người khác giữ nguyên.`))) return;
    void run(async () => {
      // Đọc lại số mới nhất để không ghi đè phần người khác vừa chia.
      const now = await taSplitService.load(year, week, from, to);
      const list = removeFromSplit(needsOfWeek(now.positions, week), now.manual, now.settings, r);
      if (!list) throw new Error('Kho, vị trí này còn phần chưa có người phụ trách. Bấm Chia thủ công để gán người trước rồi mới xóa.');
      await setManual(r, list);
    }, () => {});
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
  const editTotal = edit ? sum(edit.rows.map((x) => Number(x.value) || 0)) : 0;

  return (
    <div className="space-y-4">
      <div className={`${card} p-3 flex flex-wrap items-center gap-2`}>
        <input type="week" value={key} onChange={(e) => e.target.value && setKey(e.target.value)} className={FIELD_SM} />
        <span className="text-xs text-slate-500" data-no-i18n>{dm(from)} – {dm(to)}</span>
        <HeaderFilter label="TA" all="Tất cả TA" options={() => people} value={pic} onChange={setPic} />
        <HeaderFilter label="Miền" all="Tất cả miền" options={() => regions} value={region} onChange={setRegion} />
        <HeaderFilter label="kho" all="Tất cả kho" options={() => [...new Set(rows.map((r) => r.site).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'))} value={site} onChange={setSite} />
        <HeaderFilter label="Status" all="Tất cả Status" options={() => [...new Set(rows.map((r) => r.status).filter(Boolean))].sort()} value={status} onChange={setStatus} />
        <div className="ml-auto flex gap-2">
          {canWrite && (
            <button type="button" className={BTN.outline} onClick={() => { setError(''); setGiving(true); }}>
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
        <table className="tbl w-full">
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
                  {r.manual && <span className="ml-1.5 rounded-sm bg-amber-100 px-1.5 py-0.5 text-2xs text-amber-800">Chia thủ công</span>}
                </td>
                <td className="px-2 py-1.5" data-no-i18n>{r.site}</td>
                <td className="px-2 py-1.5">{r.position}</td>
                <td className="px-2 py-1.5" data-no-i18n>{r.status}</td>
                <td className="px-2 py-1.5 text-right tabular-nums" data-no-i18n>{r.needs}</td>
                <td className="px-2 py-1.5 text-right tabular-nums font-semibold" data-no-i18n>{r.target}</td>
                <td className="px-2 py-1.5 text-right tabular-nums" data-no-i18n>{Math.max(0, r.target - r.actual[5])}</td>
                {funnelCells(r.target, r.actual)}
                <td className="px-2 py-1.5 whitespace-nowrap">{actionStatus(planOf(r.target), r.actual)}</td>
                <td className="px-2 py-1.5 text-right whitespace-nowrap">
                  {canSplit(r.region) && <button type="button" className={LINK_BTN} onClick={() => openEdit(r)}>Chia thủ công</button>}
                  {canSplit(r.region) && r.pic && r.target > 0 && (
                    <button type="button" className={`${ICON_BTN_DANGER} -my-1.5 ml-1 align-middle`} disabled={busy} title="Xóa target" aria-label="Xóa target" onClick={() => void removeRow(r)}><Trash2 className="w-4 h-4" /></button>
                  )}
                </td>
              </tr>
            ))}
            {data && shown.length === 0 && <EmptyRow colSpan={15} title="Không có dòng chia nào cho bộ lọc này." />}
          </tbody>
        </table>
      </div>
      <p className="text-2xs text-slate-500">Mỗi ô phễu là thực tế / kế hoạch. Leads theo ngày tạo hồ sơ, R1 là số Passed, LU là số hẹn R2, SU là số đã phỏng vấn R2, R2 là số Passed R2, OB là số Joined.</p>

      {giving && data && (
        <GiveByPerson week={key} people={editablePics} data={data} needs={needs} sites={splittableSites} canSplit={canSplit}
          fresh={() => taSplitService.load(year, week, from, to)} save={setManual} onSaved={load} onClose={() => setGiving(false)} />
      )}
      {edit && (
        <Modal onClose={() => setEdit(null)} title="Chia thủ công" subtitle={<span data-no-i18n>{edit.site} · {edit.position} · {key}</span>} dismissable={false} bodyClassName="space-y-3 p-5">
            {edit.rows.map((row, i) => (
              <div key={i} className="flex items-center gap-2">
                <select className={`${FIELD_BASE} flex-1 min-w-0`} value={row.pic} onChange={(e) => setEdit({ ...edit, rows: edit.rows.map((x, j) => (j === i ? { ...x, pic: e.target.value } : x)) })}>
                  <option value="">Chọn người</option>
                  {[...new Set([...editablePics, ...(row.pic ? [row.pic] : [])])].map((p) => <option key={p} value={p} data-no-i18n>{p}</option>)}
                </select>
                <input className={`${FIELD_BASE} w-20 text-right`} type="number" min={0} inputMode="numeric" value={row.value} aria-label="Target"
                  onChange={(e) => setEdit({ ...edit, rows: edit.rows.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} />
                <button type="button" aria-label="Xóa dòng" onClick={() => setEdit({ ...edit, rows: edit.rows.filter((_, j) => j !== i) })}><Trash2 className="w-4 h-4 text-slate-400 hover:text-red-600" /></button>
              </div>
            ))}
            <button type="button" className={BTN.outline} onClick={() => setEdit({ ...edit, rows: [...edit.rows, { pic: '', value: '' }] })}><Plus className="w-4 h-4" /> Thêm người</button>
            <p className={`text-xs ${edit.needs > 0 && editTotal !== edit.needs ? 'text-amber-700' : 'text-slate-600'}`} data-no-i18n>
              Đã giao <b>{editTotal}</b> / Needs <b>{edit.needs}</b>
            </p>
            {editTotal > edit.needs && <p className="text-xs text-slate-600">Giao dư so với Needs, vẫn lưu được.</p>}
            {error && <p className="text-xs text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              {edit.hasManual && (
                <button type="button" className={`${BTN.outline} mr-auto`} disabled={busy} onClick={() => void run(() => setManual(edit, []), () => setEdit(null))}>Về chia tự động</button>
              )}
              <button type="button" className={BTN.outline} onClick={() => setEdit(null)}>Hủy</button>
              <button type="button" className={BTN.primary} disabled={busy} onClick={saveEdit}>Lưu</button>
            </div>
</Modal>
      )}

      {cfg && (
        <Modal onClose={() => setCfg(null)} title="Cấu hình chia tự động" size="lg" dismissable={false} bodyClassName="space-y-4 p-5">
<section className="space-y-2">
              <h4 className={H.sub}>Phần của Intern theo miền (%)</h4>
              {['Miền Bắc', 'Miền Trung', 'Miền Nam'].map((m) => (
                <label key={m} className="flex items-center gap-2 text-xs">
                  <span className="w-28" data-no-i18n>{m}</span>
                  <input className={`${FIELD_BASE} w-24 text-right`} type="number" min={0} max={100} value={Math.round((cfg.internShare[m] ?? 0) * 100)}
                    onChange={(e) => setCfg({ ...cfg, internShare: { ...cfg.internShare, [m]: Math.min(100, Math.max(0, Number(e.target.value) || 0)) / 100 } })} />
                </label>
              ))}
              <label className="flex items-center gap-2 text-xs">
                <span className="w-28">Rank bắt đầu bằng</span>
                <input className={`${FIELD_BASE} w-24`} value={cfg.rankPrefix} onChange={(e) => setCfg({ ...cfg, rankPrefix: e.target.value })} />
              </label>
              <label className="flex items-center gap-2 text-xs">
                <span className="w-28">Trừ kho có chữ</span>
                <input className={`${FIELD_BASE} w-48`} value={cfg.excludeSite} onChange={(e) => setCfg({ ...cfg, excludeSite: e.target.value })} />
              </label>
            </section>

            <section className="space-y-2">
              <h4 className={H.sub}>Intern nhận chia</h4>
              {cfg.interns.map((it, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select className={`${FIELD_BASE} flex-1 min-w-0`} value={it.pic} onChange={(e) => setCfg({ ...cfg, interns: cfg.interns.map((x, j) => (j === i ? { ...x, pic: e.target.value } : x)) })}>
                    <option value="">Chọn người</option>
                    {[...new Set([...allPics, ...(it.pic ? [it.pic] : [])])].map((p) => <option key={p} value={p} data-no-i18n>{p}</option>)}
                  </select>
                  <select className={FIELD_BASE} value={it.region} onChange={(e) => setCfg({ ...cfg, interns: cfg.interns.map((x, j) => (j === i ? { ...x, region: e.target.value } : x)) })}>
                    {['Miền Bắc', 'Miền Trung', 'Miền Nam'].map((m) => <option key={m} value={m} data-no-i18n>{m}</option>)}
                  </select>
                  <button type="button" aria-label="Xóa dòng" onClick={() => setCfg({ ...cfg, interns: cfg.interns.filter((_, j) => j !== i) })}><Trash2 className="w-4 h-4 text-slate-400 hover:text-red-600" /></button>
                </div>
              ))}
              <button type="button" className={BTN.outline} onClick={() => setCfg({ ...cfg, interns: [...cfg.interns, { pic: '', region: 'Miền Bắc' }] })}><Plus className="w-4 h-4" /> Thêm Intern</button>
            </section>

            <section className="space-y-2">
              <h4 className={H.sub}>Người hỗ trợ (% nằm trong Needs)</h4>
              {cfg.support.map((s, i) => {
                const up = (patch: Partial<typeof s>) => setCfg({ ...cfg, support: cfg.support.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                return (
                  <div key={i} className="grid grid-cols-[1fr_1fr_1fr_5rem_auto] items-center gap-2">
                    <select className={`${FIELD_BASE} min-w-0`} value={s.site} onChange={(e) => up({ site: e.target.value })}>
                      <option value="">Chọn kho</option>
                      {[...new Set([...sites, ...(s.site ? [s.site] : [])])].map((x) => <option key={x} value={x} data-no-i18n>{x}</option>)}
                    </select>
                    <select className={`${FIELD_BASE} min-w-0`} value={s.position} onChange={(e) => up({ position: e.target.value })}>
                      <option value="">Chọn vị trí</option>
                      {[...new Set([...(data?.positions ?? []).filter((p) => p.site === s.site).map((p) => p.position), ...(s.position ? [s.position] : [])])].map((x) => <option key={x} value={x}>{x}</option>)}
                    </select>
                    <select className={`${FIELD_BASE} min-w-0`} value={s.pic} onChange={(e) => up({ pic: e.target.value })}>
                      <option value="">Chọn người</option>
                      {[...new Set([...allPics, ...(s.pic ? [s.pic] : [])])].map((p) => <option key={p} value={p} data-no-i18n>{p}</option>)}
                    </select>
                    <input className={`${FIELD_BASE} text-right`} type="number" min={0} max={100} aria-label="%" value={Math.round(s.pct * 100)} onChange={(e) => up({ pct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) / 100 })} />
                    <button type="button" aria-label="Xóa dòng" onClick={() => setCfg({ ...cfg, support: cfg.support.filter((_, j) => j !== i) })}><Trash2 className="w-4 h-4 text-slate-400 hover:text-red-600" /></button>
                  </div>
                );
              })}
              <button type="button" className={BTN.outline} onClick={() => setCfg({ ...cfg, support: [...cfg.support, { site: '', position: '', pic: '', pct: 0.1 }] })}><Plus className="w-4 h-4" /> Thêm người hỗ trợ</button>
            </section>

            <section className="space-y-2">
              <h4 className={H.sub}>Kho, vị trí cố định số người mỗi Intern tuyển</h4>
              {cfg.overrides.map((o, i) => {
                const up = (patch: Partial<typeof o>) => setCfg({ ...cfg, overrides: cfg.overrides.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                return (
                  <div key={i} className="grid grid-cols-[1fr_1fr_5rem_auto] items-center gap-2">
                    <select className={`${FIELD_BASE} min-w-0`} value={o.site} onChange={(e) => up({ site: e.target.value })}>
                      <option value="">Chọn kho</option>
                      {[...new Set([...sites, ...(o.site ? [o.site] : [])])].map((x) => <option key={x} value={x} data-no-i18n>{x}</option>)}
                    </select>
                    <select className={`${FIELD_BASE} min-w-0`} value={o.position} onChange={(e) => up({ position: e.target.value })}>
                      <option value="">Chọn vị trí</option>
                      {[...new Set([...(data?.positions ?? []).filter((p) => p.site === o.site).map((p) => p.position), ...(o.position ? [o.position] : [])])].map((x) => <option key={x} value={x}>{x}</option>)}
                    </select>
                    <input className={`${FIELD_BASE} text-right`} type="number" min={0} aria-label="Số người" value={o.perIntern} onChange={(e) => up({ perIntern: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
                    <button type="button" aria-label="Xóa dòng" onClick={() => setCfg({ ...cfg, overrides: cfg.overrides.filter((_, j) => j !== i) })}><Trash2 className="w-4 h-4 text-slate-400 hover:text-red-600" /></button>
                  </div>
                );
              })}
              <button type="button" className={BTN.outline} onClick={() => setCfg({ ...cfg, overrides: [...cfg.overrides, { site: '', position: '', perIntern: 1 }] })}><Plus className="w-4 h-4" /> Thêm dòng</button>
            </section>

            {error && <p className="text-xs text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className={BTN.outline} onClick={() => setCfg(null)}>Hủy</button>
              <button type="button" className={BTN.primary} disabled={busy} onClick={() => void run(() => taSplitService.saveSettings(cfg), () => setCfg(null))}>Lưu cấu hình</button>
            </div>
</Modal>
      )}
    </div>
  );
};
