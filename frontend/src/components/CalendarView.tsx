// Chuyển từ OLD/src/components/CalendarView.tsx (M6-1). Giữ giao diện; dữ liệu qua opsService (RPC 0015 + bảng qua PostgREST, RLS).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Download, Plus, Trash2 } from 'lucide-react';
import { opsService as dataService, type CalendarEvent } from '../services/opsService.ts';
import type { DropdownDataResponse } from '../services/candidateService.ts';
import type { UserProfile } from '../services/authService.ts';
import { EVENT_TYPES, addDays } from '../../../shared/opsRules.ts';
import { calendarFileName, calendarSheet, clipboardTable, filterCalendar, reportSheet, resultGroup, showPhone, sitePeople, siteReport, sortCalendar, type ResultGroup } from '../../../shared/calendarReport.ts';
import { formatIsoDateToDisplay, parseDisplayDateToIso, sanitizeCellForSpreadsheet } from '../../../shared/validation.ts';
import { copyEmailHtml } from '../../../shared/emailTemplates.ts';
import { staffKind } from '../lib/navTabs.ts';
import { downloadXlsx } from '../services/xlsxDownload.ts';
import { CalendarSiteReport } from './CalendarSiteReport.tsx';
import { DateRangeField } from './DateRangeField.tsx';

import { BTN, SEG, segBtn, ICON_BTN_DANGER, LINK_BTN, ICON_BTN, CARD, H, Banner } from './ui.tsx';
import { confirmDialog } from './overlay.tsx';
type Mode = 'month' | 'week' | 'day' | 'agenda';
/** Lựa chọn trong ô lọc loại lịch: chỉ phỏng vấn, bỏ buổi hủy, hiện bảng gọn 6 cột để gửi kho (trước là tab Báo kho). */
const FOR_SITE = 'report';
type Kind = CalendarEvent['kind'];
const LIST_PAGE = 200;
const MODES: { key: Mode; label: string }[] = [
  { key: 'day', label: 'Ngày' },
  { key: 'week', label: 'Tuần' },
  { key: 'month', label: 'Tháng' },
  { key: 'agenda', label: 'Danh sách' },
];
const KIND: Record<Kind, { label: string; short: string; cls: string }> = {
  r1: { label: 'Phỏng vấn R1', short: 'R1', cls: 'bg-sky-100 text-sky-900 border-sky-200' },
  r2: { label: 'Phỏng vấn R2', short: 'R2', cls: 'bg-indigo-100 text-indigo-900 border-indigo-200' },
  interview: { label: 'Phỏng vấn khác', short: 'PV', cls: 'bg-violet-100 text-violet-900 border-violet-200' },
  ob: { label: 'Onboard', short: 'OB', cls: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
  task: { label: 'Công việc', short: 'Việc', cls: 'bg-amber-100 text-amber-900 border-amber-200' },
  event: { label: 'Sự kiện', short: 'SK', cls: 'bg-slate-100 text-slate-800 border-slate-300' },
};
const KIND_ORDER: Kind[] = ['r1', 'r2', 'interview', 'ob', 'task', 'event'];
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const RESULT: { key: ResultGroup; label: string; cls: string }[] = [
  { key: 'pass', label: 'Đạt', cls: 'bg-emerald-600 text-white' },
  { key: 'fail', label: 'Rớt / hủy', cls: 'bg-red-600 text-white' },
  { key: 'wait', label: 'Chờ', cls: 'bg-amber-500 text-white' },
];
const statusCls = (e: CalendarEvent) => RESULT.find((r) => r.key === resultGroup(e))?.cls || '';

const localToday = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const weekday = (iso: string) => (new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7; // Monday = 0
const mondayOf = (iso: string) => addDays(iso, -weekday(iso));
const fmt = (iso: string) => iso.split('-').reverse().join('/');

function rangeOf(mode: Mode, anchor: string): [string, string] {
  if (mode === 'day') return [anchor, anchor];
  if (mode === 'week') return [mondayOf(anchor), addDays(mondayOf(anchor), 6)];
  if (mode === 'agenda') return [anchor, addDays(anchor, 30)];
  const first = anchor.slice(0, 8) + '01';
  const [y, m] = first.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return [mondayOf(first), addDays(mondayOf(last), 6)];
}
function step(mode: Mode, anchor: string, dir: number): string {
  if (mode === 'day') return addDays(anchor, dir);
  if (mode === 'week') return addDays(anchor, 7 * dir);
  if (mode === 'agenda') return addDays(anchor, 30 * dir);
  const [y, m] = anchor.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + dir, 1)).toISOString().slice(0, 10);
}

/**
 * Internal calendar. The interview dates and times come from the candidate profiles (R1_Date / R1_Time,
 * R2_Date / R2_Time) and the OB date, with the result; plus interviews added in "Lịch sử phỏng vấn", tasks and own
 * events. With thousands of interviews a month, the month view shows counts per type and the day view groups by time.
 * Admin can narrow it to one TA. Not connected to Outlook or Google Calendar.
 */
export const CalendarView: React.FC<{ user: UserProfile; dropdowns: DropdownDataResponse; onOpenCandidate: (id: number) => void }> = ({ user, dropdowns, onOpenCandidate }) => {
  const today = localToday();
  const [mode, setMode] = useState<Mode>('month');
  const [anchor, setAnchor] = useState(today);
  const [pic, setPic] = useState('');
  const [site, setSite] = useState('');
  // Khoảng ngày tự chọn (ISO): dùng cho Danh sách; đổi sang Ngày / Tuần / Tháng thì bỏ
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [listMax, setListMax] = useState(LIST_PAGE);
  const [copied, setCopied] = useState(false);
  // Lọc theo loại và kết quả; chưa chọn gì = hiện tất cả
  const [kind, setKind] = useState('');
  const [result, setResult] = useState('');
  const [exporting, setExporting] = useState(false);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  // People (distinct candidates) with something on the calendar in the range, per TA: shown in the TA picker.
  const [people, setPeople] = useState<{ perPic: Record<string, number>; total: number }>({ perPic: {}, total: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ title: '', type: 'Họp', date: today, time: '', end_time: '', note: '' });
  const [formErr, setFormErr] = useState('');
  const [from, to] = useMemo(() => (range ? [range.from, range.to] : rangeOf(mode, anchor)), [range, mode, anchor]);
  const seq = useRef(0); // đổi ngày nhanh: chỉ nhận kết quả của lần tải mới nhất

  const load = useCallback(async () => {
    const n = ++seq.current;
    setLoading(true);
    try {
      const r = await dataService.getCalendar(from, to, pic);
      if (n !== seq.current) return;
      setEvents(r.events);
      setPeople({ perPic: r.people_per_pic || {}, total: r.people_total || 0 });
      setError(r.truncated ? 'Có quá nhiều lịch trong khoảng này, chỉ hiện 2.000 mục đầu. Hãy lọc theo TA hoặc xem theo tuần.' : '');
    } catch (e) {
      if (n !== seq.current) return;
      setEvents([]);
      setError(e instanceof Error ? e.message : 'Không tải được lịch.');
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, [from, to, pic]);
  useEffect(() => {
    load();
  }, [load]);

  const forSite = kind === FOR_SITE;
  const sites = useMemo(() => {
    // Phỏng vấn gửi kho: số cạnh tên kho khớp tổng trong bảng (chỉ phỏng vấn, bỏ buổi hủy)
    const list = sitePeople(forSite ? siteReport(events).rows : events);
    return site && !list.some((s) => s.site === site) ? [{ site, people: 0 }, ...list] : list;
  }, [events, site, forSite]);
  const inSite = useMemo(() => (site ? events.filter((e) => e.site === site) : events), [events, site]);
  const inKind = useMemo(() => (forSite ? siteReport(inSite).rows : filterCalendar(inSite, kind, '')), [inSite, kind, forSite]);
  const shown = useMemo(() => filterCalendar(inKind, '', result), [inKind, result]);
  const inResult = useMemo(() => filterCalendar(inSite, '', result), [inSite, result]);
  const siteCount = useMemo(() => siteReport(inResult).rows.length, [inResult]);
  const byDay = useMemo(() => {
    const m: Record<string, CalendarEvent[]> = {};
    shown.forEach((e) => (m[e.date] = m[e.date] || []).push(e));
    return m;
  }, [shown]);
  // Số cạnh mỗi lựa chọn tính theo bộ lọc của nhóm kia, để chọn vào thấy đúng chừng đó mục
  const kindCounts = useMemo(() => {
    const m: Partial<Record<Kind, number>> = {};
    inResult.forEach((e) => (m[e.kind] = (m[e.kind] || 0) + 1));
    return m;
  }, [inResult]);
  const resultCounts = useMemo(() => {
    const m: Partial<Record<ResultGroup, number>> = {};
    inKind.forEach((e) => {
      const g = resultGroup(e);
      if (g) m[g] = (m[g] || 0) + 1;
    });
    return m;
  }, [inKind]);

  const pickRange = (f: string, t: string) => {
    const a = parseDisplayDateToIso(f).iso;
    const b = parseDisplayDateToIso(t).iso;
    if (!a || !b) return setRange(null);
    setRange({ from: a, to: b });
    setAnchor(a);
    setListMax(LIST_PAGE);
    setMode('agenda');
  };
  const pickMode = (m: Mode) => {
    if (m !== 'agenda') setRange(null);
    setListMax(LIST_PAGE);
    setMode(m);
  };
  const move = (dir: number) => {
    if (!range) return setAnchor(step(mode, anchor, dir));
    const days = Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86400000) + 1;
    const next = { from: addDays(range.from, dir * days), to: addDays(range.to, dir * days) };
    setRange(next);
    setAnchor(next.from);
  };

  const openDay = (d: string) => {
    setRange(null);
    setAnchor(d);
    setMode('day');
  };

  const removeButton = (e: CalendarEvent) =>
    e.kind === 'event' && (user.role === 'admin' || e.owner === user.username) ? (
      <button type="button" className={`${ICON_BTN_DANGER} !h-6 !w-6 opacity-0 focus-visible:opacity-100 group-hover:opacity-100`} title="Xóa sự kiện" onClick={async () => (await confirmDialog(`Xóa sự kiện "${e.title}"?`)) && dataService.deleteEvent(Number(e.id.slice(3))).then(load, (err) => setError(err instanceof Error ? err.message : 'Không xóa được.'))}>
        <Trash2 className="w-3 h-3" />
      </button>
    ) : null;

  /** Thẻ trong cột tuần: cột hẹp nên tên, vị trí, kho xuống dòng riêng. */
  const item = (e: CalendarEvent) => {
    const k = KIND[e.kind];
    return (
      <div key={e.id} className={`group flex flex-wrap items-center gap-1.5 border rounded-sm px-1.5 py-1 text-xs ${k.cls}`} title={[e.full_name, e.position, e.site, e.note || k.label].filter(Boolean).join(' · ')}>
        <span className="text-xs font-bold opacity-70 w-7 shrink-0">{k.short}</span>
        <button type="button" className="order-last w-full text-left break-words" onClick={() => e.candidate_id && onOpenCandidate(e.candidate_id)} data-no-i18n>
          {e.candidate_id ? <strong>{e.full_name || '—'}</strong> : <strong>{e.title}</strong>}
          {e.position && <span> · {e.position}</span>}
          {e.site && <span className="font-semibold"> · {e.site}</span>}
          {user.role === 'admin' && e.pic && <span className="opacity-70"> · {e.pic}</span>}
          {e.kind === 'task' && e.candidate_id ? <span className="opacity-70"> · {e.title}</span> : null}
        </button>
        {e.status && <span className={`px-1.5 rounded-sm text-xs font-semibold ${statusCls(e)}`} data-no-i18n>{e.status}</span>}
        {removeButton(e)}
      </div>
    );
  };

  /** Small coloured counters per type, used in the month and week views. */
  const counters = (list: CalendarEvent[]) => {
    const m: Partial<Record<Kind, number>> = {};
    list.forEach((e) => (m[e.kind] = (m[e.kind] || 0) + 1));
    return (
      <div className="flex flex-wrap gap-0.5 min-w-0">
        {KIND_ORDER.filter((k) => m[k]).map((k) => (
          <span key={k} className={`px-1 rounded-sm border text-xs font-semibold ${KIND[k].cls}`} data-no-i18n>
            {KIND[k].short} {m[k]}
          </span>
        ))}
      </div>
    );
  };

  /** Ngày / Danh sách: cột theo sheet của TA (họ tên, miền, phòng ban, kho, vị trí, ngày), rồi giờ, SĐT, loại, TA, kết quả. Chưa có giờ ở cuối ngày. */
  const table = (list: CalendarEvent[], max = Infinity) => {
    const cell = 'border border-slate-300 px-2.5 py-1.5';
    const admin = user.role === 'admin';
    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1200px] table-fixed border-collapse text-sm text-center text-slate-900">
          <thead>
            <tr className="bg-brand text-white">
              <th className={`${cell} w-[14%]`}>Họ tên</th>
              <th className={`${cell} w-[8%]`}>Miền</th>
              <th className={`${cell} w-[10%]`}>Phòng ban</th>
              <th className={`${cell} w-[12%]`}>Kho</th>
              <th className={cell}>Vị trí</th>
              <th className={`${cell} w-[8%]`}>Ngày</th>
              <th className={`${cell} w-[5%]`}>Giờ</th>
              <th className={`${cell} w-[9%]`}>SĐT</th>
              <th className={`${cell} w-[5%]`}>Loại</th>
              {admin && <th className={`${cell} w-[8%]`}>TA</th>}
              <th className={`${cell} w-[7%]`}>Kết quả</th>
            </tr>
          </thead>
          <tbody data-no-i18n>
            {sortCalendar(list).slice(0, max).map((e) => (
              <tr key={e.id} className="group hover:bg-slate-50" title={e.note || KIND[e.kind].label}>
                <td className={`${cell} font-semibold`}>
                  {e.candidate_id ? (
                    <button type="button" className={LINK_BTN} onClick={() => onOpenCandidate(e.candidate_id)}>{e.full_name || '—'}</button>
                  ) : (
                    <span>{e.title} {removeButton(e)}</span>
                  )}
                  {e.kind === 'task' && e.candidate_id ? <span className="block text-xs font-normal text-slate-500">{e.title}</span> : null}
                </td>
                <td className={cell}>{e.region}</td>
                <td className={cell}>{e.dept}</td>
                <td className={cell}>{e.site}</td>
                <td className={cell}>{e.position}</td>
                <td className={cell}>
                  {mode === 'agenda' ? <button type="button" className={LINK_BTN} onClick={() => openDay(e.date)}>{fmt(e.date)}</button> : fmt(e.date)}
                </td>
                <td className={cell}>{e.time || '—'}</td>
                <td className={cell}>{showPhone(e.phone)}</td>
                <td className={cell}><span className={`px-1.5 rounded-sm border text-xs font-semibold ${KIND[e.kind].cls}`}>{KIND[e.kind].short}</span></td>
                {admin && <td className={`${cell} break-words`}>{e.pic}</td>}
                <td className={cell}>{e.status && <span className={`px-1.5 rounded-sm text-xs font-semibold ${statusCls(e)}`}>{e.status}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  // Tải đúng những gì đang xem; lưới Tháng có vài ngày của tháng kề thì bỏ ra
  const exportEvents = useMemo(
    () => (mode === 'month' ? shown.filter((e) => e.date.slice(0, 7) === anchor.slice(0, 7)) : shown),
    [mode, shown, anchor],
  );
  const exportRows = () =>
    (forSite ? reportSheet(exportEvents) : calendarSheet(exportEvents, (k) => KIND[k as Kind].label)).map((r) => r.map((v) => String(sanitizeCellForSpreadsheet(v))));
  // Không kèm dòng tiêu đề, để dán nối vào sheet đang có
  const copyRows = async () => {
    if (!(await copyEmailHtml(clipboardTable(exportRows().slice(1))))) return setError('Trình duyệt không cho copy. Hãy dùng Xuất Excel.');
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  const exportExcel = async () => {
    setExporting(true);
    try {
      const when = mode === 'month' ? anchor.slice(0, 7) : from === to ? from : `${from}_${to}`;
      await downloadXlsx(calendarFileName([forSite ? 'Phong_van' : 'Lich', site, when]), exportRows(), forSite ? 'Phong_van' : 'Lich', forSite ? [26, 13, 38, 24, 12, 8] : [26, 13, 18, 24, 38, 12, 8, 13, 16, 16, 12, 30]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được file Excel.');
    } finally {
      setExporting(false);
    }
  };

  const addEvent = async () => {
    setFormErr('');
    try {
      await dataService.createEvent(form);
      setForm({ ...form, title: '', time: '', end_time: '', note: '' });
      load();
    } catch (e) {
      setFormErr(e instanceof Error ? e.message : 'Không thêm được sự kiện.');
    }
  };

  const title = mode === 'month' ? `Tháng ${anchor.slice(5, 7)}/${anchor.slice(0, 4)}` : from === to ? `${WEEKDAYS[weekday(anchor)]} ${fmt(anchor)}` : `${fmt(from)} – ${fmt(to)}`;
  const input = 'h-9 px-2.5 text-sm border border-line-strong rounded-lg bg-white';
  const pics = (dropdowns.lists['pic'] || []).filter((o) => o.active).map((o) => o.value);

  return (
    <div className="space-y-3">
      <div data-tour="cal-toolbar" className={`${CARD} p-3 flex flex-wrap items-center gap-2`}>
        <button type="button" onClick={() => move(-1)} className={ICON_BTN} aria-label="Trước"><ChevronLeft className="w-4 h-4" /></button>
        <button type="button" onClick={() => { setRange(null); setAnchor(today); }} className={BTN.outline}>Hôm nay</button>
        <button type="button" onClick={() => move(1)} className={ICON_BTN} aria-label="Sau"><ChevronRight className="w-4 h-4" /></button>
        <span className="text-base font-bold text-brand ml-1" data-no-i18n>{title}</span>
        {loading && <span className="text-xs text-slate-500">Đang tải...</span>}
        <div className="w-64">
          <DateRangeField label="Khoảng ngày" from={range ? formatIsoDateToDisplay(range.from) : ''} to={range ? formatIsoDateToDisplay(range.to) : ''} onChange={pickRange} />
        </div>
        {user.role === 'admin' && (
          <select value={pic} onChange={(e) => setPic(e.target.value)} className={`${input} ml-2`} title="Lọc theo TA">
            <option value="">Tất cả TA ({people.total} người)</option>
            {pics.map((p) => (
              <option key={p} value={p}>
                {p} ({people.perPic[p] || 0})
              </option>
            ))}
          </select>
        )}
        <select value={site} onChange={(e) => setSite(e.target.value)} className={`${input} max-w-[260px]`} title="Lọc theo kho" aria-label="Lọc theo kho">
          <option value="">Tất cả kho</option>
          {sites.map((s) => (
            <option key={s.site} value={s.site} data-no-i18n>{s.site} ({s.people})</option>
          ))}
        </select>
        <div data-tour="cal-kinds" className="flex flex-wrap items-center gap-2">
          <select value={kind} onChange={(e) => { setKind(e.target.value); if (e.target.value === FOR_SITE && mode === 'month') setMode('day'); }} className={input} title="Lọc theo loại lịch" aria-label="Lọc theo loại lịch">
            <option value="">Tất cả loại</option>
            {KIND_ORDER.map((k) => <option key={k} value={k}>{KIND[k].label} ({kindCounts[k] || 0})</option>)}
            <option value={FOR_SITE}>{'Phỏng vấn gửi kho'} ({siteCount})</option>
          </select>
          <select value={result} onChange={(e) => setResult(e.target.value)} className={input} title="Lọc theo kết quả" aria-label="Lọc theo kết quả">
            <option value="">Tất cả kết quả</option>
            {RESULT.map((r) => <option key={r.key} value={r.key}>{r.label} ({resultCounts[r.key] || 0})</option>)}
          </select>
        </div>
        {(range || site || pic || kind || result) && (
          <button type="button" onClick={() => { setRange(null); setSite(''); setPic(''); setKind(''); setResult(''); }} className="px-1 text-sm text-blue-700 underline">Bỏ lọc</button>
        )}
        {staffKind(user) !== 'intern' && (
          <button type="button" onClick={() => void copyRows()} disabled={loading || !exportEvents.length} className={BTN.outline} title="Copy các dòng đang xem, dán thẳng vào Google Sheets hoặc Excel">
            <Copy className="w-4 h-4" /> <span>{copied ? 'Đã copy' : 'Copy dán Sheet'}</span>
          </button>
        )}
        {staffKind(user) !== 'intern' && (
          <button type="button" onClick={() => void exportExcel()} disabled={loading || exporting || !exportEvents.length} className={BTN.excel} title="Tải lịch đang xem về Excel">
            <Download className="w-4 h-4" /> <span>{exporting ? 'Đang xuất...' : 'Xuất Excel'}</span>
          </button>
        )}
        <div data-tour="cal-modes" className={`ml-auto ${SEG}`}>
          {MODES.map((m) => (
            <button key={m.key} type="button" onClick={() => pickMode(m.key)} className={segBtn(mode === m.key)}>{m.label}</button>
          ))}
        </div>
      </div>

      {error && <Banner tone="error" action={<button type="button" className={LINK_BTN} onClick={() => void load()}>Thử lại</button>}>{error}</Banner>}

      {forSite && mode !== 'month' && (
        <CalendarSiteReport events={inResult} site={site} from={from} to={to} loading={loading} failed={!!error} />
      )}

      {mode === 'month' && (
        <div className={`${CARD} overflow-hidden`}>
          <div className="grid grid-cols-7 bg-slate-50 text-xs font-semibold text-slate-600">
            {WEEKDAYS.map((d) => <div key={d} className="px-1 sm:px-2 py-1.5 text-center sm:text-left">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1 }, (_, i) => addDays(from, i)).map((d) => {
              const list = byDay[d] || [];
              const other = d.slice(0, 7) !== anchor.slice(0, 7);
              return (
                <button key={d} type="button" onClick={() => openDay(d)} className={`min-h-[84px] min-w-0 flex flex-col items-start justify-start text-left border-t border-l border-slate-100 p-0.5 sm:p-1 hover:bg-blue-50/40 ${other ? 'bg-slate-50/60' : ''}`} title="Bấm để xem lịch trong ngày">
                  <span className={`inline-block text-xs font-semibold mb-0.5 ${d === today ? 'bg-brand text-white rounded-full px-1.5' : other ? 'text-slate-300' : 'text-slate-600'}`} data-no-i18n>{Number(d.slice(8))}</span>
                  {list.length > 0 && <div className="hidden sm:block text-xs text-slate-500 mb-0.5" data-no-i18n>{list.length} lịch</div>}
                  {counters(list)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {mode === 'week' && !forSite && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
          {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d, i) => {
            const list = (byDay[d] || []).slice().sort((a, b) => ((a.time || '99') < (b.time || '99') ? -1 : 1));
            return (
              <div key={d} className={`bg-white border rounded-lg p-2 min-h-[160px] ${d === today ? 'border-blue-400' : 'border-slate-200'}`}>
                <button type="button" onClick={() => openDay(d)} className="text-xs font-semibold text-slate-600 mb-1 hover:text-blue-700" data-no-i18n>{WEEKDAYS[i]} {fmt(d).slice(0, 5)} · {list.length}</button>
                {counters(list)}
                <div className="space-y-1 mt-1">{list.slice(0, 6).map((e) => item(e))}</div>
                {list.length > 6 && <button type="button" onClick={() => openDay(d)} className={`${LINK_BTN} mt-1 text-xs`} data-no-i18n>Xem cả {list.length} lịch</button>}
              </div>
            );
          })}
        </div>
      )}

      {mode === 'day' && !forSite && <div className={`${CARD} p-3`}>{byDay[anchor]?.length ? table(byDay[anchor]) : <p className="text-xs text-slate-500">Không có lịch.</p>}</div>}

      {mode === 'agenda' && !forSite && (
        <div className={`${CARD} p-3 space-y-2`}>
          {shown.length === 0 ? (
            <p className="text-xs text-slate-500">Không có lịch trong khoảng này.</p>
          ) : (
            <>
              {counters(shown)}
              {table(shown, listMax)}
              {shown.length > listMax && <button type="button" onClick={() => setListMax(Infinity)} className={`${LINK_BTN} text-xs`} data-no-i18n>Xem cả {shown.length} lịch</button>}
            </>
          )}
        </div>
      )}

      <div data-tour="cal-form" className={`${CARD} p-3`}>
        <h3 className={`${H.card} mb-2`}>Thêm sự kiện</h3>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Tiêu đề" className={`${input} md:col-span-2`} data-no-i18n />
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className={input}>
            {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={input} />
          <input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} className={input} title="Bắt đầu" />
          <input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} className={input} title="Kết thúc" />
          <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Ghi chú" className={`${input} col-span-2 md:col-span-5`} data-no-i18n />
          <button type="button" disabled={!form.title.trim() || !form.date} onClick={addEvent} className={BTN.primarySm}>
            <Plus className="w-3.5 h-3.5" /> Thêm
          </button>
        </div>
        {formErr && <p className="text-xs text-red-700 mt-1">{formErr}</p>}
        <p className="text-xs text-slate-500 mt-2">
          Ngày và giờ phỏng vấn R1, R2 lấy từ hồ sơ ứng viên (R1_Date / R1_Time, R2_Date / R2_Time), ngày Onboard lấy từ OB Date. Bấm vào tên để mở hồ sơ. Lịch nội bộ, chưa nối Outlook hay Google Calendar.
        </p>
      </div>
    </div>
  );
};
