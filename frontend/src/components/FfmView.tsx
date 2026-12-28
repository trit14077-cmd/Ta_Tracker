// Tab FFM (migration 0060): 3 màn con — FFM (chi tiết theo tuần), FFM Summary (tổng theo dept/region + so tuần trước),
// RPV2 (so theo tháng). Dữ liệu lấy từ sheet; admin dán lại mỗi năm qua "Nhập từ Sheets".
import { totalNeeds } from '../../../shared/targetSplit.ts';
import { TrendingUp } from 'lucide-react';
import { EmptyState } from './EmptyState.tsx';
import { Banner, LINK_BTN, FIELD, FilterActions, FilterCard, FilterField, subTab, FIELD_SM, Loading, BTN, CARD } from './ui.tsx';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { UserProfile } from '../services/authService.ts';
import { ffmService } from '../services/ffmService.ts';
import {
  defaultWeekOfYear, ffmTone, filterOptions, filterPositions, filterValue,
  totalsForWeek, type FfmFilter, type FfmFilterKey, type FfmMonthly, type FfmMonthlyDc, type FfmPosition, type FfmTotals,
  type FfmWeekField, type FfmWeekValues, weeklyDcAsPositions, summaryPositions, type FfmWeeklyDc,
} from '../../../shared/ffm.ts';
import { buildMonthly, buildMonthlyDc, buildSummary, byDeptRegion, isoWeekRange, regionEn, type MonthCell, type SummaryRow } from '../../../shared/ffmSummary.ts';
import { FfmSheetTable, toneClass, type SheetCell, type SheetLead, type SheetRow } from './FfmSheetTable.tsx';
import {
  applyPositionPatch, positionPatch, recalcPatch, STATUS_OPTIONS, weekPatch, type FfmPatch, type PositionField, type WeekEditField,
} from '../../../shared/ffmEdit.ts';

import { applyTransfers, applyTransfersMonthly, applyTransfersToSummary, type FfmTransfer } from '../../../shared/ffmTransfer.ts';
import { FfmAttrition } from './FfmAttrition.tsx';
import { ffmPositionLines, type FfmLine } from '../../../shared/controlCenter.ts';
import { ffmQuery, NO_FFM_FILTER, parseFfmQuery, type FfmSub } from '../../../shared/routeFilters.ts';
import { useRouteState } from '../lib/useRouteState.ts';
import { FfmDrawer } from './ControlParts.tsx';
import { HeaderFilter } from './HeaderFilter.tsx';
import { SearchableSelect } from './SearchableSelect.tsx';
import { activeFilters, applyColumnFilters, columnOptions, type ColumnFilters } from '../../../shared/ffmColumnFilter.ts';

const thisYear = new Date().getFullYear();

/** Các ô lọc của từng màn, theo thứ tự cột trên Sheet. */
const SUB_FILTERS: Record<FfmSub, FfmFilterKey[]> = {
  ffm: ['region', 'location', 'dept', 'sub_dept', 'site', 'position', 'pic', 'rank', 'status'],
  summary: ['region', 'location', 'dept', 'sub_dept', 'site'],
  rpv2: ['region', 'dept'],
  attrition: [],
};
const FILTER_LABELS: Record<Exclude<FfmFilterKey, 'dept'>, string> = {
  region: 'Region', location: 'Location', sub_dept: 'Dept', site: 'Kho', position: 'Vị trí', pic: 'PIC', rank: 'Rank', status: 'Status',
};
const hasUnitCols = (list: FfmPosition[]) => list.some((p) => p.location || p.sub_dept);


const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);
const num = (v: number | null | undefined) => (v === null || v === undefined ? '—' : String(v));
/** Đọc một ô số của tuần; ô chữ hoặc trống thành null. */
const nv = (v: FfmWeekValues, k: FfmWeekField): number | null => {
  const x = v[k];
  return typeof x === 'number' ? x : null;
};
const card = CARD;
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

/** Khung cuộn của bảng 4 tuần: thu bảng cho vừa (cột cố định + trọn tuần đang chọn) rồi cuộn sẵn tới tuần đó. */
function WeekScroller({ week, children }: { week: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  // Mở ra là trượt tới bảng, dòng tiêu đề bảng nằm sát mép trên màn hình (như trên Sheet).
  useEffect(() => { box.current?.scrollIntoView({ block: 'start' }); }, []);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let width = -1;
    const fit = () => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      const table = el.querySelector('table');
      const block = el.querySelector<HTMLElement>(`[data-week-head="${week}"]`);
      const frozenEnd = el.querySelector<HTMLElement>('[data-frozen-end]');
      if (!table || !block || !frozenEnd || !width) return;
      table.style.zoom = '1';
      el.scrollLeft = 0;
      // Các cột đầu không cố định sẽ trượt khuất khi cuộn: không tính vào phần cần thấy.
      const need = frozenEnd.offsetLeft + frozenEnd.offsetWidth - (el.querySelector<HTMLElement>('[data-frozen-start]')?.offsetLeft ?? 0) + block.offsetWidth;
      // Không thu dưới 65%: nhỏ hơn nữa thì không đọc được.
      table.style.zoom = String(Math.min(1, Math.max(0.65, width / (need + 4))));
      el.scrollLeft = el.scrollWidth;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [week]);
  return <div ref={box} className={`${card} overflow-auto max-h-[100dvh]`}>{children}</div>;
}

function allWeeksOf(positions: FfmPosition[]): string[] {
  const s = new Set<string>();
  for (const p of positions) for (const w of Object.keys(p.weeks)) s.add(w);
  return [...s].sort((a, b) => Number(a) - Number(b));
}

export const FfmView: React.FC<{ user: UserProfile; dropdowns?: import('../services/candidateService').DropdownDataResponse; onOpenList?: (f: { site: string; position: string }) => void }> = ({ user, dropdowns, onOpenList }) => {
  const isAdmin = user.role === 'admin';
  const [years, setYears] = useState<number[]>([]);
  // Năm, tuần, bộ lọc và tab con nằm trên địa chỉ.
  const [route, put] = useRouteState('#/ffm', parseFfmQuery, ffmQuery);
  const { sub } = route;
  const year = route.year ?? (years.length && !years.includes(thisYear) ? years[0] : thisYear);
  // stored: số đã lưu. positions: đã cộng/trừ thuyên chuyển, dùng để hiển thị.
  const [stored, setPositions] = useState<FfmPosition[]>([]);
  const [transfers, setTransfers] = useState<FfmTransfer[]>([]);
  const positions = useMemo(() => applyTransfers(stored, transfers), [stored, transfers]);
  const [monthly, setMonthly] = useState<FfmMonthly[]>([]);
  const [monthlyDc, setMonthlyDc] = useState<FfmMonthlyDc[]>([]);
  const [weeklyDc, setWeeklyDc] = useState<FfmWeeklyDc[]>([]);
  const [loading, setLoading] = useState(true);
  /** Lỗi tải số (có nút Thử lại) để riêng với lỗi khi sửa ô. */
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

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
      if (route.year && ys.length && !ys.includes(route.year)) put({ year: null });
    }).catch((e: Error) => setLoadError(e.message));
  }, [reloadKey]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    setLoadError('');
    ffmService.load(year).then(({ positions: p, monthly: m, monthlyDc: d, weeklyDc: x, transfers: tr }) => {
      if (!alive) return;
      setTransfers(tr);
      setMonthlyDc(d);
      setWeeklyDc(x);
      setPositions(p);
      setMonthly(m);
    }).catch((e: Error) => { if (alive) setLoadError(e.message); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [year, reloadKey]);

  const weeks = useMemo(() => allWeeksOf(positions), [positions]);
  const week = useMemo(() => (route.week && weeks.includes(route.week) ? route.week : defaultWeekOfYear(stored, year) ?? weeks[weeks.length - 1] ?? null), [route.week, weeks, stored, year]);
  // FFM Week cộng thêm Coolchain và Head Office (từ tab FFM_summary); tab FFM (Tổng quan) chỉ có số tab FFM.
  const extra = useMemo(() => applyTransfersToSummary(weeklyDcAsPositions(weeklyDc), transfers), [weeklyDc, transfers]);
  const weekPositions = useMemo(() => summaryPositions(positions, extra), [positions, extra]);
  const source = sub === 'summary' ? weekPositions : positions;
  // Sheet từ 2027 có thêm Location và Dept trong khối; cột "Dept" cũ gọi là "Unit".
  const hasUnit = useMemo(() => hasUnitCols(positions), [positions]);
  const filterKeys = useMemo(
    () => SUB_FILTERS[sub].filter((k) => hasUnit || (k !== 'location' && k !== 'sub_dept')),
    [sub, hasUnit],
  );
  const monthDepts = useMemo(() => (sub === 'rpv2' && monthly.length ? [...new Set(monthly.map((m) => m.dept))] : null), [sub, monthly]);
  // Giá trị đang chọn mà màn này không có thì coi như "Tất cả" (riêng Status đổi theo tuần nên vẫn giữ).
  const shown = useMemo(() => {
    const out: FfmFilter = {};
    for (const k of filterKeys) {
      const v = route[k];
      if (!v) continue;
      const known = k === 'dept' && monthDepts ? monthDepts.includes(v) : k === 'status' || source.some((p) => filterValue(p, k, week) === v);
      if (known) out[k] = v;
    }
    return out;
  }, [filterKeys, route, monthDepts, source, week]);
  const filtered = useMemo(() => filterPositions(source, shown, week), [source, shown, week]);
  const options = (k: FfmFilterKey) => {
    if (k === 'dept' && monthDepts) return monthDepts;
    const list = filterOptions(source, shown, k, week);
    return k === 'pic' ? list.filter((v) => !dropdowns?.lists.pic?.some((o) => o.value === v && !o.active)) : list;
  };
  const filterCount = Object.keys(shown).length;

  return (
    <div className="space-y-3">
      <div data-tour="ffm-filters">
      <FilterCard>
        <FilterField label="Năm" className="w-28">
          <select className={FIELD} value={year} onChange={(e) => put({ year: Number(e.target.value) })}>
            {(years.length ? years : [year]).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </FilterField>
        {sub === 'summary' && (
          <FilterField label="Tuần" className="w-32">
            <select className={FIELD} value={week ?? ''} onChange={(e) => put({ week: e.target.value || null })}>
              {weeks.map((w) => <option key={w} value={w}>Tuần {w}</option>)}
            </select>
          </FilterField>
        )}
        {filterKeys.map((k) => {
          const label = k === 'dept' ? (hasUnit ? 'Unit' : 'Dept') : FILTER_LABELS[k];
          return (
            <FilterField key={k} label={k === 'status' && week ? `${label} W${week}` : label} className={k === 'position' ? 'w-60' : 'w-44'}>
              <SearchableSelect value={shown[k] ?? ''} options={options(k)} placeholder="Tất cả" onChange={(v) => put({ [k]: v })} />
            </FilterField>
          );
        })}
        {filterCount > 0 && (
          <FilterActions>
            {sub === 'ffm' && <span className="text-xs text-slate-600">{`${filtered.length}/${source.length} vị trí`}</span>}
            <button type="button" className={LINK_BTN} onClick={() => put(NO_FFM_FILTER)}>Bỏ lọc</button>
          </FilterActions>
        )}
      </FilterCard>
      </div>

      <div data-tour="ffm-subs" className="flex gap-1 border-b border-slate-200">
        {([['ffm', 'FFM (Tổng quan)'], ['summary', 'FFM Week'], ['rpv2', 'FFM Month'], ['attrition', 'Attrition']] as [FfmSub, string][]).map(([k, label]) => (
          <button key={k} type="button" onClick={() => put({ sub: k })} className={subTab(sub === k)}>
            {label}
          </button>
        ))}
      </div>


      {error && <Banner tone="error">{error}</Banner>}
      {sub === 'attrition' ? (
        <FfmAttrition year={year} isAdmin={isAdmin} />
      ) : loadError ? (
        <Banner tone="error" action={<button type="button" className={LINK_BTN} onClick={() => setReloadKey((k) => k + 1)}>Thử lại</button>}><span>Không tải được số FFM.</span> <span data-no-i18n>{loadError}</span></Banner>
      ) : loading ? (
        <Loading>Đang tải FFM…</Loading>
      ) : positions.length === 0 && monthly.length === 0 ? (
        <div className={card}>
          <EmptyState
            kind={isAdmin ? 'empty' : 'no_access'}
            icon={TrendingUp}
            title={`Chưa có số FFM năm ${year}.`}
            hint={isAdmin ? undefined : 'Liên hệ admin để nạp dữ liệu.'}
          />
        </div>
      ) : sub === 'ffm' ? (
        <>
          {isAdmin && <div className="text-xs text-slate-500">Admin: bấm vào ô để sửa, Enter để lưu, Esc để hủy.</div>}
          <FfmDetail positions={filtered} year={year} week={week} weeks={weeks} onWeek={(w) => put({ week: w })} editable={isAdmin} onEdit={editPosition} />
        </>
      ) : sub === 'summary' ? (
        <FfmSummary positions={filtered} year={year} week={week} onOpenList={onOpenList}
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
      <td className={`${className} cursor-pointer hover:bg-tint`} style={style} title="Bấm để sửa"
        onClick={() => { setDraft(initial); setEditing(true); }}>{display}</td>
    );
  }
  const finish = (save: boolean) => {
    setEditing(false);
    if (save && draft.trim() !== initial.trim()) onCommit(draft);
  };
  return (
    <td className={className} style={style}>
      <input autoFocus className={`${FIELD_SM} w-full min-w-[56px]`}
        value={draft} onChange={(e) => setDraft(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { setDraft(initial); finish(false); }
        }} />
    </td>
  );
}

const STATUS_TONE: Record<string, string> = { Critical: 'text-bad font-semibold', Urgent: 'text-warn font-semibold', 'On-hold': 'text-slate-500', Closed: 'text-good' };

/** Ô Status: admin chọn từ danh sách, chọn là lưu. Giá trị lạ đang có sẵn vẫn được giữ trong danh sách. */
function StatusCell({ value, editable, onCommit }: { value: string; editable: boolean; onCommit: (raw: string) => void }) {
  const tone = STATUS_TONE[value] ?? 'text-slate-800';
  if (!editable) return <td className={`${tdBase} ${tone}`}>{value || '—'}</td>;
  const known = (STATUS_OPTIONS as readonly string[]).includes(value);
  return (
    <td className={tdBase}>
      <select aria-label="Status" value={value} onChange={(e) => onCommit(e.target.value)}
        className={`w-[96px] text-xs bg-transparent border border-slate-200 rounded-sm px-1 py-0.5 cursor-pointer hover:border-slate-400 ${tone}`}>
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

// Vạch đậm ở cột đầu mỗi tuần để thấy rõ ranh giới tuần.
const EDGE = 'border-l-[3px] border-l-brand';
const HEAD_EDGE = 'border-l-[3px] !border-l-white';
type FixedCol = [keyof FfmPosition, string];
const FIXED_COLS: FixedCol[] = [['dept', 'Dept'], ['region', 'Region'], ['site', 'Site'], ['position', 'Position'], ['pic', 'PIC'], ['rank', 'Rank'], ['ap', 'AP']];
// Sheet từ 2027: 4 cột đầu cuộn đi, từ Site tới AP cố định để còn chỗ xem số theo tuần.
const LEAD_COLS_UNIT: FixedCol[] = [['region', 'Region'], ['location', 'Location'], ['dept', 'Unit'], ['sub_dept', 'Dept']];
const FZ_UNIT = [
  'sticky left-[0px] w-[130px] min-w-[130px] max-w-[130px]',
  'sticky left-[130px] w-[140px] min-w-[140px] max-w-[140px]',
  'sticky left-[270px] w-[110px] min-w-[110px] max-w-[110px]',
  'sticky left-[380px] w-[60px] min-w-[60px] max-w-[60px]',
  'sticky left-[440px] w-[64px] min-w-[64px] max-w-[64px] border-r border-slate-300',
].map((c) => `${c} overflow-hidden text-ellipsis`);
const WEEK_COLS: [string, string][] = [
  ['request', 'Request'], ['actual_begin', 'Actual Begin'], ['actual_end', 'Actual End'], ['ffm_ap', 'FFM/AP'], ['ffm_rq', 'FFM/RQ'], ['gap', 'GAP'],
  ['attrition', 'Attrition'], ['transfer_in', 'Chuyển đến'], ['transfer_out', 'Chuyển đi'], ['status', 'Status'], ['needs', 'Needs'], ['ob', 'OB'],
  ['incoming', 'Incoming'], ['gap_needs', 'GAP/Needs'], ['remark', 'Remark'],
];

function FfmDetail({ positions: allPositions, year, week, weeks: allWeeks, onWeek, editable, onEdit }: {
  positions: FfmPosition[]; year: number; week: string | null; weeks: string[]; onWeek: (w: string) => void; editable: boolean;
  onEdit: (p: FfmPosition, result: FfmPatch | string) => void;
}) {
  const [groupTotals, setGroupTotals] = useState(false);
  const [filters, setFilters] = useState<ColumnFilters>({});
  if (!week) return <div className="text-xs text-slate-500">Chưa có tuần nào có số thực tế.</div>;
  // lead: các cột cuộn theo bảng; 5 cột từ Site tới AP luôn cố định (sheet cũ thì Dept, Region cũng cố định).
  const hasUnit = hasUnitCols(allPositions);
  const lead = hasUnit ? LEAD_COLS_UNIT : FIXED_COLS.slice(0, 2);
  const fixed = hasUnit ? [...LEAD_COLS_UNIT, ...FIXED_COLS.slice(2)] : FIXED_COLS;
  const fz = hasUnit ? FZ_UNIT : FZ.slice(2);
  const fzAt = (i: number) => (i >= lead.length ? `${fz[i - lead.length]} z-30` : hasUnit ? '' : `${FZ[i]} z-30`);
  // Bảng xem 4 tuần liền nhau, tuần đang chọn là tuần cuối; bấm mũi tên để kéo sang tuần trước / sau.
  const endIdx = Math.max(0, allWeeks.indexOf(week));
  const shownWeeks = allWeeks.slice(Math.max(0, endIdx - 3), endIdx + 1);
  // Khóa dòng theo thứ tự gốc: hai dòng giống hệt nhau vẫn phân biệt được khi lọc.
  const rowNo = new Map(allPositions.map((p, i) => [p, i]));
  const active = activeFilters(filters, shownWeeks);
  const positions = applyColumnFilters(allPositions, active);
  const headFilter = (key: string, label: string) => (
    <span className="flex items-center justify-between gap-0.5">
      <span>{label}</span>
      <HeaderFilter label={label} options={() => columnOptions(allPositions, active, key)} value={filters[key]} onChange={(v) => setFilters((f) => ({ ...f, [key]: v }))} />
    </span>
  );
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
    out.push(<TotalRow key={`t-${key}`} hasUnit={hasUnit} label={key.replace('|', ' · ')} list={list} weeks={shownWeeks} />);
  };
  const weekCols = (p: FfmPosition, w: string) => {
    const v = p.weeks[w] ?? {};
    const weekCommit = (field: WeekEditField) => (raw: string) => onEdit(p, weekPatch(w, field, raw));
    return (
      <>
        <EditCell className={`${td} ${EDGE} text-right`} editable={editable} display={num(nv(v, 'request'))} initial={numText(nv(v, 'request'))} onCommit={weekCommit('request')} />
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
        <EditCell className={`${td} max-w-[140px] truncate`} editable={editable} display={textOf(v.remark)} initial={textOf(v.remark)} onCommit={weekCommit('remark')} />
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
      <tr key={rowNo.get(p)} className={`hover:bg-slate-50 ${newGroup && !groupTotals ? '[&>td]:border-t-2 [&>td]:border-t-polo' : ''}`}>
        {lead.map(([k], i) => <td key={k} className={`${td} ${hasUnit ? '' : `${FZ[i]} z-[1]`} bg-white`}>{String(p[k] ?? '')}</td>)}
        <EditCell className={`${td} ${fz[0]} bg-white z-[1]`} editable={editable} display={p.site} initial={p.site} onCommit={posCommit('site')} />
        <EditCell className={`${td} ${fz[1]} bg-white z-[1]`} editable={editable} display={p.position} initial={p.position} onCommit={posCommit('position')} />
        <EditCell className={`${td} ${fz[2]} bg-white z-[1]`} editable={editable} display={p.pic} initial={p.pic} onCommit={posCommit('pic')} />
        <EditCell className={`${td} ${fz[3]} bg-white z-[1]`} editable={editable} display={p.rank} initial={p.rank} onCommit={posCommit('rank')} />
        <EditCell className={`${td} ${fz[4]} text-right bg-white z-[1]`} editable={editable} display={p.ap} initial={numText(p.ap)} onCommit={posCommit('ap')} />
        {shownWeeks.map((w) => <React.Fragment key={w}>{weekCols(p, w)}</React.Fragment>)}
      </tr>,
    );
  }
  if (bucket.length) flushTotal(lastKey, bucket);

  // Phần đầu bảng như Sheet: dải tiêu đề, một dòng tổng toàn bảng, rồi tên cột; mỗi tuần một khối cột.
  const first = totalsForWeek(rows, week);
  const pctCell = (v: number | null) => <th className={`${tdBase} text-right bg-white ${toneClass[ffmTone(v)]}`}>{pct(v)}</th>;
  const totalCell = (v: React.ReactNode, edge = '') => <th className={`${tdBase} ${edge} text-right font-bold bg-tint text-brand`}>{v}</th>;
  const headCls = 'px-1.5 py-1.5 text-left text-xs font-bold bg-brand text-white border-b border-slate-200';
  const navBtn = BTN.outlineSm;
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
        {hasUnit ? 'Hiện dòng tổng theo Unit và vùng' : 'Hiện dòng tổng theo Dept và vùng'}
      </label>
      {active.length > 0 && (
        <span className="flex items-center gap-2 text-xs text-slate-600">
          <span>{`Đang lọc ${active.length} cột: ${rows.length}/${allPositions.length} vị trí`}</span>
          <button type="button" className={LINK_BTN} onClick={() => setFilters({})}>Bỏ lọc</button>
        </span>
      )}
    </div>
    <WeekScroller week={week}>
      <table className="min-w-full border-separate border-spacing-0">
        {/* Nền xen kẽ theo tuần */}
        <colgroup>
          <col span={fixed.length} />
          {shownWeeks.map((w) => <col key={w} span={WEEK_COLS.length} className={Number(w) % 2 ? 'bg-tint/50' : ''} />)}
        </colgroup>
        <thead className="sticky top-0 z-20">
          <tr>
            {hasUnit && <th className="bg-brand-dark" colSpan={lead.length} />}
            <th data-frozen-start className="sticky left-0 z-30 bg-brand-dark text-white text-left text-base font-bold px-2 py-1.5 whitespace-nowrap" colSpan={hasUnit ? 4 : 6}>FULFILLMENT UPDATE</th>
            <th data-frozen-end className={`${fz[4]} z-30 bg-brand-dark text-white text-sm font-bold px-2 text-right`}>{first.ap}</th>
            {shownWeeks.map((w) => {
              const range = isoWeekRange(year, Number(w));
              return (
                <th key={w} data-week-head={w} className={`bg-brand text-white text-xs font-bold px-2 text-left whitespace-nowrap ${HEAD_EDGE}`} colSpan={WEEK_COLS.length}>
                  Week {w} · From {range.from} To {range.to}
                </th>
              );
            })}
          </tr>
          <tr>
            {hasUnit && <th className="bg-white" colSpan={lead.length} />}
            <th className="sticky left-0 z-30 bg-white" colSpan={hasUnit ? 4 : 6} />
            <th className={`${fz[4]} z-30 bg-white`} />
            {shownWeeks.map((w) => {
              const all = totalsForWeek(rows, w);
              const sum = (field: FfmWeekField) => rows.reduce((s, p) => s + (nv(p.weeks[w] ?? {}, field) ?? 0), 0);
              return (
                <React.Fragment key={w}>
                  {totalCell(all.request, HEAD_EDGE)}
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
            {fixed.map(([k, h], i) => <th key={k} className={`${headCls} ${fzAt(i)}`}>{headFilter(k, k === 'ap' ? `AP${year}` : h)}</th>)}
            {shownWeeks.flatMap((w) => WEEK_COLS.map(([k, h], i) => <th key={`${w}-${k}`} className={`${headCls} ${i === 0 ? HEAD_EDGE : ''}`}>{headFilter(`${w}|${k}`, `${h} W${w}`)}</th>))}
          </tr>
        </thead>
        <tbody>{out}{!rows.length && <tr><td colSpan={fixed.length + shownWeeks.length * WEEK_COLS.length} className="px-3 py-6 text-xs text-muted">Không có vị trí nào khớp bộ lọc.</td></tr>}</tbody>
      </table>
    </WeekScroller>
    </div>
  );
}

function TotalRow({ hasUnit, label, list, weeks }: { hasUnit: boolean; label: string; list: FfmPosition[]; weeks: string[] }) {
  const c = `${tdBase} bg-tint text-brand`;
  const ap = totalsForWeek(list, weeks[weeks.length - 1]).ap;
  return (
    <tr className="font-bold">
      {hasUnit && <td className={c} colSpan={LEAD_COLS_UNIT.length} />}
      <td className={`${c} sticky left-[0px] z-[1]`} colSpan={hasUnit ? 4 : 6}>Tổng · {label}</td>
      <td className={`${c} ${hasUnit ? FZ_UNIT[4] : FZ[6]} text-right z-[1]`}>{ap}</td>
      {weeks.map((w) => {
        const t = totalsForWeek(list, w);
        const sumOf = (field: FfmWeekField) => list.reduce((s, p) => s + (nv(p.weeks[w] ?? {}, field) ?? 0), 0);
        return (
          <React.Fragment key={w}>
            <td className={`${c} ${EDGE} text-right`}>{t.request}</td>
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

interface Open { title: string; week: string; total: { request: number; actual: number }; rows: FfmLine[] }
/* ---------- FFM Week: giống tab FFM_summary (các bảng Dept × vùng và theo DC, mỗi tuần một cụm cột) ---------- */
function FfmSummary({ positions, year, week, extraWeeks, onOpenList }: {
  positions: FfmPosition[]; year: number; week: string | null; onOpenList?: (f: { site: string; position: string }) => void;
  /** Các tuần đã có số Coolchain / Head Office. */
  extraWeeks: Set<string>;
}) {
  const [open, setOpen] = useState<Open | null>(null);
  if (!week) return <div className="text-xs text-slate-500">Chưa có tuần nào có số thực tế.</div>;
  // Như Sheet: các tuần xếp cạnh nhau, tới tuần đang chọn.
  const weeks = allWeeksOf(positions).filter((w) => Number(w) <= Number(week));
  // Coolchain / Head Office (position trống) giữ thứ tự dòng của Sheet, còn lại xếp theo tên DC.
  const sorted = [...positions].sort((a, b) => byDeptRegion(a, b) || (a.position && b.position ? a.site.localeCompare(b.site, 'vi') : 0));
  const missing = extraWeeks.size ? weeks.filter((w) => !extraWeeks.has(w)) : [];
  return (
    <div className="space-y-3">
      {missing.length > 0 && (
        <div className="text-xs text-warn"><span>Các tuần chưa có số Coolchain và Head Office:</span> {missing.map((w) => `W${w}`).join(', ')}</div>
      )}
      <p className="text-xs text-muted">Bấm % FFM/RQ của một DC để xem các vị trí bên trong.</p>
      <WeekTables positions={sorted} year={year} weeks={weeks} onOpen={setOpen} />
      {open && <FfmDrawer title={open.title} week={open.week} total={open.total} rows={open.rows} onCandidates={(r) => { setOpen(null); onOpenList?.({ site: r.site, position: r.position }); }} onClose={() => setOpen(null)} />}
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
function WeekTables({ positions, year, weeks, onOpen }: { positions: FfmPosition[]; year: number; weeks: string[]; onOpen: (o: Open) => void }) {
  const periods = weeks.map((w) => {
    const r = isoWeekRange(year, Number(w));
    return { key: w, band: `FULFILLMENT W${w} · From ${r.from} To ${r.to}` };
  });
  const row = (key: string, kind: 'data' | 'region' | 'dept' | 'grand', r: SummaryRow, lead: SheetLead[]): SheetRow => ({
    key, kind, lead: [...lead, { text: r.ap.toLocaleString('en-US') }], periods: weeks.map((w) => weekCells(r.byWeek[w])),
  });
  const apHead = { head: `AP${year}`, width: 68 };

  const top: SheetRow[] = [];
  let lastDept = '';
  buildSummary(positions, weeks, 'region').forEach((r, i) => {
    if (r.kind === 'grand') top.push(row(`g${i}`, 'grand', r, [{ text: 'Total Nation Wide', span: 2 }]));
    else if (r.kind === 'dept') top.push(row(`d${i}`, 'dept', r, [{ text: `Total ${r.dept}`, span: 2 }]), { key: `s${i}`, kind: 'gap' });
    else {
      // Như Sheet (ô Dept gộp): tên Dept chỉ hiện ở dòng đầu của nhóm.
      top.push(row(`r${i}`, 'region', r, [{ text: r.dept === lastDept ? '' : r.dept }, { text: `Total ${regionEn(r.region)}` }]));
      lastDept = r.dept;
    }
  });

  return (
    <>
      <FfmSheetTable title="FULFILLMENT UPDATE_WoW" periods={periods} subCols={SUM_COLS}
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
            const line = row(`s${i}`, 'data', r, [{ text: first ? regionEn(r.region) : '' }, { text: <b>{r.label}</b> }]);
            // Coolchain, Head Office lấy từ FFM_summary: chỉ có số theo DC, không có vị trí để mở.
            const inside = positions.filter((p) => p.dept === dept && p.region === r.region && p.site === r.label);
            if (line.kind === 'gap' || !inside.length || inside.some((p) => !p.position)) return line;
            return {
              ...line,
              periods: line.periods.map((cells, wi) => {
                const t = r.byWeek[weeks[wi]];
                const rows = ffmPositionLines(inside, weeks[wi]);
                const same = rows.reduce((s, x) => s + x.t.request, 0) === t.request && rows.reduce((s, x) => s + x.t.actual, 0) === t.actual;
                if (!rows.length || !same || t.ffmRq === null) return cells;
                return cells.map((c, ci) => (ci === cells.length - 1 ? { ...c, label: `FFM ${r.label} W${weeks[wi]}`, onOpen: () => onOpen({ title: r.label, week: weeks[wi], total: { request: t.request, actual: t.actual }, rows }) } : c));
              }),
            };
          });
        return (
          <FfmSheetTable key={dept} title={dept.toUpperCase()} periods={periods} subCols={SUM_COLS}
            cols={[{ head: 'Region', width: 80 }, { head: dcHead(dept), width: 190 }, apHead]} rows={rows} />
        );
      })}
    </>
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
  let lastDept = '';
  rows.forEach((r, i) => {
    const periods = months.map((m) => monthCells(r.byMonth[m]));
    const ap = { text: r.ap.toLocaleString('en-US') };
    if (r.kind === 'grand') out.push({ key: `g${i}`, kind: 'grand', lead: [{ text: 'Total Nation Wide', span: 2 }, ap], periods });
    else if (r.kind === 'dept') out.push({ key: `d${i}`, kind: 'dept', lead: [{ text: `Total ${r.dept}`, span: 2 }, ap], periods }, { key: `s${i}`, kind: 'gap' });
    else {
      const showDept = r.dept !== lastDept;
      lastDept = r.dept;
      out.push({
        key: `r${i}`, kind: 'region', periods,
        lead: [{ text: showDept ? r.dept : '' }, { text: `Total ${regionEn(r.region)}` }, {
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
