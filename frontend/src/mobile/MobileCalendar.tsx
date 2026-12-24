// Task 37 (phần 3): Lịch phỏng vấn trên điện thoại – dải 7 ngày của tuần (chấm = có lịch), danh sách lịch của ngày chọn.
// Cùng nguồn với tab Lịch bản máy tính (opsService.getCalendar) nên cùng quyền.
import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { opsService, type CalendarEvent } from '../services/opsService.ts';
import { EmptyState } from '../components/EmptyState.tsx';
import { localIso } from '../components/overviewCalc.ts';
import { useLang } from '../i18n.tsx';
import { longDate } from './mobileLogic.ts';
import { addDaysIso, countByDay, dayEvents, KIND_SHORT, mondayIso, weekDays, weekTitle } from './quickAddLogic.ts';
import { TopBar } from './MobileShell.tsx';

interface Props {
  user: UserProfile;
  onOpenAccount: () => void;
  onOpenCandidate: (id: number) => void;
}

const KIND_CLASS: Record<string, string> = {
  r1: 'bg-sky-100 text-sky-900',
  r2: 'bg-indigo-100 text-indigo-900',
  interview: 'bg-violet-100 text-violet-900',
  ob: 'bg-emerald-100 text-emerald-900',
  task: 'bg-amber-100 text-amber-900',
  event: 'bg-slate-100 text-slate-800',
};

export const MobileCalendar: React.FC<Props> = ({ user, onOpenAccount, onOpenCandidate }) => {
  const { lang } = useLang();
  const today = localIso();
  const [day, setDay] = useState(today);
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [error, setError] = useState('');
  const mon = mondayIso(day);

  const load = async (from: string) => {
    setError('');
    setEvents(null);
    try {
      const r = await opsService.getCalendar(from, addDaysIso(from, 6), '');
      setEvents(r.events);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được lịch.');
      setEvents([]);
    }
  };
  useEffect(() => {
    load(mon);
  }, [mon]);

  const days = weekDays(day);
  const counts = useMemo(() => countByDay(events || []), [events]);
  const list = useMemo(() => dayEvents(events || [], day), [events, day]);
  const ddmm = `${day.slice(8, 10)}/${day.slice(5, 7)}`;
  const wd = longDate(day, lang).split(',')[0];

  return (
    <>
      <TopBar title="Lịch phỏng vấn" sub={weekTitle(day)} user={user} onOpenAccount={onOpenAccount} />
      <div className="border-b border-[#E2E8F0] bg-white px-1 py-2">
        <div className="flex items-center">
          <button type="button" onClick={() => setDay(addDaysIso(day, -7))} aria-label="Tuần trước" className="flex h-11 w-8 shrink-0 items-center justify-center text-slate-500"><ChevronLeft className="h-5 w-5" /></button>
          <div className="grid flex-1 grid-cols-7 gap-0.5">
            {days.map((d) => {
              const sel = d.date === day;
              const isToday = d.date === today;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setDay(d.date)}
                  aria-pressed={sel}
                  className={`flex h-14 flex-col items-center justify-center rounded-xl ${sel ? 'bg-[#2563EB] text-white' : isToday ? 'text-[#2563EB]' : 'text-slate-700'}`}
                >
                  <span className={`text-[11px] ${sel ? 'text-blue-100' : 'text-slate-500'}`}>{d.wd}</span>
                  <span className="text-[15px] font-bold">{d.day}</span>
                  <span className={`mt-0.5 h-1 w-1 rounded-full ${counts[d.date] ? (sel ? 'bg-white' : 'bg-[#2563EB]') : 'bg-transparent'}`} />
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => setDay(addDaysIso(day, 7))} aria-label="Tuần sau" className="flex h-11 w-8 shrink-0 items-center justify-center text-slate-500"><ChevronRight className="h-5 w-5" /></button>
        </div>
        {day !== today && (
          <div className="text-center">
            <button type="button" onClick={() => setDay(today)} className="h-8 px-3 text-[13px] font-semibold text-[#2563EB]">Về hôm nay</button>
          </div>
        )}
      </div>

      <div className="p-4">
        <h2 className="mb-2 text-[13px] font-bold">
          {wd}, <span data-no-i18n>{ddmm}</span>{events ? <span data-no-i18n>{` · ${list.length} `}</span> : null}{events ? 'lịch' : null}
        </h2>
        {error && (
          <div role="alert" className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
            <span>{error}</span>
            <button type="button" onClick={() => load(mon)} className="flex h-11 shrink-0 items-center gap-1 px-2 font-semibold"><RefreshCw className="h-4 w-4" />Thử lại</button>
          </div>
        )}
        {!events ? (
          <div className="flex flex-col gap-2" aria-hidden="true">{[0, 1, 2].map((i) => <div key={i} className="h-[64px] animate-pulse rounded-[14px] bg-white" />)}</div>
        ) : list.length === 0 ? (
          !error && <div className="rounded-[14px] border border-[#E2E8F0] bg-white"><EmptyState compact icon={CalendarClock} title="Ngày này chưa có lịch." /></div>
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => e.candidate_id && onOpenCandidate(e.candidate_id)}
                  disabled={!e.candidate_id}
                  className={`flex w-full items-center gap-3 rounded-[14px] border border-[#E2E8F0] bg-white px-3.5 py-3 text-left ${e.done ? 'opacity-60' : ''}`}
                >
                  <span className="w-11 shrink-0 text-[13px] font-semibold" data-no-i18n>{(e.time || '').slice(0, 5) || '—'}</span>
                  <span className={`inline-flex h-6 shrink-0 items-center rounded-full px-2 text-[11.5px] font-bold ${KIND_CLASS[e.kind] || KIND_CLASS.event}`}>{KIND_SHORT[e.kind] || e.kind}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold" data-no-i18n>{e.full_name || e.title}</span>
                    <span className="block truncate text-[12.5px] text-slate-600" data-no-i18n>{[e.position, e.site, e.kind === 'task' && e.full_name ? e.title : '', e.pic].filter(Boolean).join(' · ')}</span>
                  </span>
                  {e.candidate_id ? <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-slate-300" /> : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
};
