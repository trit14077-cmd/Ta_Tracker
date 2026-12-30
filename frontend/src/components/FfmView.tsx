// Tab FFM (migration 0060): 3 màn con — FFM (chi tiết theo tuần), FFM Summary (tổng theo dept/region + so tuần trước),
// RPV2 (so theo tháng). Dữ liệu lấy từ sheet; admin dán lại mỗi năm qua "Nhập từ Sheets".
import { totalNeeds } from '../../../shared/targetSplit.ts';
import { Maximize2, Minimize2, TrendingUp } from 'lucide-react';
import { createPortal } from 'react-dom';
import { EmptyState } from './EmptyState.tsx';
import { Banner, LINK_BTN, FIELD, FilterCard, FilterField, subTab, Loading, BTN, CARD } from './ui.tsx';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { UserProfile } from '../services/authService.ts';
import { ffmService } from '../services/ffmService.ts';
import {
  defaultWeekOfYear, ffmTone, filterOptions, filterPositions, filterValue,
  totalsForWeek, type FfmFilter, type FfmFilterKey, type FfmMonthly, type FfmMonthlyDc, type FfmPosition,
  type FfmWeekField, weekLabel, weeklyDcAsPositions, withoutMovedWeek, isMovedWeek, MOVED_WEEK, summaryPositions, type FfmWeeklyDc,
} from '../../../shared/ffm.ts';
import { bySiteGroup, byDeptRegion, groupedSheetOrder, isoWeekRange } from '../../../shared/ffmSummary.ts';
import { toneClass } from './FfmSheetTable.tsx';
import { FfmWeekBoard } from './FfmWeekBoard.tsx';
import { FfmMonthBoard } from './FfmMonthBoard.tsx';
import {
  applyPositionPatch, positionPatch, recalcPatch, weekPatch, type FfmPatch, type PositionField, type WeekEditField,
} from '../../../shared/ffmEdit.ts';

import { applyEdits, undoPatch } from '../../../shared/ffmClipboard.ts';
import { applyAutoCounts, erByLine, FFM_AUTO_FROM, type FfmAutoCount, type FfmErCount } from '../../../shared/ffmAuto.ts';
import { applyTransfers, applyTransfersMonthly, applyTransfersToSummary, type FfmTransfer } from '../../../shared/ffmTransfer.ts';
import { FfmAttrition } from './FfmAttrition.tsx';
import { canSeeTab } from '../lib/navTabs.ts';
import { ffmQuery, NO_FFM_FILTER, parseFfmQuery, type FfmSub } from '../../../shared/routeFilters.ts';
import { useFillHeight } from '../lib/useFillHeight.ts';
import { readFfmView } from '../lib/ffmSheetView.ts';
import { useRouteState } from '../lib/useRouteState.ts';
import { picChoices, picNames, type PicNames } from '../../../shared/ffmPic.ts';
import { confirmDialog, toast } from './overlay.tsx';
import { EditCell, nv, numText, pctText, RowHead, StatusCell, tdBase, textOf } from './FfmCells.tsx';
import { FfmSheetGrid } from './FfmSheetGrid.tsx';
import { FfmReport } from './FfmReport.tsx';
import type { ReportGroup } from '../../../shared/ffmReport.ts';
import type { FfmNewRow } from './FfmAddRow.tsx';
import { HeaderFilter } from './HeaderFilter.tsx';
import { activeFilters, applyColumnFilters, columnOptions, type ColumnFilters } from '../../../shared/ffmColumnFilter.ts';

/** Năm mở mặc định: từ tuần 53/2026 số đang dùng nằm ở bảng 2027, nên không mở năm cũ hơn. */
const thisYear = Math.max(new Date().getFullYear(), FFM_AUTO_FROM);

/** Các ô lọc của từng màn, theo thứ tự cột trên Sheet. */
const SUB_FILTERS: Record<FfmSub, FfmFilterKey[]> = {
  ffm: ['region', 'location', 'dept', 'sub_dept', 'site', 'position', 'pic', 'rank', 'status'],
  summary: ['region', 'location', 'dept', 'sub_dept', 'site'],
  rpv2: ['region', 'dept'],
  attrition: [],
  report_week: ['region', 'location', 'dept', 'sub_dept', 'site', 'position', 'pic', 'rank', 'status'],
  report_month: ['region', 'location', 'dept', 'sub_dept', 'site', 'position', 'pic', 'rank'],
};
const FILTER_LABELS: Record<Exclude<FfmFilterKey, 'dept'>, string> = {
  region: 'Region', location: 'Location', sub_dept: 'Dept', site: 'Kho', position: 'Vị trí', pic: 'PIC', rank: 'Rank', status: 'Status',
};
/** Cách ghi số của Sheet: 0 là "-", số âm trong ngoặc. */
const dashNum = (v: number | null) => (!v ? '-' : v < 0 ? `(${-v})` : v.toLocaleString('en-US'));
const hasUnitCols = (list: FfmPosition[]) => list.some((p) => p.location || p.sub_dept);


const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);
const num = (v: number | null | undefined) => (v === null || v === undefined ? '—' : String(v));
const card = CARD;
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
  useFillHeight(box);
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
      const need = frozenEnd.offsetLeft + frozenEnd.offsetWidth + block.offsetWidth;
      // Không thu dưới 65%: nhỏ hơn nữa thì không đọc được.
      table.style.zoom = String(Math.min(1, Math.max(0.65, width / (need + 4))));
      el.scrollLeft = el.scrollWidth;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [week]);
  return <div ref={box} className={`${card} overflow-auto`}>{children}</div>;
}

function allWeeksOf(positions: FfmPosition[]): string[] {
  const s = new Set<string>();
  for (const p of positions) for (const w of Object.keys(p.weeks)) s.add(w);
  return [...s].sort((a, b) => Number(a) - Number(b));
}

export const FfmView: React.FC<{ user: UserProfile; dropdowns?: import('../services/candidateService').DropdownDataResponse; onOpenList?: (f: { site: string; position: string }) => void }> = ({ user, dropdowns, onOpenList }) => {
  const isAdmin = user.role === 'admin';
  // Cột PIC hiện tên đăng nhập. Admin và TA thấy tên mọi PIC (migration 0125); Intern chỉ thấy tên mình. Lỗi tải thì hiện mã.
  const [pics, setPics] = useState<PicNames>(() => picNames([]));
  useEffect(() => {
    let live = true;
    ffmService.listPicAccounts().then((list) => { if (live) setPics(picNames(list)); }, () => undefined);
    return () => { live = false; };
  }, []);
  const [years, setYears] = useState<number[]>([]);
  // Năm, tuần, bộ lọc và tab con nằm trên địa chỉ.
  const [route, put] = useRouteState('#/ffm', parseFfmQuery, ffmQuery);
  const { sub } = route;
  const [bar, setBar] = useState<HTMLDivElement | null>(null);
  /** Toàn màn hình: bảng phủ kín cửa sổ, ẩn menu, đầu trang và hàng bộ lọc. Esc để thoát. */
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return undefined;
    const onKey = (e: KeyboardEvent) => {
      // Esc trong ô đang sửa, ô chọn hoặc bộ lọc cột chỉ đóng phần đó.
      const el = e.target as HTMLElement;
      if (e.key !== 'Escape' || el.closest?.('input, select, textarea') || document.querySelector('[role="dialog"]')) return;
      setFull(false);
    };
    window.addEventListener('keydown', onKey, true);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey, true); document.body.style.overflow = before; };
  }, [full]);
  const year = route.year ?? (years.length && !years.includes(thisYear) ? years[0] : thisYear);
  // stored: số đã lưu. positions: đã cộng/trừ thuyên chuyển, dùng để hiển thị.
  const [stored, setPositions] = useState<FfmPosition[]>([]);
  const [addedId, setAddedId] = useState<number | null>(null);
  const [transfers, setTransfers] = useState<FfmTransfer[]>([]);
  /** OB, Incoming tự đếm từ hồ sơ; null = năm cũ hoặc máy chủ chưa có, giữ số đã lưu. */
  const [auto, setAuto] = useState<FfmAutoCount[] | null>(null);
  const counted = useMemo(() => applyAutoCounts(stored, auto), [stored, auto]);
  const [showMissed, setShowMissed] = useState(false);
  const positions = useMemo(() => applyTransfers(counted.positions, transfers), [counted, transfers]);
  const [monthly, setMonthly] = useState<FfmMonthly[]>([]);
  const [monthlyDc, setMonthlyDc] = useState<FfmMonthlyDc[]>([]);
  const [weeklyDc, setWeeklyDc] = useState<FfmWeeklyDc[]>([]);
  const [loading, setLoading] = useState(true);
  /** Lỗi tải số (có nút Thử lại) để riêng với lỗi khi sửa ô. */
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Bảng 2027 (admin): số đổi trên màn ngay, lưu lần lượt phía sau; dòng nào lưu lỗi thì trả về số cũ. live là bản mới nhất, không chờ React vẽ xong.
  type RowSave = { id: number; patch: FfmPatch; undo: FfmPatch };
  const live = useRef(stored);
  useLayoutEffect(() => { live.current = stored; }, [stored]);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const undoList = useRef<RowSave[][]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [saving, setSaving] = useState(0);
  useEffect(() => { undoList.current = []; setCanUndo(false); }, [year, reloadKey]);
  useEffect(() => {
    if (!saving) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saving > 0]);
  const patchRows = (patches: Map<number, FfmPatch>) => {
    const apply = (list: FfmPosition[]) => list.map((x) => { const patch = x.id === undefined ? undefined : patches.get(x.id); return patch ? applyPositionPatch(x, patch) : x; });
    live.current = apply(live.current);
    setPositions(apply);
  };
  const saveRows = (jobs: RowSave[]) => {
    patchRows(new Map(jobs.map((j) => [j.id, j.patch])));
    setError(null);
    setSaving((n) => n + jobs.length);
    queue.current = queue.current.then(async () => {
      const todo = [...jobs], failed: RowSave[] = [];
      let reason = '';
      // Bốn dòng một lúc: đủ nhanh cho vài trăm dòng mà không dồn máy chủ.
      await Promise.all([1, 2, 3, 4].map(async () => {
        for (let j = todo.shift(); j; j = todo.shift()) {
          try { await ffmService.savePosition(j.id, j.patch); } catch (e) { failed.push(j); reason = (e as Error).message; }
          setSaving((n) => n - 1);
        }
      }));
      if (!failed.length) return;
      patchRows(new Map(failed.map((j) => [j.id, j.undo])));
      undoList.current = undoList.current.map((step) => step.filter((j) => !failed.some((f) => f === j))).filter((step) => step.length);
      setCanUndo(undoList.current.length > 0);
      setError(jobs.length === 1 ? reason : `${failed.length}/${jobs.length} dòng chưa lưu được, đã trả về số cũ. ${reason}`);
    });
  };
  const editRows = (list: { p: FfmPosition; edits: FfmPatch[] }[]) => {
    const byId = new Map(live.current.map((x) => [x.id, x]));
    const jobs = list.flatMap(({ p, edits }): RowSave[] => {
      const raw = p.id === undefined ? undefined : byId.get(p.id);
      if (!raw || p.id === undefined) return [];
      const { patch } = applyEdits(raw, edits);
      return [{ id: p.id, patch, undo: undoPatch(raw, patch) }];
    });
    if (!jobs.length) return;
    undoList.current = [...undoList.current.slice(-19), jobs];
    setCanUndo(true);
    saveRows(jobs);
  };
  const undoEdit = () => {
    const last = undoList.current.pop();
    setCanUndo(undoList.current.length > 0);
    if (last) saveRows(last.map((j) => ({ id: j.id, patch: j.undo, undo: j.patch })));
  };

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

  /** Thêm một dòng vị trí (admin): trả về câu báo lỗi để form hiện, null là xong. */
  const addPosition = async (row: FfmNewRow): Promise<string | null> => {
    try {
      const saved = await ffmService.addPosition(year, row);
      setError(null);
      setPositions((list) => [...list, saved]);
      setAddedId(saved.id ?? null);
      toast('Đã thêm dòng FFM.');
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };

  /** Xóa hẳn một dòng vị trí (admin): hỏi lại, kèm số người để khỏi xóa nhầm. */
  const deletePosition = async (p: FfmPosition) => {
    if (p.id === undefined) return;
    const people = week ? nv(p.weeks[week] ?? {}, 'actual_end') : null;
    const what = `${p.site} · ${p.position}${p.rank ? ` (${p.rank})` : ''}`;
    if (!await confirmDialog(people
      ? `Xóa dòng "${what}" khỏi FFM năm ${year}? Dòng này đang có ${people} người ở tuần ${weekLabel(week)}. Số của mọi tuần trên dòng sẽ mất theo.`
      : `Xóa dòng "${what}" khỏi FFM năm ${year}? Số của mọi tuần trên dòng sẽ mất theo.`)) return;
    try {
      await ffmService.deletePosition(p);
      setError(null);
      setPositions((list) => list.filter((x) => x.id !== p.id));
      toast('Đã xóa dòng FFM.');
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
    ffmService.load(year).then(({ positions: p, monthly: m, monthlyDc: d, weeklyDc: x, transfers: tr, auto: au }) => {
      if (!alive) return;
      setTransfers(tr);
      setAuto(au);
      setMonthlyDc(d);
      // Tuần 53/2026 đã chuyển sang bảng 2027: bảng 2026 dừng ở tuần 52.
      setWeeklyDc(x.filter((r) => !isMovedWeek(year, Number(r.week))));
      setPositions(year === MOVED_WEEK.year ? withoutMovedWeek(p) : p);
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
      if (!route[k].length) continue;
      const has = k === 'status' ? null : new Set(k === 'dept' && monthDepts ? monthDepts : source.map((p) => filterValue(p, k, week)));
      const known = has ? route[k].filter((v) => has.has(v)) : route[k];
      if (known.length) out[k] = known;
    }
    return out;
  }, [filterKeys, route, monthDepts, source, week]);
  const filtered = useMemo(() => filterPositions(source, shown, week), [source, shown, week]);
  const options = (k: FfmFilterKey) => {
    if (k === 'dept' && monthDepts) return monthDepts;
    const list = filterOptions(source, shown, k, week);
    return k === 'pic' ? list.filter((v) => !dropdowns?.lists.pic?.some((o) => o.value === v && !o.active)) : list;
  };
  // FFM Week: bảng từ 2027 theo thứ tự file Excel, Head Office cuối; năm cũ xếp theo tên DC, Coolchain / Head Office (position trống) giữ thứ tự dòng của Sheet.
  const inOrder = (list: FfmPosition[]) => (hasUnit ? groupedSheetOrder(list) : [...list].sort((a, b) => byDeptRegion(a, b) || (a.position && b.position ? a.site.localeCompare(b.site, 'vi') : 0)));
  const sorted = useMemo(() => (sub === 'summary' ? (hasUnit ? bySiteGroup(filtered) : inOrder(filtered)) : []), [sub, filtered, hasUnit]);
  const boardWeeks = useMemo(() => allWeeksOf(weekPositions), [weekPositions]);
  const current = useMemo(() => defaultWeekOfYear(stored, year), [stored, year]);
  const missingWeeks = useMemo(() => {
    const has = new Set(extra.flatMap((p) => Object.keys(p.weeks)));
    return has.size && week !== null ? boardWeeks.filter((w) => Number(w) <= Number(week) && !has.has(w)) : [];
  }, [extra, boardWeeks, week]);
  // FFM Month: cột Hiện tại lấy số tuần hiện tại của FFM Week, cùng bộ lọc.
  // Lọc theo Dept thì giữ Unit của bảng 2027 để khớp ô lọc; không lọc thì gom theo kho như FFM Week.
  const monthNow = useMemo(() => {
    if (sub !== 'rpv2') return [];
    const list = filterPositions(weekPositions, shown, current);
    return hasUnit && !shown.dept?.length ? bySiteGroup(list) : inOrder(list);
  }, [sub, weekPositions, shown, current, hasUnit]);
  const monthNet = useMemo(() => applyTransfersMonthly(monthly, transfers), [monthly, transfers]);
  const monthDcNet = useMemo(() => applyTransfersMonthly(monthlyDc, transfers), [monthlyDc, transfers]);
  // ER (migration 0129): chỉ bảng tự đếm từ 2027. Chưa có số thì cột ER hiện "-".
  const [erCounts, setErCounts] = useState<{ year: number; list: FfmErCount[] | null } | null>(null);
  useEffect(() => {
    if (sub !== 'summary' || year < FFM_AUTO_FROM) return undefined;
    let live = true;
    ffmService.loadEr(year).then((list) => { if (live) setErCounts({ year, list }); }, () => undefined);
    return () => { live = false; };
  }, [sub, year, reloadKey]);
  const er = useMemo(() => (erCounts?.year === year && erCounts.list ? erByLine(stored, erCounts.list) : null), [erCounts, stored, year]);
  // Report Week, Report Month: số thực tế do máy chủ đếm từ hồ sơ (migration 0131).
  const isReport = sub === 'report_week' || sub === 'report_month';
  const [report, setReport] = useState<{ year: number; list: ReportGroup[] | null; error?: string } | null>(null);
  useEffect(() => {
    if (!isReport) return undefined;
    let live = true;
    ffmService.loadReport(year).then((list) => { if (live) setReport({ year, list }); }, (e: Error) => { if (live) setReport({ year, list: null, error: e.message }); });
    return () => { live = false; };
  }, [isReport, year, reloadKey]);
  const reportRows = useMemo(() => (isReport && hasUnit ? groupedSheetOrder(filtered) : filtered), [isReport, hasUnit, filtered]);
  const filterCount = Object.keys(shown).length;
  // Mở bảng 2027 lần đầu mà địa chỉ chưa có bộ lọc thì dùng bộ lọc của view đã lưu.
  const viewApplied = useRef(false);
  useEffect(() => {
    if (viewApplied.current || !hasUnit || sub !== 'ffm') return;
    viewApplied.current = true;
    const saved = readFfmView().filter;
    if (Object.keys(saved).length && !SUB_FILTERS.ffm.some((k) => route[k].length)) put(saved);
  }, [hasUnit, sub]);

  return (
    <div data-fill-frame={full ? '' : undefined} className={full ? 'fixed inset-0 z-[45] space-y-1 overflow-auto bg-ice px-2 pb-2' : 'space-y-3'}>
      <div data-tour="ffm-filters" className={full ? 'hidden' : undefined}>
      <FilterCard>
        <FilterField label="Năm" className="w-24">
          <select className={FIELD} value={year} onChange={(e) => put({ year: Number(e.target.value) })}>
            {(years.length ? years : [year]).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </FilterField>
        {(sub === 'summary' || sub === 'report_week') && (
          <FilterField label="Tuần" className="w-32">
            <select className={FIELD} value={week ?? ''} onChange={(e) => put({ week: e.target.value || null })}>
              {weeks.map((w) => <option key={w} value={w}>Tuần {weekLabel(w)}</option>)}
            </select>
          </FilterField>
        )}
        {filterKeys.map((k) => {
          const label = k === 'dept' ? (hasUnit ? 'Unit' : 'Dept') : FILTER_LABELS[k];
          return (
            <FilterField key={k} label={k === 'status' && week ? `${label} W${weekLabel(week)}` : label} className={hasUnit ? 'min-w-26 flex-1' : k === 'position' ? 'w-60' : 'w-44'}>
              <HeaderFilter label={label} all="Tất cả" className="h-9 w-full !rounded-lg !text-sm" options={() => options(k)} show={k === 'pic' ? pics.show : undefined} value={shown[k]} onChange={(v) => put({ [k]: v ?? [] })} />
            </FilterField>
          );
        })}
      </FilterCard>
      </div>

      <div data-tour="ffm-subs" className="flex flex-wrap items-center gap-1 border-b border-slate-200">
        {([['ffm', 'FFM (Tổng quan)'], ['summary', 'FFM Week'], ['rpv2', 'FFM Month'], ['attrition', 'Attrition'], ['report_week', 'Report Week'], ['report_month', 'Report Month']] as [FfmSub, string][]).map(([k, label]) => (
          <button key={k} type="button" onClick={() => put({ sub: k })} className={subTab(sub === k)}>
            {label}
          </button>
        ))}
        <div className="ml-auto flex flex-wrap items-center gap-2 py-1 text-xs text-slate-600">
          <div ref={setBar} className="contents" />
          {sub === 'ffm' && isAdmin && <span className="order-first hidden text-slate-500 min-[1800px]:inline">Admin: bấm vào ô để sửa, Enter để lưu, Esc để hủy.</span>}
          {filterCount > 0 && (sub === 'ffm' || isReport) && <span>{`${filtered.length}/${source.length} vị trí`}</span>}
          {filterCount > 0 && <button type="button" className={LINK_BTN} onClick={() => put(NO_FFM_FILTER)}>Bỏ lọc</button>}
          {sub === 'ffm' && counted.missed.length > 0 && (
            <button type="button" className={`${LINK_BTN} !text-warn`} aria-expanded={showMissed} onClick={() => setShowMissed(!showMissed)}>
              <span>Chưa khớp dòng nào:</span> {counted.missed.reduce((s, m) => s + m.ob + m.incoming, 0)}
            </button>
          )}
          <button type="button" className={`${BTN.outlineSm} inline-flex items-center gap-1`} aria-pressed={full} onClick={() => setFull(!full)}
            title={full ? 'Thoát toàn màn hình (Esc)' : 'Phóng bảng ra toàn màn hình'}>
            {full ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{full ? 'Thu nhỏ' : 'Toàn màn hình'}</span>
          </button>
        </div>
      </div>

      {error && <Banner tone="error">{error}</Banner>}
      {sub === 'ffm' && showMissed && counted.missed.length > 0 && (
        <div className={`${CARD} max-h-48 overflow-auto p-3 text-xs text-slate-700`}>
          <div className="mb-1.5 text-slate-600">Hồ sơ Joined hoặc Accepted chưa được tính vào OB, Incoming vì vùng, kho, vị trí không có trên bảng FFM. Sửa lại hồ sơ hoặc tên trên bảng cho khớp.</div>
          <ul className="space-y-0.5" data-no-i18n>
            {counted.missed.map((m) => (
              <li key={[m.week, m.region, m.site, m.position, m.rank].join('|')}>{`W${m.week} · ${m.region || '(Trống)'} · ${m.site || '(Trống)'} · ${m.position || '(Trống)'}: OB ${m.ob}, Incoming ${m.incoming}`}</li>
            ))}
          </ul>
        </div>
      )}
      {sub === 'attrition' ? (
        <FfmAttrition year={year} isAdmin={isAdmin} canRaw={canSeeTab(user, 'attrition_raw')} onYear={(y) => put({ year: y })} />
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
          {hasUnit
            ? <FfmSheetGrid positions={filtered} year={year} week={week} weeks={weeks} onWeek={(w) => put({ week: w })} editable={isAdmin} auto={auto !== null}
              onEdit={(p, result) => (typeof result === 'string' ? setError(result) : editRows([{ p, edits: [result] }]))} onEditMany={editRows} onUndo={undoEdit} canUndo={canUndo} saving={saving} onDelete={deletePosition} onAdd={addPosition} addedId={addedId} source={positions} pics={pics} filter={shown} bar={bar} />
            : <FfmDetail positions={filtered} year={year} week={week} weeks={weeks} onWeek={(w) => put({ week: w })} editable={isAdmin} onEdit={editPosition} onDelete={deletePosition} pics={pics} bar={bar} />}
        </>
      ) : isReport ? (
        report?.year !== year ? <Loading>Đang đếm hồ sơ…</Loading> : (
          <>
            {report.error
              ? <Banner tone="error" action={<button type="button" className={LINK_BTN} onClick={() => setReloadKey((k) => k + 1)}>Thử lại</button>}>{report.error}</Banner>
              : !report.list && <Banner tone="warning">Máy chủ chưa có số thực tế cho báo cáo này (cần áp migration 0131).</Banner>}
            <FfmReport key={sub} mode={sub === 'report_week' ? 'week' : 'month'} positions={reportRows} all={positions} groups={report.list} year={year} week={week} weeks={weeks} hasUnit={hasUnit} pics={pics} bar={bar} />
          </>
        )
      ) : sub === 'summary' ? (
        week === null ? <div className="text-xs text-slate-500">Chưa có tuần nào có số thực tế.</div> : (
          <>
            {missingWeeks.length > 0 && <div className="text-xs text-warn"><span>Các tuần chưa có số Coolchain và Head Office:</span> <span data-no-i18n>{missingWeeks.map((w) => `W${weekLabel(w)}`).join(', ')}</span></div>}
            <FfmWeekBoard positions={sorted} year={year} week={week} weeks={boardWeeks} current={current} er={er} showPic={pics.show} onWeek={(w) => put({ week: w })} onOpenList={onOpenList} full={full} />
          </>
        )
      ) : (
        <FfmMonthBoard monthly={monthNet} monthlyDc={monthDcNet} positions={monthNow} year={year} week={current} filter={shown} editable={isAdmin} onEdit={editMonthly} er={er} showPic={pics.show} onOpenList={onOpenList} full={full} />
      )}
    </div>
  );
};


const moved = (list: FfmPosition[], week: string, field: 'transfer_in' | 'transfer_out') =>
  list.reduce((s, p) => s + Number(p.weeks[week]?.[field] ?? 0), 0);

// Vạch đậm ở cột đầu mỗi tuần để thấy rõ ranh giới tuần.
const EDGE = 'border-l-[3px] border-l-brand';
const HEAD_EDGE = 'border-l-[3px] !border-l-white';
const FIXED_COLS: [keyof FfmPosition, string][] = [['dept', 'Dept'], ['region', 'Region'], ['site', 'Site'], ['position', 'Position'], ['pic', 'PIC'], ['rank', 'Rank'], ['ap', 'AP']];
const WEEK_COLS: [string, string][] = [
  ['request', 'Request'], ['actual_begin', 'Actual Begin'], ['actual_end', 'Actual End'], ['ffm_ap', 'FFM/AP'], ['ffm_rq', 'FFM/RQ'], ['gap', 'GAP'],
  ['attrition', 'Attrition'], ['transfer_in', 'Chuyển đến'], ['transfer_out', 'Chuyển đi'], ['status', 'Status'], ['needs', 'Needs'], ['ob', 'OB'],
  ['incoming', 'Incoming'], ['gap_needs', 'GAP/Needs'], ['remark', 'Remark'],
];

function FfmDetail({ positions: allPositions, year, week, weeks: allWeeks, onWeek, editable, onEdit, onDelete, pics, bar }: {
  pics: PicNames;
  onDelete: (p: FfmPosition) => void;
  /** Chỗ trống cùng hàng với các tab con để đặt thanh nút. */
  bar: HTMLElement | null;
  positions: FfmPosition[]; year: number; week: string | null; weeks: string[]; onWeek: (w: string) => void; editable: boolean;
  onEdit: (p: FfmPosition, result: FfmPatch | string) => void;
}) {
  const [groupTotals, setGroupTotals] = useState(false);
  const [filters, setFilters] = useState<ColumnFilters>({});
  if (!week) return <div className="text-xs text-slate-500">Chưa có tuần nào có số thực tế.</div>;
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
      <HeaderFilter label={label} options={() => columnOptions(allPositions, active, key)} show={key === 'pic' ? pics.show : undefined} value={filters[key]} onChange={(v) => setFilters((f) => ({ ...f, [key]: v }))} />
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
    out.push(<TotalRow key={`t-${key}`} label={key.replace('|', ' · ')} list={list} weeks={shownWeeks} />);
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
        <td className={`${td} ${FZ[0]} bg-white z-[1]`}><RowHead text={p.dept} name={`${p.site} · ${p.position}`} onDelete={editable ? () => onDelete(p) : undefined} /></td>
        <td className={`${td} ${FZ[1]} bg-white z-[1]`}>{p.region}</td>
        <EditCell className={`${td} ${FZ[2]} bg-white z-[1]`} editable={editable} display={p.site} initial={p.site} onCommit={posCommit('site')} />
        <EditCell className={`${td} ${FZ[3]} bg-white z-[1]`} editable={editable} display={p.position} initial={p.position} onCommit={posCommit('position')} />
        <EditCell className={`${td} ${FZ[4]} bg-white z-[1]`} editable={editable} display={pics.show(p.pic)} initial={pics.show(p.pic)} options={() => picChoices(allPositions, pics)} onCommit={(raw) => posCommit('pic')(pics.code(raw))} />
        <EditCell className={`${td} ${FZ[5]} bg-white z-[1]`} editable={editable} display={p.rank} initial={p.rank} onCommit={posCommit('rank')} />
        <EditCell className={`${td} ${FZ[6]} text-right bg-white z-[1]`} editable={editable} display={p.ap} initial={numText(p.ap)} onCommit={posCommit('ap')} />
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
    {bar && createPortal(<>
      <div className="flex items-center gap-1.5">
        <button type="button" className={navBtn} disabled={!canPrev} onClick={() => onWeek(allWeeks[endIdx - 1])} aria-label="Xem tuần trước">‹ Tuần trước</button>
        <span className="text-xs font-semibold text-slate-700 tabular-nums">Tuần {shownWeeks[0]}{shownWeeks.length > 1 ? `–${shownWeeks[shownWeeks.length - 1]}` : ''}</span>
        <button type="button" className={navBtn} disabled={!canNext} onClick={() => onWeek(allWeeks[endIdx + 1])} aria-label="Xem tuần sau">Tuần sau ›</button>
      </div>
      <label className="flex items-center gap-1 text-xs text-slate-600">
        <input type="checkbox" checked={groupTotals} onChange={(e) => setGroupTotals(e.target.checked)} />
        Hiện dòng tổng theo Dept và vùng
      </label>
      {active.length > 0 && (
        <span className="flex items-center gap-2 text-xs text-slate-600">
          <span>{`Đang lọc ${active.length} cột: ${rows.length}/${allPositions.length} vị trí`}</span>
          <button type="button" className={LINK_BTN} onClick={() => setFilters({})}>Bỏ lọc</button>
        </span>
      )}
    </>, bar)}
    <WeekScroller week={week}>
      <table className="min-w-full border-separate border-spacing-0">
        {/* Nền xen kẽ theo tuần */}
        <colgroup>
          <col span={7} />
          {shownWeeks.map((w) => <col key={w} span={WEEK_COLS.length} className={Number(w) % 2 ? 'bg-tint/50' : ''} />)}
        </colgroup>
        <thead className="sticky top-0 z-20">
          <tr>
            <th className="sticky left-0 z-30 bg-brand-dark text-white text-left text-base font-bold px-2 py-1.5 whitespace-nowrap" colSpan={6}>FULFILLMENT UPDATE</th>
            <th data-frozen-end className={`${FZ[6]} z-30 bg-brand-dark text-white text-sm font-bold px-2 text-right`}>{first.ap}</th>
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
            <th className="sticky left-0 z-30 bg-white" colSpan={6} />
            <th className={`${FZ[6]} z-30 bg-white`} />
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
            {FIXED_COLS.map(([k, h], i) => <th key={k} className={`${headCls} ${FZ[i]} z-30`}>{headFilter(k, k === 'ap' ? `AP${year}` : h)}</th>)}
            {shownWeeks.flatMap((w) => WEEK_COLS.map(([k, h], i) => <th key={`${w}-${k}`} className={`${headCls} ${i === 0 ? HEAD_EDGE : ''}`}>{headFilter(`${w}|${k}`, `${h} W${w}`)}</th>))}
          </tr>
        </thead>
        <tbody>{out}{!rows.length && <tr><td colSpan={7 + shownWeeks.length * WEEK_COLS.length} className="px-3 py-6 text-xs text-muted">Không có vị trí nào khớp bộ lọc.</td></tr>}</tbody>
      </table>
    </WeekScroller>
    </div>
  );
}

function TotalRow({ label, list, weeks }: { label: string; list: FfmPosition[]; weeks: string[] }) {
  const c = `${tdBase} bg-tint text-brand`;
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
