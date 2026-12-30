// Bảng FFM từ năm 2027, giống sheet FFM_2027: đủ mọi tuần cạnh nhau, đúng thứ tự cột, các dòng cùng kho gom một cụm, dòng "Tổng" ở trên, Head Office ở cuối.
// Màu giống bảng 2026: nền trắng, tuần lẻ nền xanh nhạt, % FFM tô theo mức. Người dùng ẩn/hiện cột, tuần rồi bấm "Lưu view" để giữ.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Columns3, Plus, Save, Undo2 } from 'lucide-react';
import { ffmTone, PREV_YEAR_WEEK, totalsForWeek, weekLabel, type FfmFilter, type FfmPosition, type FfmWeekField, type FfmWeekValues } from '../../../shared/ffm.ts';
import { clusterOrder, groupedSheetOrder, isHeadOffice, isoWeekRange } from '../../../shared/ffmSummary.ts';
import { ffmPositionOptions } from '../../../shared/sitePositions.ts';
import { dropOptions, isDropKey } from '../../../shared/ffmDropList.ts';
import { positionPatch, STATUS_OPTIONS, weekPatch, type FfmPatch, type WeekEditField } from '../../../shared/ffmEdit.ts';
import { picChoices, type PicNames } from '../../../shared/ffmPic.ts';
import { activeFilters, applyColumnFilters, columnOptions, type ColumnFilters } from '../../../shared/ffmColumnFilter.ts';
import { frozenOffsets, visibleColumns, weekRange, windowRange } from '../../../shared/ffmGrid.ts';
import { readFfmView, saveFfmView, viewKey } from '../lib/ffmSheetView.ts';
import { useFillHeight } from '../lib/useFillHeight.ts';
import { useSheetSelection, type SheetChange } from '../lib/useSheetSelection.ts';
import { EditCell, nv, numText, RowHead, StatusCell, textOf } from './FfmCells.tsx';
import { FfmAddRow, type FfmNewRow } from './FfmAddRow.tsx';
import { HeaderFilter } from './HeaderFilter.tsx';
import { toast } from './overlay.tsx';
import { BTN, CARD, LINK_BTN } from './ui.tsx';

type Lead = { key: 'region' | 'location' | 'dept' | 'sub_dept' | 'site' | 'position' | 'pic' | 'rank' | 'ap'; label: string; w: number };
/** Cột thông tin; Region tới Position cố định khi cuộn ngang như trên Sheet. */
const LEADS: Lead[] = [
  { key: 'region', label: 'Region', w: 96 }, { key: 'location', label: 'Location', w: 82 }, { key: 'dept', label: 'Unit', w: 104 },
  { key: 'sub_dept', label: 'Dept', w: 130 }, { key: 'site', label: 'Site', w: 140 }, { key: 'position', label: 'Position', w: 200 },
  { key: 'pic', label: 'PIC', w: 96 }, { key: 'rank', label: 'Rank', w: 60 }, { key: 'ap', label: 'AP', w: 70 },
];
const FROZEN = new Set(['region', 'location', 'dept', 'sub_dept', 'site', 'position']);

type WeekKey = FfmWeekField | 'transfer';
const WEEKS: { key: WeekKey; label: string; w: number; kind: 'input' | 'calc' }[] = [
  { key: 'request', label: 'Request', w: 76, kind: 'input' }, { key: 'actual_begin', label: 'Actual Begin', w: 70, kind: 'input' },
  { key: 'actual_end', label: 'Actual End', w: 70, kind: 'calc' }, { key: 'ffm_ap', label: 'FFM/AP', w: 76, kind: 'calc' },
  { key: 'ffm_rq', label: 'FFM/RQ', w: 76, kind: 'calc' }, { key: 'gap', label: 'GAP', w: 62, kind: 'calc' },
  { key: 'attrition', label: 'Attrition', w: 80, kind: 'input' }, { key: 'transfer', label: 'Transferred', w: 84, kind: 'calc' },
  { key: 'status', label: 'Status', w: 104, kind: 'input' }, { key: 'needs', label: 'Needs', w: 68, kind: 'input' },
  { key: 'ob', label: 'OB', w: 56, kind: 'input' }, { key: 'incoming', label: 'Incoming', w: 82, kind: 'input' },
  { key: 'gap_needs', label: 'GAP/Needs', w: 88, kind: 'calc' }, { key: 'remark', label: 'Remark', w: 130, kind: 'input' },
];

const ROW_H = 30;
/** Vị trí cuộn làm tròn theo bước này (px) để không vẽ lại ở từng điểm ảnh; phần đệm của windowRange và weekRange lớn hơn bước này. */
const SCROLL_STEP = 120;
const snap = (n: number) => Math.max(0, Math.floor(n / SCROLL_STEP) * SCROLL_STEP);

const cell = 'px-1.5 text-xs text-slate-800 border-b border-r border-slate-200 whitespace-nowrap overflow-hidden text-ellipsis';
const EDGE = 'border-l-[3px] border-l-brand';
const HEAD_EDGE = 'border-l-[3px]';
const weekBg = (w: string) => (Number(w) % 2 ? 'bg-tint/50' : 'bg-white');
const GROUP_LINE = '[&>td]:border-t-2 [&>td]:border-t-polo';
const pct = (v: number | null) => (v === null ? '' : `${Math.round(v * 100)}%`);
/** Số 0 (và 0%) hiện gạch ngang cho dễ nhìn; ô trống vẫn để trống. */
const dashZero = (text: string) => (text === '0' || text === '0%' ? '—' : text);
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
/** Lớp màu theo mức, ép đè màu chữ mặc định của ô. */
const TONE = { bad: '!text-bad font-bold', warn: '!text-warn font-bold', good: '!text-good font-bold', none: '!text-slate-500' };
const netMove = (v: FfmWeekValues) => Number(v.transfer_in ?? 0) - Number(v.transfer_out ?? 0);

/** Số của dòng Tổng, đúng công thức dòng 2 trên Sheet (không có AP / Request thì 0%). */
function totalText(list: FfmPosition[], w: string, key: WeekKey): string {
  if (key === 'status' || key === 'remark') return '';
  if (key === 'ffm_ap' && w === PREV_YEAR_WEEK) return ''; // AP trên dòng là của năm nay
  if (key === 'ffm_ap' || key === 'ffm_rq') {
    const t = totalsForWeek(list, w);
    return pct((key === 'ffm_ap' ? t.ffmAp : t.ffmRq) ?? 0);
  }
  if (key === 'transfer') return signed(list.reduce((s, p) => s + netMove(p.weeks[w] ?? {}), 0));
  return String(list.reduce((s, p) => s + (nv(p.weeks[w] ?? {}, key) ?? 0), 0));
}

/** Ô % của dòng Tổng nền trắng, chữ theo mức như bảng 2026; ô khác nền xanh nhạt. Chưa có AP / Request thì chữ xám. */
function totalTone(list: FfmPosition[], w: string, key: WeekKey): string {
  if (key !== 'ffm_ap' && key !== 'ffm_rq') return '!bg-tint !text-brand font-bold';
  const t = totalsForWeek(list, w);
  return `!bg-white ${TONE[ffmTone(key === 'ffm_ap' ? t.ffmAp : t.ffmRq)]}`;
}

type Line = { p: FfmPosition; no: number } | { total: string; list: FfmPosition[] };

export function FfmSheetGrid({ positions: all, year, week, weeks, onWeek, editable, auto, onEdit, onEditMany, onUndo, canUndo, saving, onDelete, onAdd, addedId, source, pics, filter, bar }: {
  positions: FfmPosition[]; year: number; week: string | null; weeks: string[]; onWeek: (w: string) => void; editable: boolean;
  onEdit: (p: FfmPosition, result: FfmPatch | string) => void;
  /** Dán, kéo xuống, xóa nhiều ô: mỗi dòng một danh sách ô cần đổi. */
  onEditMany: (list: { p: FfmPosition; edits: FfmPatch[] }[]) => void;
  onUndo: () => void;
  canUndo: boolean;
  /** Số dòng còn đang lưu. */
  saving: number;
  onDelete: (p: FfmPosition) => void;
  onAdd: (row: FfmNewRow) => Promise<string | null>;
  /** Dòng vừa thêm: cuộn tới và tô nền. */
  addedId: number | null;
  /** Cột PIC: mã lưu bên trong, hiện tên đăng nhập. */
  pics: PicNames;
  /** Mọi dòng của năm, chưa lọc: lấy danh sách chọn. */
  source: FfmPosition[];
  /** OB và Incoming đang tự đếm từ hồ sơ: chỉ xem. */
  auto: boolean;
  /** Bộ lọc đang chọn trên thanh lọc, lưu cùng view. */
  filter: FfmFilter;
  /** Chỗ trống cùng hàng với các tab con để đặt thanh nút. */
  bar: HTMLElement | null;
}) {
  const [saved, setSaved] = useState(readFfmView);
  const [saveError, setSaveError] = useState(false);
  const [adding, setAdding] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState<string[]>(saved.hidden);
  const [panel, setPanel] = useState(false);
  const [groupTotals, setGroupTotals] = useState(saved.groupTotals);
  const [filters, setFilters] = useState<ColumnFilters>(saved.columns);
  const [view, setView] = useState({ top: 0, left: 0, height: 800, width: 1200 });

  // Ẩn cột, lọc chỉ là tạm cho tới khi bấm "Lưu view" (giống màn Ứng viên).
  const current = { hidden, groupTotals, columns: filters, filter };
  const dirty = viewKey(current) !== viewKey(saved);
  const saveView = () => {
    const ok = saveFfmView(current);
    setSaveError(!ok);
    if (ok) setSaved(current);
  };
  const toggle = (key: string) => setHidden(hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key]);

  const leads = visibleColumns(LEADS, hidden, (c) => c.key);
  const cols = visibleColumns(WEEKS, hidden, (c) => `w:${c.key}`);
  const shownWeeks = cols.length ? visibleColumns(weeks, hidden, (w) => `t:${w}`) : [];
  const leadW = leads.reduce((s, c) => s + c.w, 0);
  const weekW = cols.reduce((s, c) => s + c.w, 0);
  // Thu bảng để trọn một tuần nằm trong khung: đủ chỗ thì kèm mọi cột thông tin, chật thì chỉ kèm cột cố định.
  // Không dưới 65% (nhỏ hơn thì không đọc được); màn hẹp như điện thoại thì giữ cỡ thật.
  const fitAll = view.width / (leadW + weekW + 4);
  const stuckW = leads.reduce((s, c) => s + (FROZEN.has(c.key) ? c.w : 0), 0);
  const zoom = view.width < 768 ? 1 : Math.min(1, fitAll >= 0.7 ? fitAll : Math.max(0.65, view.width / (stuckW + weekW + 4)));
  const offsets = frozenOffsets(leads, FROZEN, view.width / zoom);
  const frozenW = leads.reduce((s, c, i) => s + (offsets[i] === null ? 0 : c.w), 0);

  // Phải chặn chiều cao khung trước khi đo ở dưới, không thì lần vẽ đầu sẽ vẽ gần hết các dòng.
  useFillHeight(box);
  // Chỉ vẽ các dòng và các tuần đang nhìn thấy: 13 tuần x 14 cột x hơn 350 dòng thì vẽ hết sẽ rất chậm.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => {
      const top = snap(el.scrollTop), left = snap(el.scrollLeft), height = el.clientHeight, width = el.clientWidth;
      setView((v) => (v.top === top && v.left === left && v.height === height && v.width === width ? v : { top, left, height, width }));
    };
    // Ô đang sửa bị cuộn khỏi khung sẽ không được vẽ nữa: rời ô trước để số đang gõ được lưu.
    const onScroll = () => {
      const input = document.activeElement;
      if (input instanceof HTMLInputElement && el.contains(input)) {
        const a = input.getBoundingClientRect(), b = el.getBoundingClientRect();
        if (a.bottom < b.top || a.top > b.bottom || a.right < b.left || a.left > b.right) input.blur();
      }
      read();
    };
    read();
    el.addEventListener('scroll', onScroll, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', onScroll); ro.disconnect(); };
  }, []);
  // Cuộn ngang tới tuần đang chọn; tuần đầu mà đủ chỗ thì giữ nguyên để thấy hết cột thông tin.
  useEffect(() => {
    const i = week ? shownWeeks.indexOf(week) : -1;
    if (i >= 0) box.current?.scrollTo({ left: i === 0 && (view.width < 768 || fitAll >= 0.7) ? 0 : (leadW - frozenW + i * weekW) * zoom });
  }, [week, zoom]);

  const active = activeFilters(filters, weeks);
  const rows = useMemo(() => {
    const kept = applyColumnFilters(all, activeFilters(filters, weeks));
    return groupTotals ? groupedSheetOrder(clusterOrder(kept)) : clusterOrder(kept);
  }, [all, filters, weeks, groupTotals]);
  const lines = useMemo(() => {
    const no = new Map(all.map((p, i) => [p, i]));
    const out: Line[] = [];
    let group: FfmPosition[] = [];
    rows.forEach((p, i) => {
      out.push({ p, no: no.get(p) ?? i });
      if (!groupTotals) return;
      group.push(p);
      const next = rows[i + 1];
      if (!next || next.dept !== p.dept || next.region !== p.region || isHeadOffice(next) !== isHeadOffice(p)) { out.push({ total: `${p.dept} · ${p.region}${isHeadOffice(p) ? ' · HO' : ''}`, list: group }); group = []; }
    });
    return out;
  }, [all, rows, groupTotals]);
  // Thêm dòng xong thì cuộn tới chỗ dòng đó vừa được xếp vào.
  useEffect(() => {
    const i = addedId === null ? -1 : lines.findIndex((l) => 'p' in l && l.p.id === addedId);
    const el = box.current;
    if (i >= 0 && el) el.scrollTo({ top: Math.max(0, i * ROW_H * zoom - el.clientHeight / 3) });
  }, [addedId]);
  // Vạch ngăn giữa các nhóm Unit và vùng, như bảng 2026.
  const newGroup = (i: number) => {
    const a = lines[i - 1], b = lines[i];
    return !!a && !!b && 'p' in a && 'p' in b && (a.p.dept !== b.p.dept || a.p.region !== b.p.region);
  };
  const win = windowRange(view.top / zoom, (view.height + SCROLL_STEP) / zoom, ROW_H, lines.length);
  const wr = weekRange(view.left / zoom + frozenW, (view.width + SCROLL_STEP) / zoom - frozenW, leadW, weekW, shownWeeks.length, SCROLL_STEP);
  const drawnWeeks = shownWeeks.slice(wr.from, wr.to);
  /** Hàng ô của các tuần đang vẽ, kèm một ô trống mỗi bên thay cho các tuần không vẽ. */
  const acrossWeeks = (draw: (w: string) => React.ReactNode, Tag: 'th' | 'td') => (
    <>
      {wr.from > 0 && <Tag key="before" aria-hidden className={Tag === 'th' ? '!bg-steel-dark' : undefined} colSpan={wr.from * cols.length} />}
      {drawnWeeks.map(draw)}
      {wr.to < shownWeeks.length && <Tag key="after" aria-hidden className={Tag === 'th' ? '!bg-steel-dark' : undefined} colSpan={(shownWeeks.length - wr.to) * cols.length} />}
    </>
  );

  const headFilter = (key: string, label: string, center = false) => (
    <span className="flex items-center justify-between gap-0.5">
      <span className={`whitespace-normal leading-tight ${center ? 'flex-1 text-center' : ''}`}>{label}</span>
      <HeaderFilter label={label} options={() => columnOptions(all, active, key)} show={key === 'pic' ? pics.show : undefined} value={filters[key]} onChange={(v) => setFilters((f) => ({ ...f, [key]: v }))} />
    </span>
  );
  const stick = (i: number): React.CSSProperties | undefined => (offsets[i] === null ? undefined : { position: 'sticky', left: offsets[i]! });
  const z = (i: number, level: string) => (offsets[i] === null ? '' : level);
  // Các cột thông tin liền nhau gộp thành một ô cao hai dòng đầu (trừ AP có số tổng riêng); cột cố định và cột cuộn phải tách riêng để cuộn ngang không lệch.
  const leadRuns: { at: number; span: number }[] = [];
  leads.forEach((_, i) => {
    const last = leadRuns[leadRuns.length - 1];
    if (last && leads[i].key !== 'ap' && (offsets[i] === null) === (offsets[i - 1] === null)) last.span += 1;
    else leadRuns.push({ at: i, span: 1 });
  });
  // Chữ đặt giữa phần cố định để cuộn ngang vẫn thấy; không có cột cố định thì đặt ở ô đầu.
  const titleAt = (leadRuns.find((r) => offsets[r.at] !== null) ?? leadRuns[0])?.at;

  const leadCell = (p: FfmPosition, c: Lead, i: number) => {
    const head = (text: string) => <RowHead text={text} name={`${p.site} · ${p.position}`} onDelete={editable ? () => onDelete(p) : undefined} />;
    const cls = `${cell} ${p.id !== undefined && p.id === addedId ? 'bg-tint' : 'bg-white'} ${z(i, 'z-[1]')}`;
    if (c.key === 'pic') {
      const used = () => picChoices(source, pics);
      return <EditCell sheet key="pic" className={cls} style={stick(i)} editable={editable} display={i === 0 ? head(pics.show(p.pic)) : pics.show(p.pic)} initial={pics.show(p.pic)} options={used} onCommit={(raw) => onEdit(p, positionPatch('pic', pics.code(raw)))} />;
    }
    if (c.key !== 'ap') {
      const key = c.key, now = p[key] ?? '';
      const used = () => {
        if (isDropKey(key)) return dropOptions(key, source, p.dept);
        const list = [...new Set(source.map((x) => (x[key] ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
        return key === 'position' ? ffmPositionOptions(list) : list;
      };
      return <EditCell sheet key={key} className={cls} style={stick(i)} editable={editable} display={i === 0 ? head(now) : now} initial={now} options={used} onCommit={(raw) => onEdit(p, positionPatch(key, raw))} />;
    }
    return <EditCell sheet key={c.key} className={cls} style={stick(i)} editable={editable} display={dashZero(String(p.ap ?? 0))} initial={p.ap ? String(p.ap) : ''} onCommit={(raw) => onEdit(p, positionPatch('ap', raw.trim() ? raw : '0'))} />;
  };

  // Actual Begin từ tuần 2 là công thức (bằng Actual End tuần trước); tuần 1 và tuần của năm trước nhập tay.
  const isCounted = (w: string, key: WeekKey) => auto && w !== PREV_YEAR_WEEK && (key === 'ob' || key === 'incoming');
  const isInput = (w: string, c: (typeof WEEKS)[number]) => c.kind === 'input' && !isCounted(w, c.key) && !(c.key === 'actual_begin' && w !== weeks[0] && w !== '1');

  const weekCell = (p: FfmPosition, w: string, c: (typeof WEEKS)[number], first: boolean) => {
    const v = p.weeks[w] ?? {};
    const k = `${w}-${c.key}`;
    const edge = `${weekBg(w)} ${first ? EDGE : ''}`;
    if (c.key === 'transfer') {
      return <td key={k} className={`${cell} ${edge} text-left`} title="Số này lấy từ các ca thuyên chuyển đã ghi trong app">{v.transfer_in || v.transfer_out ? dashZero(signed(netMove(v))) : ''}</td>;
    }
    const commit = (raw: string) => onEdit(p, weekPatch(w, c.key as WeekEditField, raw));
    if (c.key === 'status') return <StatusCell key={k} className={`${cell} ${edge}`} value={textOf(v.status)} editable={editable} onCommit={commit} />;
    if (c.key === 'remark') return <EditCell sheet key={k} className={`${cell} ${edge}`} editable={editable} display={textOf(v.remark)} initial={textOf(v.remark)} onCommit={commit} />;
    const n = nv(v, c.key);
    const counted = isCounted(w, c.key), input = isInput(w, c);
    const text = c.key === 'ffm_ap' || c.key === 'ffm_rq' ? pct(n) : numText(n);
    const cls = `${cell} ${edge} text-left tabular-nums ${c.key === 'ffm_ap' || c.key === 'ffm_rq' ? TONE[ffmTone(n)] : ''}`;
    return input
      ? <EditCell sheet key={k} className={cls} editable={editable} display={dashZero(text)} initial={text} onCommit={commit} />
      : <td key={k} className={cls} title={counted ? (c.key === 'ob' ? 'Tự đếm: hồ sơ Joined có ngày OB trong tuần' : 'Tự đếm: hồ sơ Accepted có ngày OB trong tuần') : undefined}>{dashZero(text)}</td>;
  };

  const totals = (list: FfmPosition[], Tag: 'th' | 'td') => acrossWeeks((w) => cols.map((c, i) => (
    <Tag key={`${w}-${c.key}`} className={`${cell} ${i === 0 ? (Tag === 'th' ? HEAD_EDGE : EDGE) : ''} ${totalTone(list, w, c.key)} text-left tabular-nums`}>{dashZero(totalText(list, w, c.key))}</Tag>
  )), Tag);
  const sumAp = (list: FfmPosition[]) => list.reduce((s, p) => s + p.ap, 0);

  // Giữ lại các dòng đã vẽ khi cuộn dọc hoặc bấm nút trên thanh: chỉ vẽ lại khi số, cột, tuần hoặc quyền sửa đổi. Cần cả tuần đang chọn: hộp hỏi xóa dòng ghi số người của tuần đó.
  const layout = [leads.map((c) => c.key), cols.map((c) => c.key), drawnWeeks, wr.from, shownWeeks.length, offsets].join('|');
  const cache = useMemo(() => new Map<number, React.ReactNode>(), [lines, layout, editable, auto, weeks, week]);
  const drawn = (i: number, draw: () => React.ReactNode) => {
    if (!cache.has(i)) cache.set(i, draw());
    return cache.get(i);
  };
  const headTotals = useMemo(() => totals(rows, 'th'), [rows, layout]);

  const at = week ? weeks.indexOf(week) : -1;
  const check = (key: string, label: string) => (
    <label key={key} className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
      <input type="checkbox" checked={!hidden.includes(key)} onChange={() => toggle(key)} />
      <span>{label}</span>
    </label>
  );

  // Cột thứ c của bảng: cột thông tin, hoặc một cột của một tuần.
  const colAt = (c: number) => (c < leads.length ? null : { w: shownWeeks[Math.floor((c - leads.length) / cols.length)], col: cols[(c - leads.length) % cols.length] });
  const cellText = (r: number, c: number): string => {
    const l = lines[r], at = colAt(c);
    if (!at) {
      const key = leads[c].key;
      if ('total' in l) return key === 'ap' ? String(sumAp(l.list)) : c === 0 ? l.total : '';
      return key === 'pic' ? pics.show(l.p.pic) : key === 'ap' ? String(l.p.ap ?? 0) : l.p[key] ?? '';
    }
    if ('total' in l) return totalText(l.list, at.w, at.col.key);
    const v = l.p.weeks[at.w] ?? {}, key = at.col.key;
    if (key === 'transfer') return v.transfer_in || v.transfer_out ? signed(netMove(v)) : '';
    if (key === 'status' || key === 'remark') return textOf(v[key]);
    return key === 'ffm_ap' || key === 'ffm_rq' ? pct(nv(v, key)) : numText(nv(v, key));
  };
  /** Đổi chữ thành số cần lưu cho một ô. null: ô chỉ xem; chuỗi: chữ không hợp lệ. */
  const cellPatch = (p: FfmPosition, c: number, raw: string): FfmPatch | string | null => {
    const at = colAt(c);
    if (!at) {
      const key = leads[c].key;
      return positionPatch(key, key === 'pic' ? pics.code(raw) : key === 'ap' && !raw.trim() ? '0' : raw);
    }
    if (!isInput(at.w, at.col)) return null;
    if (at.col.key !== 'status' || !raw.trim()) return weekPatch(at.w, at.col.key as WeekEditField, raw);
    const status = STATUS_OPTIONS.find((s) => s.toLowerCase() === raw.trim().toLowerCase());
    return status ? weekPatch(at.w, 'status', status) : 'status';
  };
  const change = (cells: SheetChange[], clear = false) => {
    const byRow = new Map<FfmPosition, FfmPatch[]>();
    let done = 0, locked = 0, wrong = 0;
    for (const { r, c, raw } of cells) {
      const l = lines[r];
      if (!('p' in l)) continue;
      // Phím Delete không xóa tên kho, chức danh, Unit, Region: thiếu các cột này thì mất dấu dòng.
      if (clear && !colAt(c) && ['region', 'dept', 'site', 'position'].includes(leads[c].key)) { locked += 1; continue; }
      if (raw.trim() === cellText(r, c).trim()) continue;
      const patch = cellPatch(l.p, c, raw);
      if (patch === null) locked += 1;
      else if (typeof patch === 'string') wrong += 1;
      else { done += 1; byRow.set(l.p, [...(byRow.get(l.p) ?? []), patch]); }
    }
    if (byRow.size) onEditMany([...byRow].map(([p, edits]) => ({ p, edits })));
    if (wrong) toast(`Đã điền ${done} ô. ${wrong} ô có giá trị không hợp lệ nên giữ số cũ.`, 'error');
    else if (locked) toast(`Đã điền ${done} ô. ${locked} ô chỉ xem hoặc không xóa được nên giữ nguyên.`);
    else if (done > 1) toast(`Đã điền ${done} ô.`);
  };
  const orderKey = useMemo(() => lines.map((l) => ('p' in l ? l.p.id ?? l.no : l.total)).join(','), [lines]);
  const sheet = useSheetSelection({
    box, rows: lines.length, cols: leads.length + shownWeeks.length * cols.length, isRow: (r) => 'p' in lines[r], text: cellText, editable, onChange: change, onUndo,
    lead: leads.length, skipped: wr.from * cols.length,
    left: (c) => (c < leads.length ? leads.slice(0, c).reduce((s, x) => s + x.w, 0)
      : leadW + Math.floor((c - leads.length) / cols.length) * weekW + cols.slice(0, (c - leads.length) % cols.length).reduce((s, x) => s + x.w, 0)),
    width: (c) => (c < leads.length ? leads[c].w : cols[(c - leads.length) % cols.length].w),
    frozen: (c) => c < leads.length && offsets[c] !== null, frozenW, rowH: ROW_H, zoom,
    resetKey: `${orderKey}|${leads.map((c) => c.key)}|${cols.map((c) => c.key)}|${shownWeeks}`,
  });
  const colCount = leads.length + shownWeeks.length * cols.length;
  // Tiêu đề: phần cố định bên trái xanh đậm, phần các tuần bên phải xanh nhạt hơn một bậc, chữ sáng.
  const head = 'px-1.5 py-1 text-left text-xs text-white border-b border-r border-slate-200';

  const tools = (
      <>
        <div className="flex items-center gap-1.5">
          <button type="button" className={BTN.outlineSm} disabled={at <= 0} onClick={() => onWeek(weeks[at - 1])} aria-label="Xem tuần trước">‹ Tuần trước</button>
          <span className="text-xs font-semibold text-slate-700 tabular-nums">Tuần {weekLabel(week)}</span>
          <button type="button" className={BTN.outlineSm} disabled={at < 0 || at >= weeks.length - 1} onClick={() => onWeek(weeks[at + 1])} aria-label="Xem tuần sau">Tuần sau ›</button>
        </div>
        {editable && (
          <button type="button" className={`${BTN.outlineSm} inline-flex items-center gap-1`} onClick={() => setAdding(true)}>
            <Plus className="w-3.5 h-3.5" /><span>Thêm dòng</span>
          </button>
        )}
        {editable && (
          <button type="button" className={`${BTN.outlineSm} inline-flex items-center gap-1`} disabled={!canUndo} onClick={onUndo} title="Hoàn tác lần sửa gần nhất (Ctrl+Z)">
            <Undo2 className="w-3.5 h-3.5" /><span>Hoàn tác</span>
          </button>
        )}
        {saving > 0 && <span role="status" className="text-xs text-slate-600">{`Đang lưu, còn ${saving} dòng…`}</span>}
        <button type="button" className={`${BTN.outlineSm} inline-flex items-center gap-1`} aria-expanded={panel} onClick={() => setPanel(!panel)}>
          <Columns3 className="w-3.5 h-3.5" /><span>Ẩn/hiện cột</span>
        </button>
        {hidden.length > 0 && <button type="button" className={LINK_BTN} onClick={() => setHidden([])}>Hiện tất cả cột</button>}
        <label className="flex items-center gap-1 text-xs text-slate-600" title="Hiện dòng tổng theo Unit và vùng">
          <input type="checkbox" checked={groupTotals} onChange={(e) => setGroupTotals(e.target.checked)} />
          Tổng theo nhóm
        </label>
        {active.length > 0 && (
          <span className="flex items-center gap-2 text-xs text-slate-600">
            <span>{`Đang lọc ${active.length} cột: ${rows.length}/${all.length} vị trí`}</span>
            <button type="button" className={LINK_BTN} onClick={() => setFilters({})}>Bỏ lọc</button>
          </span>
        )}
        <button type="button" onClick={saveView} disabled={!dirty} className={`${dirty ? BTN.primary : BTN.outline} !h-8 !px-2.5 !text-xs`}
          title={dirty ? 'Lưu cột đang hiện và bộ lọc trên máy này' : 'View hiện tại đã được lưu'}>
          {dirty ? <Save className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
          <span>{dirty ? 'Lưu view' : 'Đã lưu view'}</span>
        </button>
        {saveError && <span className="text-xs text-bad">Trình duyệt đang chặn lưu trữ nên chưa lưu được view.</span>}
      </>
  );

  return (
    <div className="space-y-2">
      {adding && <FfmAddRow positions={source} pics={pics} onAdd={onAdd} onClose={() => setAdding(false)} />}
      {bar && createPortal(tools, bar)}
      {panel && (
        <div className={`${CARD} p-3 space-y-3`}>
          {([
            ['Cột thông tin', LEADS.map((c) => [c.key, c.label])],
            ['Cột theo tuần', WEEKS.map((c) => [`w:${c.key}`, c.label])],
            ['Tuần', weeks.map((w) => [`t:${w}`, `W${weekLabel(w)}`])],
          ] as [string, [string, string][]][]).map(([title, items]) => (
            <div key={title}>
              <div className="flex items-center gap-3 mb-1.5">
                <span className="text-xs font-semibold text-brand">{title}</span>
                <button type="button" className={LINK_BTN} onClick={() => setHidden(hidden.filter((k) => !items.some(([key]) => key === k)))}>Chọn hết</button>
                <button type="button" className={LINK_BTN} onClick={() => setHidden([...new Set([...hidden, ...items.map(([key]) => key)])])}>Bỏ hết</button>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">{items.map(([key, label]) => check(key, label))}</div>
            </div>
          ))}
        </div>
      )}
      <div ref={box} {...sheet} className={`${CARD} overflow-auto outline-none`}>
        <table data-sheet className="table-fixed border-separate border-spacing-0" style={{ width: leadW + shownWeeks.length * weekW, zoom }}>
          <colgroup>
            {leads.map((c) => <col key={c.key} style={{ width: c.w }} />)}
            {shownWeeks.map((w) => cols.map((c) => <col key={`${w}-${c.key}`} style={{ width: c.w }} />))}
          </colgroup>
          <thead className="sticky top-0 z-20 [&_th:not([data-lead])]:!border-line-strong">
            <tr style={{ height: ROW_H }}>
              {leadRuns.map((r) => (
                <th key={r.at} data-lead rowSpan={2} colSpan={r.span} style={stick(r.at)} className={`${z(r.at, 'z-30')} !bg-brand text-white text-sm font-bold px-1.5 border-b border-r ${leads[r.at + r.span] && leads[r.at + r.span].key !== 'ap' ? '!border-r-brand' : ''} !text-center whitespace-nowrap overflow-hidden`}>
                  {leads[r.at].key === 'ap' ? dashZero(String(sumAp(rows))) : r.at === titleAt ? 'FULFILLMENT UPDATE' : ''}
                </th>
              ))}
              {acrossWeeks((w) => {
                const range = isoWeekRange(year, Number(w));
                return (
                  <th key={w} colSpan={cols.length} className={`!bg-steel-dark text-white text-xs font-medium px-1.5 !text-left whitespace-nowrap overflow-clip border-b border-r ${HEAD_EDGE}`}>
                    <span className="sticky" style={{ left: frozenW + 6 }}>Week {weekLabel(w)} · From {range.from} To {range.to}</span>
                  </th>
                );
              }, 'th')}
            </tr>
            <tr style={{ height: ROW_H }}>
              {headTotals}
            </tr>
            <tr>
              {leads.map((c, i) => <th key={c.key} data-lead style={stick(i)} className={`${head} !bg-brand font-bold ${z(i, 'z-30')}`}>{headFilter(c.key, c.key === 'ap' ? `AP${year}` : c.label, true)}</th>)}
              {acrossWeeks((w) => cols.map((c, i) => (
                <th key={`${w}-${c.key}`} className={`${head} !bg-steel-dark font-medium ${i === 0 ? HEAD_EDGE : ''}`}>
                  {c.key === 'transfer' ? <span className="leading-tight">{`${c.label} W${weekLabel(w)}`}</span> : headFilter(`${w}|${c.key}`, `${c.label} W${weekLabel(w)}`)}
                </th>
              )), 'th')}
            </tr>
          </thead>
          <tbody>
            {win.before > 0 && <tr style={{ height: win.before }}><td colSpan={colCount} /></tr>}
            {lines.slice(win.from, win.to).map((l, n) => drawn(win.from + n, () => ('p' in l ? (
              <tr key={l.no} data-l={win.from + n} style={{ height: ROW_H }} className={newGroup(win.from + n) ? GROUP_LINE : undefined}>
                {leads.map((c, i) => leadCell(l.p, c, i))}
                {acrossWeeks((w) => cols.map((c, i) => weekCell(l.p, w, c, i === 0)), 'td')}
              </tr>
            ) : (
              <tr key={`t-${l.total}`} data-l={win.from + n} style={{ height: ROW_H }}>
                {leads.map((c, i) => (
                  <td key={c.key} style={stick(i)} title={l.total} className={`${cell} ${z(i, 'z-[1]')} !bg-tint !text-brand font-bold`}>
                    {c.key === 'position' || (i === 0 && !leads.some((x) => x.key === 'position')) ? `Tổng · ${l.total}` : c.key === 'ap' ? dashZero(String(sumAp(l.list))) : ''}
                  </td>
                ))}
                {totals(l.list, 'td')}
              </tr>
            ))))}
            {win.after > 0 && <tr style={{ height: win.after }}><td colSpan={colCount} /></tr>}
          </tbody>
        </table>
        {!rows.length && <div className="px-3 py-6 text-xs text-muted">Không có vị trí nào khớp bộ lọc.</div>}
      </div>
    </div>
  );
}
