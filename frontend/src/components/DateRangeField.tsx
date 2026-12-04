// Ô chọn khoảng ngày (giao diện mới, PR2): một ô "nhãn nằm trên viền", bấm mở lịch 2 tháng cạnh nhau,
// bấm ngày đầu rồi ngày cuối, khoảng giữa tô màu; có khoảng nhanh, nút Hủy / Chọn. Giá trị vào/ra dạng DD/MM/YYYY
// như các ô ngày cũ (bộ lọc đã lưu, gọi API không đổi).
import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { formatIsoDateToDisplay, parseDisplayDateToIso } from '../../../shared/validation.ts';
import { addMonths, monthGrid, pickDay, presetRange, rangeTone } from '../../../shared/dateRange.ts';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const PRESETS = [
  ['today', 'Hôm nay'],
  ['last7', '7 ngày qua'],
  ['thisMonth', 'Tháng này'],
  ['lastMonth', 'Tháng trước'],
] as const;

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const toIso = (display: string) => parseDisplayDateToIso(display).iso;

export const DateRangeField: React.FC<{
  label: string;
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  placeholder?: string;
}> = ({ label, from, to, onChange, placeholder = 'Chọn khoảng ngày' }) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ from: '', to: '' });
  const [hover, setHover] = useState('');
  const [view, setView] = useState({ year: 2026, month0: 0 });
  const box = useRef<HTMLDivElement>(null);

  const openPicker = () => {
    const f = toIso(from);
    const t = toIso(to);
    setDraft({ from: f, to: t });
    const anchor = (t || f || todayIso()).split('-').map(Number);
    // Tháng bên phải là tháng của ngày cuối (hoặc hôm nay), bên trái là tháng trước đó.
    setView(addMonths(anchor[0], anchor[1] - 1, -1));
    setHover('');
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const apply = () => {
    const t = draft.to || draft.from;
    onChange(formatIsoDateToDisplay(draft.from), formatIsoDateToDisplay(t));
    setOpen(false);
  };

  const shown = from || to ? `${from || '…'} - ${to || '…'}` : '';
  const draftText = draft.from ? `${formatIsoDateToDisplay(draft.from)} - ${draft.to ? formatIsoDateToDisplay(draft.to) : '…'}` : 'Bấm ngày bắt đầu';
  const right = addMonths(view.year, view.month0, 1);

  const month = (year: number, month0: number, nav: 'prev' | 'next') => (
    <div className="min-w-0">
      <div className="flex items-center justify-between mb-2">
        {nav === 'prev' ? (
          <button type="button" aria-label="Tháng trước" onClick={() => setView(addMonths(view.year, view.month0, -1))} className="p-1 rounded text-[#10205E] hover:bg-slate-100">
            <ChevronLeft className="w-4 h-4" />
          </button>
        ) : <span className="w-6" />}
        <b className="text-sm text-slate-800">{`Tháng ${month0 + 1}/${year}`}</b>
        {nav === 'next' ? (
          <button type="button" aria-label="Tháng sau" onClick={() => setView(addMonths(view.year, view.month0, 1))} className="p-1 rounded text-[#10205E] hover:bg-slate-100">
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : <span className="w-6" />}
      </div>
      <div className="grid grid-cols-7 text-center text-xs">
        {WEEKDAYS.map((w) => <div key={w} className="py-1 font-semibold text-slate-400">{w}</div>)}
        {monthGrid(year, month0).map((c) => {
          if (!c.inMonth) return <div key={c.iso} className="py-1.5 text-slate-300" data-no-i18n>{c.day}</div>;
          const tone = rangeTone(c.iso, draft.from, draft.to, hover);
          const isToday = c.iso === todayIso();
          return (
            <button
              key={c.iso}
              type="button"
              onClick={() => setDraft((d) => pickDay(d, c.iso))}
              onMouseEnter={() => setHover(c.iso)}
              className={`py-1.5 tabular-nums ${tone === 'end' ? 'bg-[#10205E] text-white font-bold rounded-md' : tone === 'in' ? 'bg-[#E8ECF8] text-[#10205E]' : 'text-slate-700 hover:bg-slate-100 rounded-md'} ${isToday && tone !== 'end' ? 'underline underline-offset-2 font-semibold' : ''}`}
              data-no-i18n
            >
              {c.day}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="fl" ref={box}>
      <label>{label}</label>
      <div
        role="button"
        tabIndex={0}
        onClick={() => (open ? setOpen(false) : openPicker())}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (open) setOpen(false);
            else openPicker();
          }
        }}
        className={`flex items-center gap-2 h-10 px-2.5 rounded-lg border bg-white cursor-pointer text-[13px] ${open ? 'border-[#10205E] ring-1 ring-[#10205E]' : 'border-[#D5DBE6]'}`}
      >
        <span className={`flex-1 min-w-0 truncate tabular-nums ${shown ? 'text-slate-800' : 'text-slate-400'}`} data-no-i18n={shown ? true : undefined}>
          {shown || placeholder}
        </span>
        {shown && (
          <button
            type="button"
            aria-label="Xóa khoảng ngày"
            title="Xóa khoảng ngày"
            onClick={(e) => {
              e.stopPropagation();
              onChange('', '');
              setOpen(false);
            }}
            className="p-0.5 rounded text-slate-400 hover:text-slate-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <CalendarDays className="w-4 h-4 shrink-0 text-[#10205E]" />
      </div>

      {open && (
        <div className="absolute z-30 left-0 top-12 w-[min(92vw,580px)] rounded-xl border border-slate-200 bg-white p-4 shadow-xl" onMouseLeave={() => setHover('')}>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {PRESETS.map(([k, text]) => (
              <button key={k} type="button" onClick={() => setDraft(presetRange(k, todayIso()))}
                className="px-2.5 py-1 rounded-full border border-slate-200 text-xs text-slate-700 hover:border-[#10205E] hover:text-[#10205E]">
                {text}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {month(view.year, view.month0, 'prev')}
            {month(right.year, right.month0, 'next')}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2">
            <span className="mr-auto text-xs text-slate-500 tabular-nums">{draftText}</span>
            <button type="button" onClick={() => setOpen(false)} className="h-8 px-3.5 rounded-md border border-slate-200 text-xs font-semibold text-[#10205E] hover:bg-slate-50">
              Hủy
            </button>
            <button type="button" disabled={!draft.from} onClick={apply} className="h-8 px-3.5 rounded-md bg-[#10205E] text-xs font-semibold text-white hover:bg-[#1B2F7A] disabled:opacity-40">
              Chọn
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
