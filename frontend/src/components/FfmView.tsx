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
  type FfmWeekField, type FfmWeekValues, parseFfmSummaryExtra, weeklyDcAsPositions, summaryPositions, type FfmWeeklyDc,
} from '../../../shared/ffm.ts';
import { FFM_REGIONS, validateNewSite } from '../../../shared/ffmSites.ts';
import { buildMonthly, buildMonthlyDc, buildSummary, byDeptRegion, isoWeekRange, regionEn, type MonthCell, type SummaryRow } from '../../../shared/ffmSummary.ts';
import { FfmSheetTable, toneClass, type SheetCell, type SheetLead, type SheetRow } from './FfmSheetTable.tsx';
import {
  applyPositionPatch, positionPatch, recalcPatch, STATUS_OPTIONS, weekPatch, type FfmPatch, type PositionField, type WeekEditField,
} from '../../../shared/ffmEdit.ts';

import { applyTransfers, applyTransfersMonthly, applyTransfersToSummary, type FfmTransfer } from '../../../shared/ffmTransfer.ts';
import { FfmTransferPanel } from './FfmTransferPanel.tsx';
import { FfmAttrition } from './FfmAttrition.tsx';

type Sub = 'ffm' | 'summary' | 'rpv2' | 'attrition';

const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);
const num = (v: number | null | undefined) => (v === null || v === undefined ? '—' : String(v));
/** Đọc một ô số của tuần; ô chữ hoặc trống thành null. */
const nv = (v: FfmWeekValues, k: FfmWeekField): number | null => {
  const x = v[k];
  return typeof x === 'number' ? x : null;
};
const card = 'bg-white border border-[#E6EAF1] rounded-xl shadow-sm';
// Ô có màu riêng dùng tdBase: hai lớp màu chữ cùng lúc thì lớp mặc định đè mất.
const tdBase = 'px-2 py-1.5 text-xs border-b border-slate-100 whitespace-nowrap';
const td = `${tdBase} text-slate-800`;
// 7 cột đầu (Dept…AP) cố định khi cuộn ngang, giống Sheet: left và độ rộng khai báo sẵn để Tailwind nhận ra.
const FZ = [
  'sticky left-[0px] w-[100px] min-w-[100px] max-w-[100px]',
  'sticky left-[100px] w-[80px] min-w-[80px] max-w-[80px]',
  'sticky left-[180px] w-[130px] min-w-[130px] max-w-[130px]',
  'sticky left-[310px] w-[140px] min-w-[140px] max-w-[140px]',
  'sticky left-[450px] w-[110px] min-w-[110px] max-w-[110px]',
  'sticky left-[560px] w-[60px] min-w-[60px] max-w-[60px]',
  'sticky left-[620px] w-[64px] min-w-[64px] max-w-[64px] border-r border-slate-300',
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
  // stored: số đã lưu. positions: đã cộng/trừ thuyên chuyển, dùng để hiển thị.
  const [stored, setPositions] = useState<FfmPosition[]>([]);
  const [transfers, setTransfers] = useState<FfmTransfer[]>([]);
  const [transferOpen, setTransferOpen] = useState(false);
  const positions = useMemo(() => applyTransfers(stored, transfers), [stored, transfers]);
  const [monthly, setMonthly] = useState<FfmMonthly[]>([]);
  const [monthlyDc, setMonthlyDc] = useState<FfmMonthlyDc[]>([]);
  const [weeklyDc, setWeeklyDc] = useState<FfmWeeklyDc[]>([]);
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
    const raw = stored.find((x) => x.id === p.id);
    if (!raw) return;
    const patch = recalcPatch(raw, result);
    try {
      await ffmService.savePosition(p.id, patch);
      setError(null);
      setPositions((list) => list.map((x) => (x.id === p.id ? applyPositionPatch(x, patch) : x)));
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
    ffmService.load(year).then(({ positions: p, monthly: m, monthlyDc: d, weeklyDc: x, transfers: tr }) => {
      setTransfers(tr);
      setMonthlyDc(d);
      setWeeklyDc(x);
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
  // FFM Week cộng thêm Cool Chain và Head Office (từ tab FFM_summary); tab FFM (Tổng quan) chỉ có số tab FFM.
  const extra = useMemo(() => applyTransfersToSummary(weeklyDcAsPositions(weeklyDc), transfers), [weeklyDc, transfers]);
  const weekPositions = useMemo(() => summaryPositions(positions, extra), [positions, extra]);
  const depts = useMemo(
    () => (sub === 'rpv2' && monthly.length ? [...new Set(monthly.map((m) => m.dept))] : distinctValues(sub === 'summary' ? weekPositions : positions, 'dept')),
    [sub, monthly, weekPositions, positions],
  );
  // Dept đang chọn mà màn này không có thì coi như "Tất cả".
  const shown = useMemo(
    () => (filter.dept && !depts.includes(filter.dept) ? { ...filter, dept: undefined } : filter),
    [filter, depts],
  );
  const filtered = useMemo(() => filterPositions(sub === 'summary' ? weekPositions : positions, shown), [sub, weekPositions, positions, shown]);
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
        {sub === 'summary' && (
          <FilterField label="Tuần" className="w-32">
            <select className={FIELD} value={week ?? ''} onChange={(e) => setWeek(e.target.value || null)}>
              {weeks.map((w) => <option key={w} value={w}>Tuần {w}</option>)}
            </select>
          </FilterField>
        )}
        <FilterField label="Dept">
          <select className={FIELD} value={shown.dept ?? ''} onChange={(e) => setFilter({ ...filter, dept: e.target.value || undefined })}>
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
            <button type="button" className={transferOpen ? BTN.outlineOn : BTN.outline} onClick={() => setTransferOpen((v) => !v)}>
              {transferOpen ? 'Đóng thuyên chuyển' : 'Thuyên chuyển'}
            </button>
            <button type="button" className={importOpen ? BTN.outlineOn : BTN.primary} onClick={() => setImportOpen((v) => !v)}>
              <ClipboardPaste className="w-4 h-4" /> {importOpen ? 'Đóng nhập liệu' : 'Nhập từ Sheets'}
            </button>
          </FilterActions>
        )}
      </FilterCard>
      </div>

      <div data-tour="ffm-subs" className="flex gap-1 border-b border-slate-200">
        {([['ffm', 'FFM (Tổng quan)'], ['summary', 'FFM Week'], ['rpv2', 'FFM Month'], ['attrition', 'Attrition']] as [Sub, string][]).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setSub(k)} className={subTab(sub === k)}>
            {label}
          </button>
        ))}
      </div>

      {siteOpen && isAdmin && <SitePanel positions={positions} />}

      {transferOpen && isAdmin && (
        <FfmTransferPanel positions={stored} transfers={transfers}
          onChanged={async () => setTransfers((await ffmService.load(year)).transfers)} />
      )}

      {importOpen && isAdmin && (
        <ImportPanel year={year} onDone={(y) => { setImportOpen(false); setYear(y); ffmService.years().then(setYears).catch(() => {}); }} />
      )}

      {error && <div className="text-xs text-red-600">{error}</div>}
      {loading ? (
        <div className="text-xs text-slate-500">Đang tải FFM…</div>
      ) : sub === 'attrition' ? (
        <FfmAttrition year={year} isAdmin={isAdmin} />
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
          <FfmDetail positions={filtered} year={year} week={week} weeks={weeks} onWeek={setWeek} editable={isAdmin} onEdit={editPosition} />
        </>
      ) : sub === 'summary' ? (
        <FfmSummary positions={filtered} year={year} week={week} prevWeek={prevWeek} isAdmin={isAdmin}
          extraWeeks={new Set(extra.flatMap((p) => Object.keys(p.weeks)))} />
      ) : (
        <>
          <Rpv2Table monthly={applyTransfersMonthly(monthly, transfers)} year={year} filter={shown} editable={isAdmin} onEdit={editMonthly} />
          <Rpv2DcTable list={applyTransfersMonthly(monthlyDc, transfers)} year={year} filter={shown} />
        </>
      )}
    </div>
  );
};

/* ---------- FFM: chi tiết theo vị trí, có dòng tổng cho từng dept × region ---------- */
/* Ô sửa được (admin): bấm để nhập, Enter/rời ô để lưu, Esc để hủy. Ô không sửa được hiển thị như thường. */
function EditCell({ display, initial, editable, onCommit, className, style }: {
  display: React.ReactNode; initial: string; editable: boolean; onCommit: (raw: string) => void; className: string; style?: React.CSSProperties;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initial);
  if (!editable) return <td className={className} style={style}>{display}</td>;
  if (!editing) {
    return (
      <td className={`${className} cursor-pointer hover:bg-amber-50`} style={style} title="Bấm để sửa"
        onClick={() => { setDraft(initial); setEditing(true); }}>{display}</td>
    );
  }
  const finish = (save: boolean) => {
    setEditing(false);
    if (save && draft.trim() !== initial.trim()) onCommit(draft);
  };
  return (
    <td className={className} style={style}>
      <input autoFocus className="w-full min-w-[56px] border border-slate-400 rounded px-1 py-0.5 text-xs text-black bg-white"
        value={draft} onChange={(e) => setDraft(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { setDraft(initial); finish(false); }
        }} />
    </td>
  );
}

const STATUS_TONE: Record<string, string> = { Critical: 'text-red-700 font-semibold', Urgent: 'text-orange-600 font-semibold', 'On-hold': 'text-slate-500', Closed: 'text-emerald-700' };

/** Ô Status: admin chọn từ danh sách, chọn là lưu. Giá trị lạ đang có sẵn vẫn được giữ trong danh sách. */
function StatusCell({ value, editable, onCommit }: { value: string; editable: boolean; onCommit: (raw: string) => void }) {
  const tone = STATUS_TONE[value] ?? 'text-slate-800';
  if (!editable) return <td className={`${tdBase} ${tone}`}>{value || '—'}</td>;
  const known = (STATUS_OPTIONS as readonly string[]).includes(value);
  return (
    <td className={tdBase}>
      <select aria-label="Status" value={value} onChange={(e) => onCommit(e.target.value)}
        className={`w-[96px] text-xs bg-transparent border border-slate-200 rounded px-1 py-0.5 cursor-pointer hover:border-slate-400 ${tone}`}>
        <option value="">—</option>
        {value && !known && <option value={value}>{value}</option>}
        {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
    </td>
  );
}

const pctText = (v: number | null) => (v === null ? '' : String(Math.round(v * 1000) / 10).replace(/\.0$/, '') + '%');
const numText = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
const textOf = (x: unknown) => (typeof x === 'string' ? x : '');

const moved = (list: FfmPosition[], week: string, field: 'transfer_in' | 'transfer_out') =>
  list.reduce((s, p) => s + Number(p.weeks[week]?.[field] ?? 0), 0);

function FfmDetail({ positions, year, week, weeks: allWeeks, onWeek, editable, onEdit }: {
  positions: FfmPosition[]; year: number; week: string | null; weeks: string[]; onWeek: (w: string) => void; editable: boolean;
  onEdit: (p: FfmPosition, result: FfmPatch | string) => void;
}) {
  const [groupTotals, setGroupTotals] = useState(false);
  if (!week) return <div className="text-xs text-slate-500">Chưa có tuần nào có số thực tế.</div>;
  // Bảng xem 4 tuần liền nhau, tuần đang chọn là tuần cuối; bấm mũi tên để kéo sang tuần trước / sau.
  const endIdx = Math.max(0, allWeeks.indexOf(week));
  const shownWeeks = allWeeks.slice(Math.max(0, endIdx - 3), endIdx + 1);
  const canPrev = endIdx - 3 > 0;
  const canNext = endIdx < allWeeks.length - 1;
  // Giữ thứ tự dòng như trên Sheet; chỉ gom lại theo Dept, vùng và site (site mới thêm vẫn nằm đúng nhóm).
  const siteKey = (p: FfmPosition) => `${p.dept}|${p.region}|${p.site}`;
  const siteAt = new Map<string, number>();
  positions.forEach((p, i) => { if (!siteAt.has(siteKey(p))) siteAt.set(siteKey(p), i); });
  const rows = [...positions].sort((a, b) => byDeptRegion(a, b) || (siteAt.get(siteKey(a)) ?? 0) - (siteAt.get(siteKey(b)) ?? 0));
  const out: React.ReactNode[] = [];
  let lastKey = '';
  const flushTotal = (key: string, list: FfmPosition[]) => {
    if (!groupTotals) return;
    out.push(<TotalRow key={`t-${key}`} label={key.replace('|', ' · ')} list={list} weeks={shownWeeks} />);
  };
  const weekCols = (p: FfmPosition, w: string) => {
    const v = p.weeks[w] ?? {};
    const weekCommit = (field: WeekEditField) => (raw: string) => onEdit(p, weekPatch(w, field, raw));
    return (
      <>
        <EditCell className={`${td} text-right`} editable={editable} display={num(nv(v, 'request'))} initial={numText(nv(v, 'request'))} onCommit={weekCommit('request')} />
        {/* Số đang hiển thị đã gồm thuyên chuyển tuần trước: trừ phần đó ra trước khi lưu. */}
        <EditCell className={`${td} text-right`} editable={editable} display={num(nv(v, 'actual_begin'))} initial={numText(nv(v, 'actual_begin'))}
          onCommit={(raw) => {
            const n = Number(raw.trim());
            const adj = Number(v.transfer_adj_begin ?? 0);
            weekCommit('actual_begin')(adj && raw.trim() && Number.isFinite(n) ? String(n - adj) : raw);
          }} />
        {/* Actual End, GAP, FFM/AP và FFM/RQ do app tính: chỉ hiển thị, không sửa tay */}
        <td className={`${td} text-right`}>{num(nv(v, 'actual_end'))}</td>
        <EditCell className={`${tdBase} text-right ${toneClass[ffmTone(nv(v, 'ffm_ap'))]}`} editable={false} display={pct(nv(v, 'ffm_ap'))} initial={pctText(nv(v, 'ffm_ap'))} onCommit={weekCommit('ffm_ap')} />
        <EditCell className={`${tdBase} text-right ${toneClass[ffmTone(nv(v, 'ffm_rq'))]}`} editable={false} display={pct(nv(v, 'ffm_rq'))} initial={pctText(nv(v, 'ffm_rq'))} onCommit={weekCommit('ffm_rq')} />
        <EditCell className={`${td} text-right`} editable={false} display={num(nv(v, 'gap'))} initial={numText(nv(v, 'gap'))} onCommit={weekCommit('gap')} />
        <EditCell className={`${td} text-right`} editable={editable} display={num(nv(v, 'attrition'))} initial={numText(nv(v, 'attrition'))} onCommit={weekCommit('attrition')} />
        {/* Thuyên chuyển nhập ở nút "Thuyên chuyển": chỉ xem */}
        <td className={`${td} text-right`}>{v.transfer_in ?? '—'}</td>
        <td className={`${td} text-right`}>{v.transfer_out ?? '—'}</td>
        <StatusCell value={textOf(v.status)} editable={editable} onCommit={weekCommit('status')} />
        {/* Needs lấy từ sheet, chỉ xem (Tab Target dùng số này để chia target) */}
        <td className={`${td} text-right`}>{dashNum(nv(v, 'needs'))}</td>
        <EditCell className={`${td} text-right`} editable={editable} display={dashNum(nv(v, 'ob'))} initial={numText(nv(v, 'ob'))} onCommit={weekCommit('ob')} />
        <EditCell className={`${td} text-right`} editable={editable} display={dashNum(nv(v, 'incoming'))} initial={numText(nv(v, 'incoming'))} onCommit={weekCommit('incoming')} />
        {/* GAP/Needs là công thức trên sheet: chỉ xem */}
        <td className={`${td} text-right`}>{dashNum(nv(v, 'gap_needs'))}</td>
        <EditCell className={`${td} max-w-[220px] truncate`} editable={editable} display={textOf(v.remark)} initial={textOf(v.remark)} onCommit={weekCommit('remark')} />
      </>
    );
  };
  let bucket: FfmPosition[] = [];
  for (const p of rows) {
    const key = `${p.dept}|${p.region}`;
    const newGroup = lastKey !== '' && key !== lastKey;
    if (key !== lastKey && bucket.length) { flushTotal(lastKey, bucket); bucket = []; }
    lastKey = key;
    bucket.push(p);
    const posCommit = (field: PositionField) => (raw: string) => onEdit(p, positionPatch(field, raw));
    out.push(
      <tr key={`${p.dept}|${p.region}|${p.site}|${p.position}|${p.pic}`} className={`hover:bg-slate-50 ${newGroup && !groupTotals ? '[&>td]:border-t-2 [&>td]:border-t-[#9FC5E8]' : ''}`}>
        <td className={`${td} ${FZ[0]} bg-white z-[1]`}>{p.dept}</td>
        <td className={`${td} ${FZ[1]} bg-white z-[1]`}>{p.region}</td>
        <EditCell className={`${td} ${FZ[2]} bg-white z-[1]`} editable={editable} display={p.site} initial={p.site} onCommit={posCommit('site')} />
        <EditCell className={`${td} ${FZ[3]} bg-white z-[1]`} editable={editable} display={p.position} initial={p.position} onCommit={posCommit('position')} />
        <EditCell className={`${td} ${FZ[4]} bg-white z-[1]`} editable={editable} display={p.pic} initial={p.pic} onCommit={posCommit('pic')} />
        <EditCell className={`${td} ${FZ[5]} bg-white z-[1]`} editable={editable} display={p.rank} initial={p.rank} onCommit={posCommit('rank')} />
        <EditCell className={`${td} ${FZ[6]} text-right bg-white z-[1]`} editable={editable} display={p.ap} initial={numText(p.ap)} onCommit={posCommit('ap')} />
        {shownWeeks.map((w) => <React.Fragment key={w}>{weekCols(p, w)}</React.Fragment>)}
      </tr>,
    );
  }
  if (bucket.length) flushTotal(lastKey, bucket);

  // Phần đầu bảng như Sheet: dải tiêu đề, một dòng tổng toàn bảng, rồi tên cột.
  // Phần đầu bảng như Sheet: dải tiêu đề, một dòng tổng toàn bảng, rồi tên cột; mỗi tuần một khối cột.
  const first = totalsForWeek(rows, week);
  const pctCell = (v: number | null) => <th className={`${tdBase} text-right bg-white ${toneClass[ffmTone(v)]}`}>{pct(v)}</th>;
  const totalCell = (v: React.ReactNode) => <th className={`${tdBase} text-right font-bold bg-[#CFE2F3] text-[#0000FF]`}>{v}</th>;
  const heads = ['Request', 'Actual Begin', 'Actual End', 'FFM/AP', 'FFM/RQ', 'GAP', 'Attrition', 'Chuyển đến', 'Chuyển đi', 'Status', 'Needs', 'OB', 'Incoming', 'GAP/Needs', 'Remark'];
  const headCls = 'px-2 py-1.5 text-left text-xs font-bold whitespace-nowrap bg-[#0B5394] text-[#FFD966] border-b border-slate-200';
  const navBtn = 'px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed';
  return (
    <div className="space-y-1">
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-1.5">
        <button type="button" className={navBtn} disabled={!canPrev} onClick={() => onWeek(allWeeks[endIdx - 1])} aria-label="Xem tuần trước">‹ Tuần trước</button>
        <span className="text-xs font-semibold text-slate-700 tabular-nums">Tuần {shownWeeks[0]}{shownWeeks.length > 1 ? `–${shownWeeks[shownWeeks.length - 1]}` : ''}</span>
        <button type="button" className={navBtn} disabled={!canNext} onClick={() => onWeek(allWeeks[endIdx + 1])} aria-label="Xem tuần sau">Tuần sau ›</button>
      </div>
      <label className="flex items-center gap-1 text-xs text-slate-600">
        <input type="checkbox" checked={groupTotals} onChange={(e) => setGroupTotals(e.target.checked)} />
        Hiện dòng tổng theo Dept và vùng
      </label>
    </div>
    <div className={`${card} overflow-auto max-h-[70vh]`}>
      <table className="min-w-full border-separate border-spacing-0">
        <thead className="sticky top-0 z-20">
          <tr>
            <th className="sticky left-0 z-30 bg-[#3C78D8] text-[#FFE599] text-left text-base font-bold px-2 py-1.5 whitespace-nowrap" colSpan={6}>FULFILLMENT UPDATE</th>
            <th className={`${FZ[6]} z-30 bg-[#073763] text-[#FFD966] text-sm font-bold px-2 text-right`}>{first.ap}</th>
            {shownWeeks.map((w) => {
              const range = isoWeekRange(year, Number(w));
              return (
                <th key={w} className="bg-[#0B5394] text-[#FFD966] text-xs font-bold px-2 text-left whitespace-nowrap border-l-2 border-l-white" colSpan={heads.length}>
                  Week {w} · From {range.from} To {range.to}
                </th>
              );
            })}
          </tr>
          <tr>
            <th className="sticky left-0 z-30 bg-white" colSpan={6} />
            <th className={`${FZ[6]} z-30 bg-white`} />
            {shownWeeks.map((w) => {
              const all = totalsForWeek(rows, w);
              const sum = (field: FfmWeekField) => rows.reduce((s, p) => s + (nv(p.weeks[w] ?? {}, field) ?? 0), 0);
              return (
                <React.Fragment key={w}>
                  {totalCell(all.request)}
                  {totalCell(sum('actual_begin'))}
                  {totalCell(all.actual)}
                  {pctCell(all.ffmAp)}
                  {pctCell(all.ffmRq)}
                  {totalCell(all.gap)}
                  {totalCell(all.attrition)}
                  {totalCell(moved(rows, w, 'transfer_in'))}
                  {totalCell(moved(rows, w, 'transfer_out'))}
                  {totalCell('-')}
                  {totalCell(totalNeeds(rows, Number(w)))}
                  {totalCell(all.ob)}
                  {totalCell(sum('incoming'))}
                  {totalCell(sum('gap_needs'))}
                  {totalCell('')}
                </React.Fragment>
              );
            })}
          </tr>
          <tr>
            {['Dept', 'Region', 'Site', 'Position', 'PIC', 'Rank', `AP${year}`].map((h, i) => <th key={h} className={`${headCls} ${FZ[i]} z-30`}>{h}</th>)}
            {shownWeeks.flatMap((w) => heads.map((h) => <th key={`${w}-${h}`} className={headCls}>{h} W{w}</th>))}
          </tr>
        </thead>
        <tbody>{out}</tbody>
      </table>
    </div>
    </div>
  );
}

function TotalRow({ label, list, weeks }: { label: string; list: FfmPosition[]; weeks: string[] }) {
  const c = `${tdBase} bg-[#CFE2F3] text-[#1C4587]`;
  const ap = totalsForWeek(list, weeks[weeks.length - 1]).ap;
  return (
    <tr className="font-bold">
      <td className={`${c} sticky left-[0px] z-[1]`} colSpan={6}>Tổng · {label}</td>
      <td className={`${c} ${FZ[6]} text-right z-[1]`}>{ap}</td>
      {weeks.map((w) => {
        const t = totalsForWeek(list, w);
        const sumOf = (field: FfmWeekField) => list.reduce((s, p) => s + (nv(p.weeks[w] ?? {}, field) ?? 0), 0);
        return (
          <React.Fragment key={w}>
            <td className={`${c} text-right`}>{t.request}</td>
            <td className={`${c} text-right`}>{sumOf('actual_begin')}</td>
            <td className={`${c} text-right`}>{t.actual}</td>
            <td className={`${tdBase} text-right bg-white ${toneClass[ffmTone(t.ffmAp)]}`}>{pct(t.ffmAp)}</td>
            <td className={`${tdBase} text-right bg-white ${toneClass[ffmTone(t.ffmRq)]}`}>{pct(t.ffmRq)}</td>
            <td className={`${c} text-right`}>{t.gap}</td>
            <td className={`${c} text-right`}>{t.attrition}</td>
            <td className={`${c} text-right`}>{moved(list, w, 'transfer_in')}</td>
            <td className={`${c} text-right`}>{moved(list, w, 'transfer_out')}</td>
            <td className={c} />
            <td className={`${c} text-right`}>{totalNeeds(list, Number(w))}</td>
            <td className={`${c} text-right`}>{t.ob}</td>
            <td className={`${c} text-right`}>{sumOf('incoming')}</td>
            <td className={`${c} text-right`}>{sumOf('gap_needs')}</td>
            <td className={c} />
          </React.Fragment>
        );
      })}
    </tr>
  );
}

/* ---------- FFM Summary: thẻ KPI theo dept + bảng dept × region so với tuần trước ---------- */
function FfmSummary({ positions, year, week, prevWeek, isAdmin, extraWeeks }: {
  positions: FfmPosition[]; year: number; week: string | null; prevWeek: string | null; isAdmin: boolean;
  /** Các tuần đã có số Cool Chain / Head Office. */
  extraWeeks: Set<string>;
}) {
  if (!week) return <div className="text-xs text-slate-500">Chưa có tuần nào có số thực tế.</div>;
  const cur = totalsByDept(positions, week);
  const prev = prevWeek ? totalsByDept(positions, prevWeek) : new Map<string, FfmTotals>();
  const all = totalsForWeek(positions, week);
  // Như Sheet: các tuần xếp cạnh nhau, tới tuần đang chọn.
  const weeks = allWeeksOf(positions).filter((w) => Number(w) <= Number(week));
  // Cool Chain / Head Office (position trống) giữ thứ tự dòng của Sheet, còn lại xếp theo tên DC.
  const sorted = [...positions].sort((a, b) => byDeptRegion(a, b) || (a.position && b.position ? a.site.localeCompare(b.site, 'vi') : 0));
  const missing = extraWeeks.size ? weeks.filter((w) => !extraWeeks.has(w)) : [];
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
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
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
      {!extraWeeks.size && isAdmin && (
        <div className="text-xs text-amber-700">Chưa có số Cool Chain và Head Office. Dán tab FFM_summary ở mục Nhập từ Sheets.</div>
      )}
      {missing.length > 0 && (
        <div className="text-xs text-amber-700"><span>Các tuần chưa có số Cool Chain và Head Office:</span> {missing.map((w) => `W${w}`).join(', ')}</div>
      )}
      <WeekTables positions={sorted} year={year} weeks={weeks} />
    </div>
  );
}

const SUM_COLS = ['Request', 'Actual', 'OB', 'Churn', 'GAP', 'FFM/AP', 'FFM/RQ'] as const;
/** Cách ghi số của Sheet: 0 là "-", số âm trong ngoặc. */
const dash = (n: number) => (n === 0 ? '-' : n < 0 ? `(${-n})` : n.toLocaleString('en-US'));
const dashNum = (v: number | null) => (v === null ? '-' : dash(v));
const pctOf = (v: number | null): SheetCell => ({ text: pct(v), tone: ffmTone(v) });
const weekCells = (t: FfmTotals): SheetCell[] => [
  { text: dash(t.request) }, { text: dash(t.actual) }, { text: dash(t.ob) }, { text: dash(t.attrition) }, { text: dash(t.gap) },
  pctOf(t.ffmAp), pctOf(t.ffmRq),
];
const dcHead = (dept: string) => (dept === 'Head Office' ? 'Unit' : 'DC');

/** Giống tab FFM_summary: bảng Dept × vùng, rồi mỗi Dept một bảng theo DC. positions đã sắp theo thứ tự Sheet. */
function WeekTables({ positions, year, weeks }: { positions: FfmPosition[]; year: number; weeks: string[] }) {
  const periods = weeks.map((w) => {
    const r = isoWeekRange(year, Number(w));
    return { key: w, band: `FULFILLMENT W${w} · From ${r.from} To ${r.to}` };
  });
  const cur = weeks[weeks.length - 1];
  const prev = weeks.length > 1 ? weeks[weeks.length - 2] : null;
  const change = (r: SummaryRow) => {
    const c = r.byWeek[cur]?.ffmRq ?? null;
    const p = prev ? r.byWeek[prev]?.ffmRq ?? null : null;
    if (c === null || p === null) return '—';
    const d = Math.round((c - p) * 100);
    return `${d >= 0 ? '▲' : '▼'} ${Math.abs(d)}`;
  };
  const row = (key: string, kind: 'data' | 'region' | 'dept' | 'grand', r: SummaryRow, lead: SheetLead[]): SheetRow => ({
    key, kind, lead: [...lead, { text: r.ap.toLocaleString('en-US') }], periods: weeks.map((w) => weekCells(r.byWeek[w])), tail: change(r),
  });
  const tailHead = prev ? 'Thay đổi FFM/RQ' : undefined;
  const apHead = { head: `AP${year}`, width: 68 };

  const top: SheetRow[] = [];
  buildSummary(positions, weeks, 'region').forEach((r, i) => {
    if (r.kind === 'grand') top.push(row(`g${i}`, 'grand', r, [{ text: 'Total Nation Wide', span: 2 }]));
    else if (r.kind === 'dept') top.push(row(`d${i}`, 'dept', r, [{ text: `Total ${r.dept}`, span: 2 }]), { key: `s${i}`, kind: 'gap' });
    else top.push(row(`r${i}`, 'region', r, [{ text: r.dept }, { text: `Total ${regionEn(r.region)}` }]));
  });

  return (
    <>
      <FfmSheetTable title="FULFILLMENT UPDATE_WoW" tailHead={tailHead} periods={periods} subCols={SUM_COLS}
        cols={[{ head: 'Dept', width: 120 }, { head: 'Region', width: 130 }, apHead]} rows={top} />
      {[...new Set(positions.map((p) => p.dept))].map((dept) => {
        let lastRegion = '';
        const rows = buildSummary(positions.filter((p) => p.dept === dept), weeks, 'site')
          .filter((r) => r.kind !== 'grand')
          .map((r, i): SheetRow => {
            if (r.kind === 'dept') return row(`d${i}`, 'dept', r, [{ text: `Total ${dept}`, span: 2 }]);
            if (r.kind === 'region') return row(`r${i}`, 'region', r, [{ text: `Total ${regionEn(r.region)}`, span: 2 }]);
            const first = r.region !== lastRegion;
            lastRegion = r.region;
            return row(`s${i}`, 'data', r, [{ text: first ? regionEn(r.region) : '' }, { text: <b>{r.label}</b> }]);
          });
        return (
          <FfmSheetTable key={dept} title={dept.toUpperCase()} tailHead={tailHead} periods={periods} subCols={SUM_COLS}
            cols={[{ head: 'Region', width: 80 }, { head: dcHead(dept), width: 190 }, apHead]} rows={rows} />
        );
      })}
    </>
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

/* ---------- FFM Month: giống tab rpv2, mỗi tháng Request, Actual, FFM/RQ ---------- */
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_COLS = ['Request', 'Actual', 'FFM/RQ'] as const;
const monthPeriods = (months: number[], year: number) => months.map((m) => ({ key: m, band: `End ${MONTH_NAMES[m - 1]}'${String(year).slice(-2)}` }));
const monthCells = (c: MonthCell | undefined): SheetCell[] => [
  { text: dashNum(c?.request ?? null) }, { text: dashNum(c?.actual ?? null) }, pctOf(c?.ffmRq ?? null),
];

function Rpv2Table({ monthly, year, filter, editable, onEdit }: {
  monthly: FfmMonthly[]; year: number; filter: FfmFilter; editable: boolean;
  onEdit: (dept: string, region: string, month: number, field: 'ap' | 'ffm_rq', raw: string) => void;
}) {
  const { months, rows } = buildMonthly(monthly, filter);
  const out: SheetRow[] = [];
  rows.forEach((r, i) => {
    const periods = months.map((m) => monthCells(r.byMonth[m]));
    const ap = { text: r.ap.toLocaleString('en-US') };
    if (r.kind === 'grand') out.push({ key: `g${i}`, kind: 'grand', lead: [{ text: 'Total Nation Wide', span: 2 }, ap], periods });
    else if (r.kind === 'dept') out.push({ key: `d${i}`, kind: 'dept', lead: [{ text: `Total ${r.dept}`, span: 2 }, ap], periods }, { key: `s${i}`, kind: 'gap' });
    else {
      out.push({
        key: `r${i}`, kind: 'region', periods,
        lead: [{ text: r.dept }, { text: `Total ${regionEn(r.region)}` }, {
          render: (className, style) => (
            <EditCell className={className} style={style} editable={editable} display={r.ap} initial={numText(r.ap)}
              onCommit={(raw) => months.forEach((mo) => onEdit(r.dept, r.region, mo, 'ap', raw))} />
          ),
        }],
      });
    }
  });
  return (
    <FfmSheetTable title="FULFILLMENT UPDATE_MoM" periods={monthPeriods(months, year)} subCols={MONTH_COLS}
      cols={[{ head: 'Dept', width: 120 }, { head: 'Region', width: 130 }, { head: `AP${year}`, width: 68 }]} rows={out} />
  );
}

/* ---------- Nửa dưới tab rpv2: mỗi Dept một bảng theo DC ---------- */
function Rpv2DcTable({ list, year, filter }: { list: FfmMonthlyDc[]; year: number; filter: FfmFilter }) {
  const { months, rows } = buildMonthlyDc(list, filter);
  if (!rows.length) {
    return <div className="text-xs text-slate-500 mt-3">Chưa có số RPV2 theo từng DC. Admin dán lại tab rpv2 (có cả phần theo DC ở nửa dưới) ở mục Nhập từ Sheets.</div>;
  }
  return (
    <>
      {[...new Set(rows.filter((r) => r.kind !== 'grand').map((r) => r.dept))].map((dept) => {
        let lastRegion = '';
        const out = rows.filter((r) => r.dept === dept && r.kind !== 'grand').map((r, i): SheetRow => {
          const periods = months.map((m) => monthCells(r.byMonth[m]));
          const ap = { text: r.ap.toLocaleString('en-US') };
          if (r.kind === 'dept') return { key: `d${i}`, kind: 'dept', lead: [{ text: `Total ${dept}`, span: 2 }, ap], periods };
          if (r.kind === 'region') return { key: `r${i}`, kind: 'region', lead: [{ text: `Total ${regionEn(r.region)}`, span: 2 }, ap], periods };
          const first = r.region !== lastRegion;
          lastRegion = r.region;
          return { key: `s${i}`, kind: 'data', lead: [{ text: first ? regionEn(r.region) : '' }, { text: <b>{r.dc}</b> }, ap], periods };
        });
        return (
          <FfmSheetTable key={dept} title={dept.toUpperCase()} periods={monthPeriods(months, year)} subCols={MONTH_COLS}
            cols={[{ head: 'Region', width: 80 }, { head: dcHead(dept), width: 190 }, { head: `AP${year}`, width: 68 }]} rows={out} />
        );
      })}
    </>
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
  const [summaryText, setSummaryText] = useState('');
  const [replace, setReplace] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const submit = async () => {
    setMsg(null);
    const positions = ffmText.trim() ? parseFfmTable(parseFfmTsv(ffmText)) : [];
    const rpv2Rows = rpv2Text.trim() ? parseFfmTsv(rpv2Text) : [];
    const monthly = rpv2Rows.length ? parseRpv2Table(rpv2Rows) : [];
    const monthlyDc = rpv2Rows.length ? parseRpv2DcTable(rpv2Rows) : [];
    const weeklyDc = summaryText.trim() ? parseFfmSummaryExtra(parseFfmTsv(summaryText)) : [];
    if (summaryText.trim() && !weeklyDc.length) { setMsg('Không tìm thấy khối Cool Chain và Head Office trong dữ liệu FFM_summary đã dán.'); return; }
    const main = positions.length > 0 || monthly.length > 0;
    if (!main && !weeklyDc.length) { setMsg('Chưa có dữ liệu để nhập.'); return; }
    if (replace && main && !window.confirm(`Xóa toàn bộ FFM năm ${targetYear} rồi nạp lại từ dữ liệu dán vào? Các số đã sửa trên app cũng sẽ bị ghi đè.`)) return;
    setBusy(true);
    try {
      const n = await ffmService.importYear(targetYear, positions, monthly, replace, monthlyDc, weeklyDc);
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
      <div className="grid md:grid-cols-3 gap-2">
        <label className="text-xs text-slate-700">Tab FFM (copy từ A1 trên Google Sheets, dán vào đây)
          <textarea className="mt-1 w-full h-32 border border-slate-300 rounded p-2 text-xs font-mono" value={ffmText} onChange={(e) => setFfmText(e.target.value)} />
        </label>
        <label className="text-xs text-slate-700">Tab rpv2 (tuỳ chọn, copy từ A1)
          <textarea className="mt-1 w-full h-32 border border-slate-300 rounded p-2 text-xs font-mono" value={rpv2Text} onChange={(e) => setRpv2Text(e.target.value)} />
        </label>
        <label className="text-xs text-slate-700">Tab FFM_summary (tuỳ chọn, lấy Cool Chain và Head Office)
          <textarea className="mt-1 w-full h-32 border border-slate-300 rounded p-2 text-xs font-mono" value={summaryText} onChange={(e) => setSummaryText(e.target.value)} />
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
