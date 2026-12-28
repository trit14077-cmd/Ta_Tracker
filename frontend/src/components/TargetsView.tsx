// Chuyển từ OLD/src/components/TargetsView.tsx (M6-1). Giữ giao diện; dữ liệu qua opsService (RPC 0015 + bảng qua PostgREST, RLS).
import React, { useCallback, useEffect, useState } from 'react';
import { Target, Trash2 } from 'lucide-react';
import { EmptyRow } from './EmptyState.tsx';
import { opsService as dataService, type TargetRow } from '../services/opsService.ts';
import type { DropdownDataResponse } from '../services/candidateService.ts';
import type { UserProfile } from '../services/authService.ts';
import { isoWeekKey } from '../../../shared/opsRules.ts';
import { ffmService } from '../services/ffmService.ts';
import { INTERN_WEIGHT, TA_WEIGHT, previousWeek, splitTargets, totalNeeds } from '../../../shared/targetSplit.ts';

import { BTN, SEG, segBtn, ICON_BTN_DANGER, CARD, H } from './ui.tsx';
import { TaSplitPanel } from './TaSplitPanel.tsx';
import { TaSplitRoles } from './TaSplitRoles.tsx';
import { TaTargetReport } from './TaTargetReport.tsx';
import { confirmDialog } from './overlay.tsx';
import { HeaderFilter } from './HeaderFilter.tsx';
/** Tên dòng target chung cho cả nhóm (không gắn TA nào) trong ô lọc. */
const COMMON = 'Target chung (Tất cả TA)';
const TYPES: { key: string; label: string }[] = [
  { key: 'day', label: 'Ngày' },
  { key: 'week', label: 'Tuần' },
  { key: 'month', label: 'Tháng' },
  { key: 'year', label: 'Năm' },
];
const localToday = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const currentKey = (type: string) => {
  const t = localToday();
  return type === 'day' ? t : type === 'month' ? t.slice(0, 7) : type === 'year' ? t.slice(0, 4) : isoWeekKey(t);
};
const fmt = (iso: string) => iso.split('-').reverse().join('/');

/**
 * Targets by day, week, month or year, for everyone or per TA / position / department. Actual = OB Joined (by OB date)
 * in the period. Admin sets the targets; a TA sees the overall ones and their own.
 */
export const TargetsView: React.FC<{ user: UserProfile; dropdowns: DropdownDataResponse }> = ({ user, dropdowns }) => {
  const [mode, setMode] = useState<'report' | 'person' | 'split' | 'roles'>('report');
  const [type, setType] = useState('week');
  const [key, setKey] = useState(currentKey('week'));
  const [rows, setRows] = useState<TargetRow[]>([]);
  const [range, setRange] = useState<[string, string] | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ pic: '', position: '', dept: '', value: '' });
  const [msg, setMsg] = useState('');
  const isAdmin = user.role === 'admin';
  const managed = user.managed_pics ?? [];
  const canWrite = isAdmin || managed.length > 0;
  const canEditPic = (pic: string) => isAdmin || managed.includes(pic);
  // Target tự tính từ FFM (chưa lưu): hiện sẵn cho những người chưa có target tuần riêng.
  const [auto, setAuto] = useState<{ pic: string; value: number; actual: number }[]>([]);
  const [autoNote, setAutoNote] = useState('');
  const [fPic, setFPic] = useState<string[]>();
  const [fPosition, setFPosition] = useState<string[]>();
  const [fDept, setFDept] = useState<string[]>();
  const [needs, setNeeds] = useState<{ week: number; total: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await dataService.getTargets(type, key);
      setRows(r.targets);
      setRange([r.from, r.to]);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được target.');
      setRows([]);
    }
  }, [type, key]);
  useEffect(() => {
    load();
  }, [load]);

  const picList = (dropdowns.lists['pic'] || []).filter((o) => o.active).map((o) => o.value).join('|');
  useEffect(() => {
    let dead = false;
    setAuto([]);
    setAutoNote('');
    setNeeds(null);
    const wk = type === 'week' ? previousWeek(key) : null;
    if (!wk || !range) return;
    (async () => {
      try {
        const { positions: ffm } = await ffmService.load(wk.year);
        const total = totalNeeds(ffm, wk.week);
        if (dead) return;
        setNeeds({ week: wk.week, total });
        if (total <= 0) {
          setAutoNote(`FFM chưa có số Needs của tuần ${wk.week} nên chưa tự tính được target.`);
          return;
        }
        const saved = new Set(rows.filter((r) => r.pic && !r.position && !r.dept).map((r) => r.pic));
        const split = splitTargets(total, picList ? picList.split('|') : []);
        const todo = split.filter((r) => !saved.has(r.pic));
        const got = await Promise.all(todo.map(async (r) => ({ pic: r.pic, value: r.value, actual: await dataService.targetActual(r.pic, range[0], range[1]) })));
        if (dead) return;
        setAuto(got.filter((g): g is { pic: string; value: number; actual: number } => g.actual !== null));
        setAutoNote(`Target tự tính: tổng Needs tuần ${wk.week} trong FFM là ${total}, chia theo tỷ lệ TA ${TA_WEIGHT} : Intern ${INTERN_WEIGHT}. Sửa tay một dòng rồi lưu thì số đó thay cho số tự tính.`);
      } catch {
        if (!dead) setAutoNote('Không đọc được FFM nên chưa tự tính được target.');
      }
    })();
    return () => { dead = true; };
  }, [type, key, range, rows, picList]);

  const save = async () => {
    setMsg('');
    setError('');
    try {
      await dataService.putTarget({ period_type: type, period_key: key, pic: form.pic, position: form.position, dept: form.dept, value: Number(form.value) });
      setMsg('Đã lưu target.');
      setForm({ ...form, value: '' });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được target.');
    }
  };

  // Bộ lọc chỉ áp cho bảng; số "Đã giao" vẫn tính trên mọi dòng. Dòng tự tính không có vị trí, phòng ban.
  const hit = (pic: string, position: string, dept: string) =>
    (!fPic || fPic.includes(pic || COMMON)) && (!fPosition || fPosition.includes(position)) && (!fDept || fDept.includes(dept));
  const shownRows = rows.filter((r) => hit(r.pic, r.position, r.dept));
  const shownAuto = auto.filter((a) => hit(a.pic, '', ''));
  const lines = [...rows, ...auto.map((a) => ({ pic: a.pic, position: '', dept: '' }))];
  const options = (pick: (r: (typeof lines)[number]) => string) => [...new Set(lines.map(pick))].sort((a, b) => a.localeCompare(b, 'vi'));

  const allPics = (dropdowns.lists['pic'] || []).filter((o) => o.active).map((o) => o.value);
  const pics = allPics.filter(canEditPic);
  // Tổng target đã giao cho từng người (dòng riêng từng PIC, chưa chia theo vị trí/phòng ban) = dòng đã lưu + dòng tự tính.
  const assigned = rows.filter((r) => r.pic && !r.position && !r.dept).reduce((s, r) => s + r.value, 0) + auto.reduce((s, a) => s + a.value, 0);
  const depts = (dropdowns.lists['dept'] || []).filter((o) => o.active).map((o) => o.value);
  const positions = (dropdowns.lists['position'] || []).filter((o) => o.active).map((o) => o.value);
  const input = 'h-9 px-2.5 text-sm border border-line-strong rounded-lg bg-white';

  const modeSwitch = (
    <div className={`${SEG} w-fit`}>
      <button type="button" onClick={() => setMode('report')} className={segBtn(mode === 'report')}>Báo cáo TA</button>
      <button type="button" onClick={() => setMode('person')} className={segBtn(mode === 'person')}>Theo người</button>
      <button type="button" onClick={() => setMode('split')} className={segBtn(mode === 'split')}>Theo kho, vị trí</button>
      {isAdmin && <button type="button" onClick={() => setMode('roles')} className={segBtn(mode === 'roles')}>Phân quyền chia</button>}
    </div>
  );
  if (mode === 'roles' && isAdmin) return <div className="space-y-4">{modeSwitch}<TaSplitRoles /></div>;
  if (mode === 'report') return <TaTargetReport user={user} lead={modeSwitch} />;
  if (mode === 'split') return <div className="space-y-4">{modeSwitch}<TaSplitPanel user={user} dropdowns={dropdowns} /></div>;

  return (
    <div className="space-y-4">
      {modeSwitch}
      <div data-tour="tgt-period" className={`${CARD} p-3 flex flex-wrap items-center gap-2`}>
        <div className={SEG}>
          {TYPES.map((t) => (
            <button key={t.key} type="button" onClick={() => { setType(t.key); setKey(currentKey(t.key)); }} className={segBtn(type === t.key)}>{t.label}</button>
          ))}
        </div>
        {type === 'day' && <input type="date" value={key} onChange={(e) => e.target.value && setKey(e.target.value)} className={input} />}
        {type === 'week' && <input type="week" value={key} onChange={(e) => e.target.value && setKey(e.target.value)} className={input} />}
        {type === 'month' && <input type="month" value={key} onChange={(e) => e.target.value && setKey(e.target.value)} className={input} />}
        {type === 'year' && <input type="number" min={2000} max={2100} value={key} onChange={(e) => /^\d{4}$/.test(e.target.value) && setKey(e.target.value)} className={`${input} w-24`} />}
        {range && <span className="text-xs text-slate-500" data-no-i18n>{fmt(range[0])} – {fmt(range[1])}</span>}
        <HeaderFilter label="TA" all="Tất cả TA" options={() => options((r) => r.pic || COMMON)} value={fPic} onChange={setFPic} />
        <HeaderFilter label="Vị trí" all="Tất cả vị trí" options={() => options((r) => r.position)} value={fPosition} onChange={setFPosition} />
        <HeaderFilter label="Phòng ban" all="Tất cả phòng ban" options={() => options((r) => r.dept)} value={fDept} onChange={setFDept} />
        <span className="ml-auto text-xs text-slate-500">Thực tế = số OB Joined có ngày OB trong kỳ.</span>
      </div>

      {error && <p className="text-xs text-red-700">{error}</p>}
      {autoNote && <p className="text-xs text-slate-600">{autoNote}</p>}
      {needs && needs.total > 0 && (
        <div className={`rounded-lg border px-3 py-2 text-xs ${assigned > needs.total ? 'border-red-300 bg-red-50 text-red-800' : 'border-slate-200 bg-white text-slate-700'}`} data-no-i18n>
          Needs tuần {needs.week}: <b>{needs.total}</b> · {isAdmin ? 'Đã giao' : 'Đã giao (phần bạn xem được)'}: <b>{assigned}</b> · {assigned > needs.total ? <>Vượt Needs: <b>{assigned - needs.total}</b>. Cần giảm bớt target.</> : <>Còn lại: <b>{needs.total - assigned}</b></>}
        </div>
      )}

      <div data-tour="tgt-table" className={`${CARD} overflow-x-auto`}>
        <table className="tbl w-full">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2 text-left">TA</th>
              <th className="px-3 py-2 text-left">Vị trí</th>
              <th className="px-3 py-2 text-left">Phòng ban</th>
              <th className="px-3 py-2 text-right">Target</th>
              <th className="px-3 py-2 text-right">Thực tế</th>
              <th className="px-3 py-2 text-left w-1/4">% đạt</th>
              {canWrite && <th className="px-3 py-2" />}
            </tr>
          </thead>
          <tbody>
            {shownRows.map((t) => {
              const pct = t.pct ?? 0;
              return (
                <tr key={t.id} className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={() => canEditPic(t.pic) && setForm({ pic: t.pic, position: t.position, dept: t.dept, value: String(t.value) })} title={canEditPic(t.pic) ? 'Bấm để sửa' : undefined}>
                  <td className="px-3 py-2 font-semibold" data-no-i18n>{t.pic || 'Tất cả TA'}</td>
                  <td className="px-3 py-2" data-no-i18n>{t.position || '—'}</td>
                  <td className="px-3 py-2" data-no-i18n>{t.dept || '—'}</td>
                  <td className="px-3 py-2 text-right" data-no-i18n>{t.value}</td>
                  <td className="px-3 py-2 text-right font-bold" data-no-i18n>{t.actual}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-slate-100 rounded-sm">
                        <div className={`h-2 rounded-sm ${pct >= 100 ? 'bg-emerald-500' : pct >= 70 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${Math.min(100, pct)}%` }} />
                      </div>
                      <span className="w-12 text-right" data-no-i18n>{t.pct === null ? '—' : `${t.pct}%`}</span>
                    </div>
                  </td>
                  {canWrite && (
                    <td className="px-3 py-2 text-right">
                      {canEditPic(t.pic) && <button type="button" onClick={async (e) => { e.stopPropagation(); if (await confirmDialog('Xóa target này?')) dataService.deleteTarget(t.id).then(load, (err) => setError(err instanceof Error ? err.message : 'Không xóa được.')); }} className={ICON_BTN_DANGER} title="Xóa">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>}
                    </td>
                  )}
                </tr>
              );
            })}
            {shownAuto.map((a) => {
              const pct = a.value > 0 ? Math.round((a.actual * 1000) / a.value) / 10 : null;
              return (
                <tr key={`auto-${a.pic}`} className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={() => canEditPic(a.pic) && setForm({ pic: a.pic, position: '', dept: '', value: String(a.value) })} title={canEditPic(a.pic) ? 'Bấm để sửa' : undefined}>
                  <td className="px-3 py-2 font-semibold" data-no-i18n>{a.pic} <span className="ml-1 rounded-sm bg-slate-100 px-1.5 py-0.5 text-2xs font-medium text-slate-500">Tự tính</span></td>
                  <td className="px-3 py-2">—</td>
                  <td className="px-3 py-2">—</td>
                  <td className="px-3 py-2 text-right" data-no-i18n>{a.value}</td>
                  <td className="px-3 py-2 text-right font-bold" data-no-i18n>{a.actual}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-slate-100 rounded-sm">
                        <div className={`h-2 rounded-sm ${(pct ?? 0) >= 100 ? 'bg-emerald-500' : (pct ?? 0) >= 70 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
                      </div>
                      <span className="w-12 text-right" data-no-i18n>{pct === null ? '—' : `${pct}%`}</span>
                    </div>
                  </td>
                  {canWrite && <td className="px-3 py-2" />}
                </tr>
              );
            })}
            {lines.length > 0 && shownRows.length + shownAuto.length === 0 && <EmptyRow colSpan={canWrite ? 7 : 6} title="Không có target nào khớp bộ lọc." />}
            {rows.length === 0 && auto.length === 0 && (
              <EmptyRow
                colSpan={canWrite ? 7 : 6}
                icon={Target}
                title="Chưa có target cho kỳ này."
                hint={canWrite ? undefined : 'Admin sẽ nhập target cho kỳ này.'}
                actions={canWrite ? [{ label: 'Nhập target', onClick: () => document.getElementById('target-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }] : []}
              />
            )}
          </tbody>
        </table>
      </div>

      {canWrite && (
        <div id="target-form" data-tour="tgt-form" className={`${CARD} p-3`}>
          <h3 className={`${H.card} mb-2`}>Đặt target cho kỳ đang xem</h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
            <select value={form.pic} onChange={(e) => setForm({ ...form, pic: e.target.value })} className={input}>
              {isAdmin && <option value="">Tất cả TA</option>}
              {pics.map((p) => <option key={p}>{p}</option>)}
            </select>
            <select value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} className={input}>
              <option value="">Mọi vị trí</option>
              {positions.map((p) => <option key={p}>{p}</option>)}
            </select>
            <select value={form.dept} onChange={(e) => setForm({ ...form, dept: e.target.value })} aria-label="Phòng ban" className={input}>
              <option value="">Tất cả phòng ban</option>
              {[...new Set([...depts, ...(form.dept ? [form.dept] : [])])].map((d) => <option key={d} data-no-i18n>{d}</option>)}
            </select>
            <input type="number" min={0} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} placeholder="Target" className={input} />
            <button type="button" disabled={form.value === ''} onClick={save} className={BTN.primary}>Lưu target</button>
          </div>
          {msg && <p className="text-xs text-emerald-700 mt-1">{msg}</p>}
          <p className="text-xs text-slate-500 mt-2">Cùng TA, vị trí và phòng ban thì lưu lại sẽ cập nhật target cũ. Bấm vào một dòng để sửa.</p>
        </div>
      )}
    </div>
  );
};
