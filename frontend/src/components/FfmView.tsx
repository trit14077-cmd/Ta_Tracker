// Tab FFM (migration 0060): 3 màn con — FFM (chi tiết theo tuần), FFM Summary (tổng theo dept/region + so tuần trước),
// RPV2 (so theo tháng). Dữ liệu lấy từ sheet; admin dán lại mỗi năm qua "Nhập từ Sheets".
import { totalNeeds } from '../../../shared/targetSplit.ts';
import { ClipboardPaste, TrendingUp } from 'lucide-react';
import { EmptyState } from './EmptyState.tsx';
import { BTN, FIELD, FilterActions, FilterCard, FilterField, subTab } from './ui.tsx';
import { useHeroKpis } from './PageHero.tsx';
import React, { useEffect, useMemo, useState } from 'react';
import type { UserProfile } from '../services/authService.ts';
import { ffmService, type FfmAddedSite } from '../services/ffmService.ts';
import {
  defaultWeek, distinctValues, ffmTone, filterPositions, parseFfmTable, parseFfmTsv, parseRpv2Table, parseRpv2DcTable,
  totalsByDept, totalsForWeek, type FfmFilter, type FfmMonthly, type FfmMonthlyDc, type FfmPosition, type FfmTotals,
  type FfmWeekField, type FfmWeekValues,
} from '../../../shared/ffm.ts';
import { FFM_REGIONS, validateNewSite } from '../../../shared/ffmSites.ts';
import { buildMonthly, buildMonthlyDc, buildSummary, type SummaryRow } from '../../../shared/ffmSummary.ts';
import {
  applyPositionPatch, positionPatch, weekPatch, type FfmPatch, type PositionField, type WeekEditField,
} from '../../../shared/ffmEdit.ts';

type Sub = 'ffm' | 'summary' | 'rpv2';

const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);
const num = (v: number | null | undefined) => (v === null || v === undefined ? '—' : String(v));
/** Đọc một ô số của tuần; ô chữ hoặc trống thành null. */
const nv = (v: FfmWeekValues, k: FfmWeekField): number | null => {
  const x = v[k];
  return typeof x === 'number' ? x : null;
};
const toneClass: Record<ReturnType<typeof ffmTone>, string> = {
  bad: 'text-red-600 font-semibold', warn: 'text-blue-600 font-semibold', good: 'text-green-600 font-semibold', none: 'text-slate-500',
};
const card = 'bg-white border border-[#E6EAF1] rounded-xl shadow-sm';
const th = 'px-2 py-1.5 text-left text-xs font-semibold text-slate-600 bg-slate-50 border-b border-slate-200 whitespace-nowrap';
const td = 'px-2 py-1.5 text-xs text-slate-800 border-b border-slate-100 whitespace-nowrap';
// 7 cột đầu (Dept…AP) cố định khi cuộn ngang, giống Sheet: left và độ rộng khai báo sẵn để Tailwind nhận ra.
const FZ = [
  'sticky left-[0px] w-[80px] min-w-[80px] max-w-[80px]',
  'sticky left-[80px] w-[80px] min-w-[80px] max-w-[80px]',
  'sticky left-[160px] w-[130px] min-w-[130px] max-w-[130px]',
  'sticky left-[290px] w-[140px] min-w-[140px] max-w-[140px]',
  'sticky left-[430px] w-[110px] min-w-[110px] max-w-[110px]',
  'sticky left-[540px] w-[60px] min-w-[60px] max-w-[60px]',
  'sticky left-[600px] w-[50px] min-w-[50px] max-w-[50px] border-r border-slate-300',
].map((c) => `${c} overflow-hidden text-ellipsis`);
const sel = 'border border-slate-300 rounded px-2 py-1 text-xs bg-white';

function allWeeksOf(positions: FfmPosition[]): string[] {
  const s = new Set<string>();
  for (const p of positions) for (const w of Object.keys(p.weeks)) s.add(w);
  return [...s].sort((a, b) => Number(a) - Number(b));
}

export const FfmView: React.FC<{ user: UserProfile }> = ({ user }) => {
  const isAdmin = user.role === 'admin';
  const [years, setYears] = useState<number[]>([]);
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [positions, setPositions] = useState<FfmPosition[]>([]);
  const [monthly, setMonthly] = useState<FfmMonthly[]>([]);
  const [monthlyDc, setMonthlyDc] = useState<FfmMonthlyDc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sub, setSub] = useState<Sub>('ffm');
  const [week, setWeek] = useState<string | null>(null);
  const [filter, setFilter] = useState<FfmFilter>({});
  const [importOpen, setImportOpen] = useState(false);
  const [siteOpen, setSiteOpen] = useState(false);

  /** Sửa một vị trí (admin). Kết quả là patch hoặc thông báo lỗi nhập liệu. */
  const editPosition = async (p: FfmPosition, result: FfmPatch | string) => {
    if (typeof result === 'string') { setError(result); return; }
    if (!p.id) { setError('Không xác định được vị trí để lưu.'); return; }
    try {
      await ffmService.savePosition(p.id, result);
      setError(null);
      setPositions((list) => list.map((x) => (x.id === p.id ? applyPositionPatch(x, result) : x)));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  /** Sửa AP hoặc FFM/RQ theo tháng của một dept × region (admin, tab RPV2). */
  const editMonthly = async (dept: string, region: string, month: number, field: 'ap' | 'ffm_rq', raw: string) => {
    const s = raw.trim();
    const value = field === 'ffm_rq' && s.endsWith('%') ? Number(s.slice(0, -1)) / 100 : Number(s);
    if (s === '' || !Number.isFinite(value) || value < 0) { setError('Số không hợp lệ.'); return; }
    try {
      await ffmService.saveMonthly(year, month, dept, region, { [field]: value });
      setError(null);
      setMonthly((list) => {
        const has = list.some((m) => m.month === month && m.dept === dept && m.region === region);
        if (!has) return [...list, { month, dept, region, ap: null, request: null, actual: null, ffm_rq: null, [field]: value } as FfmMonthly];
        return list.map((m) => (m.month === month && m.dept === dept && m.region === region ? { ...m, [field]: value } : m));
      });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    ffmService.years().then((ys) => {
      setYears(ys);
      if (ys.length && !ys.includes(year)) setYear(ys[0]);
    }).catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    setLoading(true);
    setError(null);
    ffmService.load(year).then(({ positions: p, monthly: m, monthlyDc: d }) => {
      setMonthlyDc(d);
      setPositions(p);
      setMonthly(m);
      setWeek((prev) => {
        const weeks = allWeeksOf(p);
        if (prev && weeks.includes(prev)) return prev;
        return defaultWeek(p) ?? weeks[weeks.length - 1] ?? null;
      });
    }).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  }, [year]);

  const weeks = useMemo(() => allWeeksOf(positions), [positions]);
  const prevWeek = useMemo(() => {
    if (!week) return null;
    const i = weeks.indexOf(week);
    return i > 0 ? weeks[i - 1] : null;
  }, [weeks, week]);
  const filtered = useMemo(() => filterPositions(positions, filter), [positions, filter]);
  const depts = useMemo(() => distinctValues(positions, 'dept'), [positions]);
  const regions = useMemo(() => distinctValues(positions, 'region'), [positions]);
  const pics = useMemo(() => distinctValues(positions, 'pic'), [positions]);
  // Giao diện mới: số chính của tuần đang chọn (theo bộ lọc) lên đầu trang.
  const heroTotals = useMemo(() => (week ? totalsForWeek(filtered, week) : null), [filtered, week]);
  useHeroKpis(
    heroTotals && sub !== 'rpv2'
      ? [
          { label: `%FFM tuần ${week}`, value: heroTotals.ffmRq === null ? '—' : `${Math.round(heroTotals.ffmRq * 100)}%` },
          { label: 'Request', value: heroTotals.request },
          { label: 'Actual', value: heroTotals.actual },
          { label: 'GAP', value: heroTotals.gap },
        ]
      : undefined,
  );

  return (
    <div className="space-y-3">
      <div data-tour="ffm-filters">
      <FilterCard>
        <FilterField label="Năm" className="w-28">
          <select className={FIELD} value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {(years.length ? years : [year]).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </FilterField>
        {sub !== 'rpv2' && (
          <FilterField label="Tuần" className="w-32">
            <select className={FIELD} value={week ?? ''} onChange={(e) => setWeek(e.target.value || null)}>
              {weeks.map((w) => <option key={w} value={w}>Tuần {w}</option>)}
            </select>
          </FilterField>
        )}
        <FilterField label="Dept">
          <select className={FIELD} value={filter.dept ?? ''} onChange={(e) => setFilter({ ...filter, dept: e.target.value || undefined })}>
            <option value="">Tất cả Dept</option>
            {depts.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </FilterField>
        <FilterField label="Region">
          <select className={FIELD} value={filter.region ?? ''} onChange={(e) => setFilter({ ...filter, region: e.target.value || undefined })}>
            <option value="">Tất cả Region</option>
            {regions.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </FilterField>
        {sub === 'ffm' && (
          <FilterField label="PIC">
            <select className={FIELD} value={filter.pic ?? ''} onChange={(e) => setFilter({ ...filter, pic: e.target.value || undefined })}>
              <option value="">Tất cả PIC</option>
              {pics.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </FilterField>
        )}
        {isAdmin && (
          <FilterActions>
            <button type="button" className={siteOpen ? BTN.outlineOn : BTN.outline} onClick={() => setSiteOpen((v) => !v)}>
              {siteOpen ? 'Đóng quản lý site' : 'Quản lý site'}
            </button>
            <button type="button" className={importOpen ? BTN.outlineOn : BTN.primary} onClick={() => setImportOpen((v) => !v)}>
              <ClipboardPaste className="w-4 h-4" /> {importOpen ? 'Đóng nhập liệu' : 'Nhập từ Sheets'}
            </button>
          </FilterActions>
        )}
      </FilterCard>
      </div>

      <div data-tour="ffm-subs" className="flex gap-1 border-b border-slate-200">
        {([['ffm', 'FFM'], ['summary', 'FFM Summary'], ['rpv2', 'RPV2']] as [Sub, string][]).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setSub(k)} className={subTab(sub === k)}>
            {label}
          </button>
        ))}
      </div>

      {siteOpen && isAdmin && <SitePanel positions={positions} />}

      {importOpen && isAdmin && (
        <ImportPanel year={year} onDone={(y) => { setImportOpen(false); setYear(y); ffmService.years().then(setYears).catch(() => {}); }} />
      )}

      {error && <div className="text-xs text-red-600">{error}</div>}
      {loading ? (
        <div className="text-xs text-slate-500">Đang tải FFM…</div>
      ) : positions.length === 0 && monthly.length === 0 ? (
        <div className={card}>
          <EmptyState
            kind={isAdmin ? 'empty' : 'no_access'}
            icon={TrendingUp}
            title={`Chưa có số FFM năm ${year}.`}
            hint={isAdmin ? undefined : 'Liên hệ admin để nạp dữ liệu.'}
            actions={isAdmin && !importOpen ? [{ label: 'Nhập từ Sheets', icon: ClipboardPaste, onClick: () => setImportOpen(true) }] : []}
          />
        </div>
      ) : sub === 'ffm' ? (
        <>
          {isAdmin && <div className="text-xs text-slate-500">Admin: bấm vào ô để sửa, Enter để lưu, Esc để hủy.</div>}
          <FfmDetail positions={filtered} week={week} editable={isAdmin} onEdit={editPosition} />
        </>
      ) : sub === 'summary' ? (
        <FfmSummary positions={filtered} week={week} prevWeek={prevWeek} />
      ) : (
        <>
          <Rpv2Table monthly={monthly} filter={filter} editable={isAdmin} onEdit={editMonthly} />
          <Rpv2DcTable list={monthlyDc} filter={filter} />
        </>
      )}
    </div>
  );
};

/* ---------- FFM: chi tiết theo vị trí, có dòng tổng cho từng dept × region ---------- */
/* Ô sửa được (admin): bấm để nhập, Enter/rời ô để lưu, Esc để hủy. Ô không sửa được hiển thị như thường. */
function EditCell({ display, initial, editable, onCommit, className }: {
  display: React.ReactNode; initial: string; editable: boolean; onCommit: (raw: string) => void; className: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initial);
  if (!editable) return <td className={className}>{display}</td>;
  if (!editing) {
    return (
      <td className={`${className} cursor-pointer hover:bg-amber-50`} title="Bấm để sửa"
        onClick={() => { setDraft(initial); setEditing(true); }}>{display}</td>
    );
  }
  const finish = (save: boolean) => {
    setEditing(false);
    if (save && draft.trim() !== initial.trim()) onCommit(draft);
  };
  return (
    <td className={className}>
      <input autoFocus className="w-full min-w-[56px] border border-slate-400 rounded px-1 py-0.5 text-xs bg-white"
        value={draft} onChange={(e) => setDraft(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { setDraft(initial); finish(false); }
        }} />
    </td>
  );
}

const pctText = (v: number | null) => (v === null ? '' : String(Math.round(v * 1000) / 10).replace(/\.0$/, '') + '%');
const numText = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
const textOf = (x: unknown) => (typeof x === 'string' ? x : '');

function FfmDetail({ positions, week, editable, onEdit }: {
  positions: FfmPosition[]; week: string | null; editable: boolean;
  onEdit: (p: FfmPosition, result: FfmPatch | string) => void;
}) {
  if (!week) return <div className="text-xs text-slate-500">Chưa có tuần nào có số thực tế.</div>;
  const rows = [...positions].sort((a, b) =>
    a.dept.localeCompare(b.dept, 'vi') || a.region.localeCompare(b.region, 'vi') || a.site.localeCompare(b.site, 'vi') || a.position.localeCompare(b.position, 'vi'));
  const out: React.ReactNode[] = [];
  let lastKey = '';
  const flushTotal = (key: string, list: FfmPosition[]) => {
    const t = totalsForWeek(list, week);
    out.push(<TotalRow key={`t-${key}`} label={key.replace('|', ' · ')} t={t} needs={totalNeeds(list, Number(week))} />);
  };
  let bucket: FfmPosition[] = [];
  for (const p of rows) {
    const key = `${p.dept}|${p.region}`;
    if (key !== lastKey && bucket.length) { flushTotal(lastKey, bucket); bucket = []; }
    lastKey = key;
    bucket.push(p);
    const v = p.weeks[week] ?? {};
    const w: string = week;
    const posCommit = (field: PositionField) => (raw: string) => onEdit(p, positionPatch(field, raw));
    const weekCommit = (field: WeekEditField) => (raw: string) => onEdit(p, weekPatch(w, field, raw));
    out.push(
      <tr key={`${p.dept}|${p.region}|${p.site}|${p.position}|${p.pic}`} className="hover:bg-slate-50">
        <td className={`${td} ${FZ[0]} bg-white z-[1]`}>{p.dept}</td>
        <td className={`${td} ${FZ[1]} bg-white z-[1]`}>{p.region}</td>
        <EditCell className={`${td} ${FZ[2]} bg-white z-[1]`} editable={editable} display={p.site} initial={p.site} onCommit={posCommit('site')} />
        <EditCell className={`${td} ${FZ[3]} bg-white z-[1]`} editable={editable} display={p.position} initial={p.position} onCommit={posCommit('position')} />
        <EditCell className={`${td} ${FZ[4]} bg-white z-[1]`} editable={editable} display={p.pic} initial={p.pic} onCommit={posCommit('pic')} />
        <EditCell className={`${td} ${FZ[5]} bg-white z-[1]`} editable={editable} display={p.rank} initial={p.rank} onCommit={posCommit('rank')} />
        <EditCell className={`${td} ${FZ[6]} text-right bg-white z-[1]`} editable={editable} display={p.ap} initial={numText(p.ap)} onCommit={posCommit('ap')} />
        <EditCell className={`${td} text-right`} editable={editable} display={num(nv(v, 'request'))} initial={numText(nv(v, 'request'))} onCommit={weekCommit('request')} />
        <EditCell className={`${td} text-right`} editable={editable} display={num(nv(v, 'actual_end'))} initial={numText(nv(v, 'actual_end'))} onCommit={weekCommit('actual_end')} />
        {/* FFM/AP, FFM/RQ và GAP là công thức trên sheet: chỉ hiển thị, không sửa tay */}
        <EditCell className={`${td} text-right ${toneClass[ffmTone(nv(v, 'ffm_ap'))]}`} editable={false} display={pct(nv(v, 'ffm_ap'))} initial={pctText(nv(v, 'ffm_ap'))} onCommit={weekCommit('ffm_ap')} />
        <EditCell className={`${td} text-right ${toneClass[ffmTone(nv(v, 'ffm_rq'))]}`} editable={false} display={pct(nv(v, 'ffm_rq'))} initial={pctText(nv(v, 'ffm_rq'))} onCommit={weekCommit('ffm_rq')} />
        <EditCell className={`${td} text-right`} editable={false} display={num(nv(v, 'gap'))} initial={numText(nv(v, 'gap'))} onCommit={weekCommit('gap')} />
        <EditCell className={`${td} text-right`} editable={editable} display={num(nv(v, 'attrition'))} initial={numText(nv(v, 'attrition'))} onCommit={weekCommit('attrition')} />
        <EditCell className={td} editable={editable} display={textOf(v.status) || '—'} initial={textOf(v.status)} onCommit={weekCommit('status')} />
        {/* Needs lấy từ sheet, chỉ xem (Tab Target dùng số này để chia target) */}
        <td className={`${td} text-right`}>{num(nv(v, 'needs'))}</td>
        <EditCell className={`${td} text-right`} editable={editable} display={num(nv(v, 'ob'))} initial={numText(nv(v, 'ob'))} onCommit={weekCommit('ob')} />
        <EditCell className={`${td} max-w-[220px] truncate`} editable={editable} display={textOf(v.remark)} initial={textOf(v.remark)} onCommit={weekCommit('remark')} />
      </tr>,
    );
  }
  if (bucket.length) flushTotal(lastKey, bucket);
  return (
    <div className={`${card} overflow-auto max-h-[70vh]`}>
      <table className="min-w-full">
        <thead className="sticky top-0 z-20">
          <tr>
            {['Dept', 'Region', 'Site', 'Vị trí', 'PIC', 'Rank', 'AP', 'Request', 'Actual', 'FFM/AP', 'FFM/RQ', 'GAP', 'Attrition', 'Status', 'Needs', 'OB', 'Remark']
              .map((h, i) => <th key={h} className={`${th} ${i < 7 ? `${FZ[i]} z-30` : ''}`}>{h}</th>)}
          </tr>
        </thead>
        <tbody>{out}</tbody>
      </table>
    </div>
  );
}

function TotalRow({ label, t, needs }: { label: string; t: FfmTotals; needs: number }) {
  return (
    <tr className="bg-slate-100/70 font-semibold">
      <td className={`${td} sticky left-[0px] z-[1] bg-slate-100`} colSpan={6}>Tổng · {label}</td>
      <td className={`${td} ${FZ[6]} text-right bg-slate-100 z-[1]`}>{t.ap}</td>
      <td className={`${td} text-right`}>{t.request}</td>
      <td className={`${td} text-right`}>{t.actual}</td>
      <td className={`${td} text-right ${toneClass[ffmTone(t.ffmAp)]}`}>{pct(t.ffmAp)}</td>
      <td className={`${td} text-right ${toneClass[ffmTone(t.ffmRq)]}`}>{pct(t.ffmRq)}</td>
      <td className={`${td} text-right`}>{t.gap}</td>
      <td className={`${td} text-right`}>{t.attrition}</td>
      <td className={td} />
      <td className={`${td} text-right`}>{needs}</td>
      <td className={`${td} text-right`}>{t.ob}</td>
      <td className={td} />
    </tr>
  );
}

/* ---------- FFM Summary: thẻ KPI theo dept + bảng dept × region so với tuần trước ---------- */
function FfmSummary({ positions, week, prevWeek }: { positions: FfmPosition[]; week: string | null; prevWeek: string | null }) {
  if (!week) return <div className="text-xs text-slate-500">Chưa có tuần nào có số thực tế.</div>;
  const cur = totalsByDept(positions, week);
  const prev = prevWeek ? totalsByDept(positions, prevWeek) : new Map<string, FfmTotals>();
  const all = totalsForWeek(positions, week);
  const weeks = prevWeek ? [prevWeek, week] : [week];
  const allPrev = prevWeek ? totalsForWeek(positions, prevWeek) : null;
  const deltaPp = (c: number | null, p: number | null | undefined) =>
    c === null || p === null || p === undefined ? null : Math.round((c - p) * 100);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Kpi label="Tổng AP" value={String(all.ap)} />
        <Kpi label="Request" value={String(all.request)} />
        <Kpi label="Actual" value={String(all.actual)} />
        <Kpi label="FFM/RQ" value={pct(all.ffmRq)} delta={deltaPp(all.ffmRq, allPrev?.ffmRq)} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {[...cur.entries()].map(([dept, t]) => {
          const p = prev.get(dept);
          return (
            <div key={dept} className={`${card} p-3`}>
              <div className="text-xs font-semibold text-slate-800">{dept}</div>
              <div className="mt-1 text-xs text-slate-600">AP {t.ap} · Request {t.request} · Actual {t.actual} · GAP {t.gap}</div>
              <div className="mt-1 text-xs">
                FFM/AP <span className={toneClass[ffmTone(t.ffmAp)]}>{pct(t.ffmAp)}</span> · FFM/RQ <span className={toneClass[ffmTone(t.ffmRq)]}>{pct(t.ffmRq)}</span>
                {deltaPp(t.ffmRq, p?.ffmRq) !== null && (
                  <span className="ml-1 text-xs text-slate-500">({(deltaPp(t.ffmRq, p?.ffmRq) ?? 0) >= 0 ? '▲' : '▼'} {Math.abs(deltaPp(t.ffmRq, p?.ffmRq) ?? 0)} điểm so với tuần {prevWeek})</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <h3 className="text-xs font-semibold text-slate-700">Theo vùng</h3>
      <SummaryTable rows={buildSummary(positions, weeks, 'region')} weeks={weeks} showSite={false} />
      <h3 className="text-xs font-semibold text-slate-700">Theo kho (DC)</h3>
      <SummaryTable rows={buildSummary(positions, weeks, 'site')} weeks={weeks} showSite />
    </div>
  );
}

const SUM_COLS = ['Request', 'Actual', 'OB', 'Churn', 'GAP', 'FFM/AP', 'FFM/RQ'] as const;
const dash = (n: number) => (n === 0 ? '-' : String(n));

/** Bảng kiểu Sheet FFM_summary: mỗi tuần một cụm cột, có dòng tổng Dept và tổng toàn quốc. */
function SummaryTable({ rows, weeks, showSite }: { rows: SummaryRow[]; weeks: string[]; showSite: boolean }) {
  const cmp = weeks.length > 1;
  return (
    <div className={`${card} overflow-auto`}>
      <table className="min-w-full">
        <thead>
          <tr>
            <th className={th} rowSpan={2}>Dept</th>
            <th className={th} rowSpan={2}>Region</th>
            {showSite && <th className={th} rowSpan={2}>DC</th>}
            <th className={`${th} text-right`} rowSpan={2}>AP</th>
            {weeks.map((w) => <th key={w} className={`${th} text-center border-l border-slate-200`} colSpan={SUM_COLS.length}>Tuần {w}</th>)}
            {cmp && <th className={`${th} text-right border-l border-slate-200`} rowSpan={2}>Thay đổi FFM/RQ</th>}
          </tr>
          <tr>
            {weeks.flatMap((w) => SUM_COLS.map((c, i) => <th key={`${w}-${c}`} className={`${th} text-right ${i === 0 ? 'border-l border-slate-200' : ''}`}>{c}</th>))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const total = r.kind === 'dept' || r.kind === 'grand';
            const sub = r.kind === 'region' && showSite;
            const cls = total ? 'font-semibold bg-slate-50' : sub ? 'font-medium bg-slate-50/50' : '';
            const first = r.byWeek[weeks[0]];
            const last = r.byWeek[weeks[weeks.length - 1]];
            const d = cmp && first && last && first.ffmRq !== null && last.ffmRq !== null ? Math.round((last.ffmRq - first.ffmRq) * 100) : null;
            return (
              <tr key={i} className={`hover:bg-slate-100 ${cls}`}>
                <td className={td}>{r.kind === 'grand' ? 'Tổng toàn quốc' : r.kind === 'dept' ? `Tổng ${r.dept}` : r.dept}</td>
                <td className={td}>{r.kind === 'dept' || r.kind === 'grand' ? '' : showSite ? (sub ? `Tổng ${r.region}` : r.region) : r.label}</td>
                {showSite && <td className={td}>{r.kind === 'site' ? r.label : ''}</td>}
                <td className={`${td} text-right`}>{r.ap}</td>
                {weeks.map((w) => {
                  const t = r.byWeek[w];
                  return (
                    <React.Fragment key={w}>
                      <td className={`${td} text-right border-l border-slate-100`}>{dash(t.request)}</td>
                      <td className={`${td} text-right`}>{dash(t.actual)}</td>
                      <td className={`${td} text-right`}>{dash(t.ob)}</td>
                      <td className={`${td} text-right`}>{dash(t.attrition)}</td>
                      <td className={`${td} text-right`}>{dash(t.gap)}</td>
                      <td className={`${td} text-right ${toneClass[ffmTone(t.ffmAp)]}`}>{pct(t.ffmAp)}</td>
                      <td className={`${td} text-right ${toneClass[ffmTone(t.ffmRq)]}`}>{pct(t.ffmRq)}</td>
                    </React.Fragment>
                  );
                })}
                {cmp && <td className={`${td} text-right border-l border-slate-100`}>{d === null ? '—' : `${d >= 0 ? '▲' : '▼'} ${Math.abs(d)}`}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Kpi({ label, value, delta }: { label: string; value: string; delta?: number | null }) {
  return (
    <div className={`${card} p-3`}>
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-lg font-semibold text-slate-900">{value}</div>
      {delta !== undefined && delta !== null && (
        <div className={`text-xs ${delta >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta)} điểm so với tuần trước</div>
      )}
    </div>
  );
}

/* ---------- RPV2: so theo tháng, dept × region, tô màu FFM/RQ ---------- */
function Rpv2Table({ monthly, filter, editable, onEdit }: {
  monthly: FfmMonthly[]; filter: FfmFilter; editable: boolean;
  onEdit: (dept: string, region: string, month: number, field: 'ap' | 'ffm_rq', raw: string) => void;
}) {
  const { months, rows } = buildMonthly(monthly, filter);
  const label = (m: number) => `T${m}`;
  return (
    <div className={`${card} overflow-auto`}>
      <table className="min-w-full">
        <thead>
          <tr>
            <th className={th} rowSpan={2}>Dept</th>
            <th className={th} rowSpan={2}>Region</th>
            <th className={`${th} text-right`} rowSpan={2}>AP</th>
            {months.map((m) => <th key={m} className={`${th} text-center border-l border-slate-200`} colSpan={3}>{label(m)}</th>)}
          </tr>
          <tr>
            {months.flatMap((m) => ['Request', 'Actual', 'FFM/RQ'].map((c, i) => <th key={`${m}-${c}`} className={`${th} text-right ${i === 0 ? 'border-l border-slate-200' : ''}`}>{c}</th>))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const total = r.kind !== 'row';
            return (
              <tr key={i} className={`hover:bg-slate-100 ${total ? 'font-semibold bg-slate-50' : ''}`}>
                <td className={td}>{r.kind === 'grand' ? 'Tổng toàn quốc' : r.kind === 'dept' ? `Tổng ${r.dept}` : r.dept}</td>
                <td className={td}>{r.region}</td>
                {r.kind === 'row' ? (
                  <EditCell className={`${td} text-right`} editable={editable} display={r.ap}
                    initial={numText(r.ap)}
                    onCommit={(raw) => months.forEach((mo) => onEdit(r.dept, r.region, mo, 'ap', raw))} />
                ) : (
                  <td className={`${td} text-right`}>{r.ap}</td>
                )}
                {months.map((m) => {
                  const c = r.byMonth[m];
                  return (
                    <React.Fragment key={m}>
                      <td className={`${td} text-right border-l border-slate-100`}>{num(c?.request)}</td>
                      <td className={`${td} text-right`}>{num(c?.actual)}</td>
                      <td className={`${td} text-right ${toneClass[ffmTone(c?.ffmRq ?? null)]}`}>{pct(c?.ffmRq ?? null)}</td>
                    </React.Fragment>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- RPV2 theo từng DC: dept → vùng → DC, tô màu FFM/RQ như Sheet ---------- */
function Rpv2DcTable({ list, filter }: { list: FfmMonthlyDc[]; filter: FfmFilter }) {
  const { months, rows } = buildMonthlyDc(list, filter);
  if (!rows.length) {
    return <div className="text-xs text-slate-500 mt-3">Chưa có số RPV2 theo từng DC. Admin dán lại tab rpv2 (có cả phần theo DC ở nửa dưới) ở mục Nhập từ Sheets.</div>;
  }
  return (
    <div className="mt-3 space-y-1">
      <div className="text-sm font-semibold text-slate-800">RPV2 theo từng DC</div>
      <div className={`${card} overflow-auto`}>
        <table className="min-w-full">
          <thead>
            <tr>
              <th className={th} rowSpan={2}>Dept</th>
              <th className={th} rowSpan={2}>Region</th>
              <th className={th} rowSpan={2}>DC</th>
              <th className={`${th} text-right`} rowSpan={2}>AP</th>
              {months.map((m) => <th key={m} className={`${th} text-center border-l border-slate-200`} colSpan={3}>T{m}</th>)}
            </tr>
            <tr>
              {months.flatMap((m) => ['Request', 'Actual', 'FFM/RQ'].map((c, i) => <th key={`${m}-${c}`} className={`${th} text-right ${i === 0 ? 'border-l border-slate-200' : ''}`}>{c}</th>))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const total = r.kind !== 'dc';
              return (
                <tr key={i} className={`hover:bg-slate-100 ${total ? 'font-semibold bg-slate-50' : ''}`}>
                  <td className={td}>{r.kind === 'grand' ? 'Tổng toàn quốc' : r.kind === 'dept' ? `Tổng ${r.dept}` : r.dept}</td>
                  <td className={td}>{r.kind === 'region' ? `Tổng ${r.region}` : r.region}</td>
                  <td className={td}>{r.dc}</td>
                  <td className={`${td} text-right`}>{r.ap}</td>
                  {months.map((m) => {
                    const c = r.byMonth[m];
                    return (
                      <React.Fragment key={m}>
                        <td className={`${td} text-right border-l border-slate-100`}>{num(c?.request)}</td>
                        <td className={`${td} text-right`}>{num(c?.actual)}</td>
                        <td className={`${td} text-right ${toneClass[ffmTone(c?.ffmRq ?? null)]}`}>{pct(c?.ffmRq ?? null)}</td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------- Quản lý site (admin): xem site từ sheet + site đã thêm, thêm site mới ---------- */
function SitePanel({ positions }: { positions: FfmPosition[] }) {
  const [added, setAdded] = useState<FfmAddedSite[]>([]);
  const [dept, setDept] = useState('');
  const [region, setRegion] = useState<string>(FFM_REGIONS[0]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const reload = () => ffmService.listAddedSites().then(setAdded).catch((e: Error) => setMsg({ ok: false, text: e.message }));
  useEffect(() => { reload(); }, []);

  // Site từ sheet: lấy từ vị trí của năm đang xem (tính theo dept + vùng + site).
  const fromSheet = useMemo(() => {
    const m = new Map<string, { dept: string; region: string; name: string }>();
    for (const p of positions) {
      if (!p.site) continue;
      m.set(`${p.dept}|${p.region}|${p.site}`, { dept: p.dept, region: p.region, name: p.site });
    }
    return [...m.values()].sort((a, b) => a.dept.localeCompare(b.dept, 'vi') || a.region.localeCompare(b.region, 'vi') || a.name.localeCompare(b.name, 'vi'));
  }, [positions]);
  const depts = useMemo(() => [...new Set([...fromSheet, ...added].map((s) => s.dept))].sort((a, b) => a.localeCompare(b, 'vi')), [fromSheet, added]);

  const submit = async () => {
    setMsg(null);
    const existing = [...fromSheet, ...added];
    const err = validateNewSite({ dept, region, name }, existing);
    if (err) { setMsg({ ok: false, text: err }); return; }
    setBusy(true);
    try {
      await ffmService.addSite({ dept: dept.trim(), region, name: name.trim() });
      setMsg({ ok: true, text: `Đã thêm site "${name.trim()}".` });
      setName('');
      await reload();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${card} p-3 space-y-3`}>
      <div className="flex flex-wrap items-end gap-2 text-xs">
        <label className="space-y-0.5">
          <span className="block text-xs text-slate-500">Dept</span>
          <input list="ffm-dept-options" className={`${sel} w-44`} value={dept} onChange={(e) => setDept(e.target.value)} placeholder="VD: Ambient Retail" />
          <datalist id="ffm-dept-options">{depts.map((d) => <option key={d} value={d} />)}</datalist>
        </label>
        <label className="space-y-0.5">
          <span className="block text-xs text-slate-500">Vùng</span>
          <select className={sel} value={region} onChange={(e) => setRegion(e.target.value)}>
            {FFM_REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <label className="space-y-0.5">
          <span className="block text-xs text-slate-500">Tên site</span>
          <input className={`${sel} w-56`} value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: DC Quảng Ngãi" />
        </label>
        <button type="button" disabled={busy} onClick={submit}
          className={BTN.primary}>
          {busy ? 'Đang thêm…' : 'Thêm site'}
        </button>
        {msg && <span className={`text-xs ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</span>}
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        <div>
          <div className="text-xs font-semibold text-slate-600 mb-1">Site đã thêm trong app ({added.length})</div>
          {added.length === 0 ? (
            <div className="text-xs text-slate-500">Chưa có.</div>
          ) : (
            <table className="min-w-full">
              <tbody>
                {added.map((s) => (
                  <tr key={`${s.dept}|${s.region}|${s.name}`}>
                    <td className={td}>{s.name}</td><td className={td}>{s.dept}</td><td className={td}>{s.region}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div>
          <div className="text-xs font-semibold text-slate-600 mb-1">Site từ sheet năm đang xem ({fromSheet.length})</div>
          <div className="max-h-48 overflow-auto">
            <table className="min-w-full">
              <tbody>
                {fromSheet.map((s) => (
                  <tr key={`${s.dept}|${s.region}|${s.name}`}>
                    <td className={td}>{s.name}</td><td className={td}>{s.dept}</td><td className={td}>{s.region}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <p className="text-xs text-slate-500">Site mới chưa có vị trí. Vị trí và số liệu sẽ có sau lần nhập sheet kế tiếp, khi sheet có dòng cho site này.</p>
    </div>
  );
}

/* ---------- Nhập từ Sheets (admin): dán tab FFM và tab rpv2 đã copy từ Google Sheets ---------- */
function ImportPanel({ year, onDone }: { year: number; onDone: (year: number) => void }) {
  const [targetYear, setTargetYear] = useState(year);
  const [ffmText, setFfmText] = useState('');
  const [rpv2Text, setRpv2Text] = useState('');
  const [replace, setReplace] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const submit = async () => {
    setMsg(null);
    const positions = ffmText.trim() ? parseFfmTable(parseFfmTsv(ffmText)) : [];
    const rpv2Rows = rpv2Text.trim() ? parseFfmTsv(rpv2Text) : [];
    const monthly = rpv2Rows.length ? parseRpv2Table(rpv2Rows) : [];
    const monthlyDc = rpv2Rows.length ? parseRpv2DcTable(rpv2Rows) : [];
    if (!positions.length && !monthly.length) { setMsg('Chưa có dữ liệu để nhập.'); return; }
    if (replace && !window.confirm(`Xóa toàn bộ FFM năm ${targetYear} rồi nạp lại từ dữ liệu dán vào? Các số đã sửa trên app cũng sẽ bị ghi đè.`)) return;
    setBusy(true);
    try {
      const n = await ffmService.importYear(targetYear, positions, monthly, replace, monthlyDc);
      onDone(targetYear);
      setMsg(`Đã nhập ${n} vị trí và ${monthly.length} dòng theo tháng (${monthlyDc.length} dòng theo DC).`);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${card} p-3 space-y-2`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span>Năm</span>
        <input type="number" className={`${sel} w-24`} value={targetYear} onChange={(e) => setTargetYear(Number(e.target.value))} />
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          Xóa dữ liệu cũ của năm này trước khi nạp
        </label>
      </div>
      <div className="grid md:grid-cols-2 gap-2">
        <label className="text-xs text-slate-700">Tab FFM (copy từ A1 trên Google Sheets, dán vào đây)
          <textarea className="mt-1 w-full h-32 border border-slate-300 rounded p-2 text-xs font-mono" value={ffmText} onChange={(e) => setFfmText(e.target.value)} />
        </label>
        <label className="text-xs text-slate-700">Tab rpv2 (tuỳ chọn, copy từ A1)
          <textarea className="mt-1 w-full h-32 border border-slate-300 rounded p-2 text-xs font-mono" value={rpv2Text} onChange={(e) => setRpv2Text(e.target.value)} />
        </label>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" disabled={busy} onClick={submit}
          className={BTN.primary}>
          {busy ? 'Đang nhập…' : 'Nhập'}
        </button>
        {msg && <span className="text-xs text-slate-700">{msg}</span>}
      </div>
    </div>
  );
}
