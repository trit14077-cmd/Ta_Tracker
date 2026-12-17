// Task 37: Trang chủ TA trên điện thoại – 3 số (việc hôm nay, quá hạn, hồ sơ kẹt), danh sách việc hôm nay, hồ sơ kẹt lâu nhất.
// Cùng nguồn dữ liệu với Tổng quan bản máy tính (opsService, stuckService) nên cùng quyền.
import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Check, ChevronRight, ClipboardList, Inbox, RefreshCw } from 'lucide-react';
import { wdService } from '../services/wdService.ts';
import { openRecordCount } from './wdLogic.ts';
import type { UserProfile } from '../services/authService.ts';
import { opsService } from '../services/opsService.ts';
import { stuckService, STUCK_STATE_LABEL, type StuckItem } from '../services/stuckService.ts';
import { localIso } from '../components/overviewCalc.ts';
import { EmptyState } from '../components/EmptyState.tsx';
import { useLang } from '../i18n.tsx';
import { greetingByHour } from '../components/LoginScreen.tsx';
import { buildToday, callName, lateLabel, type TodayItem } from './mobileLogic.ts';
import { MobileHero } from './MobileHero.tsx';

interface Props {
  user: UserProfile;
  onOpenAccount: () => void;
  onOpenCandidate: (id: number) => void;
  onGoCalendar: () => void;
  onGoStuck: () => void;
  /** Phần 4: số đơn ứng tuyển online mới (từ khung) và mở màn Đơn ứng tuyển. */
  newApps: number;
  onGoApplications: () => void;
  /** Bổ sung: mở Theo dõi WD; wdRev đổi khi checklist vừa lưu (đếm lại). */
  onGoFollowWd: () => void;
  wdRev: number;
}

interface Data {
  today: string;
  items: TodayItem[];
  todayCount: number;
  lateCount: number;
  stuckCount: number;
  stuckItems: StuckItem[];
}

export const MobileHome: React.FC<Props> = ({ user, onOpenAccount, onOpenCandidate, onGoCalendar, onGoStuck, newApps, onGoApplications, onGoFollowWd, wdRev }) => {
  const { t } = useLang();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  // Số hồ sơ còn bước WD đang làm (TA chỉ thấy hồ sơ của mình nhờ RLS); lỗi thì ẩn dòng
  const [wdOpen, setWdOpen] = useState(0);
  useEffect(() => {
    let alive = true;
    wdService.openSteps({ currentPeriodOnly: true }).then((l) => alive && setWdOpen(openRecordCount(l))).catch(() => alive && setWdOpen(0));
    return () => {
      alive = false;
    };
  }, [wdRev]);

  const load = useCallback(async () => {
    setError('');
    const today = localIso();
    const [tasksR, calR, stuckR] = await Promise.allSettled([
      opsService.listTasks('mine'),
      opsService.getCalendar(today, today, ''),
      stuckService.summary(),
    ]);
    if (tasksR.status === 'rejected' && calR.status === 'rejected') setError('Không tải được dữ liệu tổng quan.');
    const tasks = tasksR.status === 'fulfilled' ? tasksR.value.tasks : [];
    const events = calR.status === 'fulfilled' ? calR.value.events : [];
    const stuck = stuckR.status === 'fulfilled' ? stuckR.value : null;
    const day = (tasksR.status === 'fulfilled' && tasksR.value.today) || today;
    const built = buildToday(tasks, events, day);
    setData({ today: day, items: built.items, todayCount: built.today, lateCount: built.late, stuckCount: stuck?.stuck || 0, stuckItems: stuck?.items.slice(0, 3) || [] });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markDone = async (it: TodayItem) => {
    if (!it.task_id) return;
    setBusy(it.task_id);
    try {
      await opsService.updateTask(it.task_id, { status: 'done' });
      setData((d) => (d ? { ...d, items: d.items.filter((x) => x.key !== it.key), todayCount: d.todayCount - (it.late ? 0 : 1), lateCount: d.lateCount - (it.late ? 1 : 0) } : d));
    } catch (e) {
      window.alert(e instanceof Error ? e.message : t('Không lưu được công việc.'));
    } finally {
      setBusy(null);
    }
  };

  const name = callName(user.full_name || user.username);
  return (
    <>
      <MobileHero user={user} title={`${t(greetingByHour(new Date()))}${name ? `, ${name}` : ''}`} today={data?.today || localIso()} onOpenAccount={onOpenAccount} />
      <div className="flex flex-col gap-3.5 p-4">
        {error && (
          <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
            <span>{error}</span>
            <button type="button" onClick={load} className="flex h-11 items-center gap-1 px-2 font-semibold"><RefreshCw className="h-4 w-4" />Thử lại</button>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2.5">
          <Kpi value={data?.todayCount} label="Việc hôm nay" />
          <Kpi value={data?.lateCount} label="Quá hạn" color="#B91C1C" />
          <Kpi value={data?.stuckCount} label="Hồ sơ kẹt" color="#C2410C" onClick={onGoStuck} />
        </div>

        {newApps > 0 && (
          <button type="button" onClick={onGoApplications} className="flex min-h-[52px] items-center gap-3 rounded-[14px] border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-left">
            <Inbox className="h-5 w-5 shrink-0 text-[#2563EB]" />
            <span className="min-w-0 flex-1 text-[14px] font-semibold text-slate-900">{`${newApps} đơn ứng tuyển online mới`}</span>
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
          </button>
        )}
        {wdOpen > 0 && (
          <button type="button" onClick={onGoFollowWd} className="flex min-h-[52px] items-center gap-3 rounded-[14px] border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-left">
            <ClipboardList className="h-5 w-5 shrink-0 text-[#0284C7]" />
            <span className="min-w-0 flex-1 text-[14px] font-semibold text-slate-900">{`${wdOpen} hồ sơ còn bước WD đang làm`}</span>
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
          </button>
        )}

        <div className="flex items-center justify-between">
          <h2 className="text-[13px] font-bold tracking-[0.2px]">Việc hôm nay</h2>
          <button type="button" onClick={onGoCalendar} className="h-9 px-1 text-[13px] font-semibold text-[#2563EB]">Xem lịch</button>
        </div>
        {!data ? (
          <Skeleton />
        ) : data.items.length === 0 ? (
          <div className="rounded-[14px] border border-[#E2E8F0] bg-white">
            <EmptyState compact icon={CalendarClock} title="Hôm nay chưa có việc nào." hint="Việc quá hạn và lịch phỏng vấn trong ngày sẽ hiện ở đây." />
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.items.map((it) => (
              <li key={it.key} className="flex items-center gap-3 rounded-[14px] border border-[#E2E8F0] bg-white py-2.5 pl-3.5 pr-2">
                <span className="w-[52px] shrink-0 text-[13px]">
                  {it.late ? <span className="font-bold text-[#B91C1C]">{t(lateLabel(it.when, data.today))}</span> : <span className="font-semibold text-slate-700">{it.when || '—'}</span>}
                </span>
                <button type="button" onClick={() => it.candidate_id && onOpenCandidate(it.candidate_id)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-semibold" data-no-i18n>{it.title}{it.full_name ? ` · ${it.full_name}` : ''}</span>
                  <span className="mt-0.5 block truncate text-[12.5px] text-slate-600">
                    {it.kind === 'interview' ? 'Lịch phỏng vấn' : 'Công việc'}{it.candidate_code ? <span data-no-i18n> · {it.candidate_code}</span> : null}
                  </span>
                </button>
                {it.task_id ? (
                  <button type="button" onClick={() => markDone(it)} disabled={busy === it.task_id} aria-label="Đánh dấu xong" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] disabled:opacity-50">
                    <Check className="h-5 w-5" />
                  </button>
                ) : (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center text-slate-400"><ChevronRight className="h-5 w-5" /></span>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-between">
          <h2 className="text-[13px] font-bold tracking-[0.2px]">Hồ sơ kẹt lâu nhất</h2>
          {!!data?.stuckCount && <button type="button" onClick={onGoStuck} className="h-9 px-1 text-[13px] font-semibold text-[#2563EB]">{`Xem tất cả ${data.stuckCount}`}</button>}
        </div>
        {!data ? (
          <Skeleton />
        ) : data.stuckItems.length === 0 ? (
          <div className="rounded-[14px] border border-[#E2E8F0] bg-white">
            <EmptyState compact title="Không có hồ sơ nào bị kẹt." />
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.stuckItems.map((s) => (
              <li key={s.candidate_id}>
                <button type="button" onClick={() => onOpenCandidate(s.candidate_id)} className="flex w-full items-center gap-3 rounded-[14px] border border-[#E2E8F0] bg-white px-3.5 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold" data-no-i18n>{s.full_name} <span className="font-normal text-slate-500">· {s.candidate_code}</span></span>
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      <span className="inline-flex h-6 items-center rounded-full bg-[#EFF6FF] px-2.5 text-[11.5px] font-semibold text-[#1D4ED8]">{STUCK_STATE_LABEL[s.state]}</span>
                      <span className="inline-flex h-6 items-center rounded-full bg-[#FFF7ED] px-2.5 text-[11.5px] font-semibold text-[#C2410C]">{`Kẹt ${s.days} ngày`}</span>
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
};

const Kpi: React.FC<{ value?: number; label: string; color?: string; onClick?: () => void }> = ({ value, label, color = '#0F172A', onClick }) => {
  const body = (
    <>
      <span className="block text-[22px] font-bold" style={{ color }}>{value ?? '–'}</span>
      <span className="block text-xs text-slate-600">{label}</span>
    </>
  );
  const cls = 'rounded-[14px] border border-[#E2E8F0] bg-white px-3 py-2.5 text-left';
  return onClick ? <button type="button" onClick={onClick} className={cls}>{body}</button> : <div className={cls}>{body}</div>;
};

const Skeleton: React.FC = () => (
  <div className="flex flex-col gap-2" aria-hidden="true">
    {[0, 1].map((i) => <div key={i} className="h-[66px] animate-pulse rounded-[14px] bg-white" />)}
  </div>
);
