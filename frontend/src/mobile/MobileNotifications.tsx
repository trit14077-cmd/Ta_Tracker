// Task 37 (phần 4): Thông báo trên điện thoại. Cùng nguồn với chuông bản máy tính (công việc quá hạn / sắp đến hạn,
// hồ sơ kẹt, đề xuất không tuyển lại, hồ sơ cần xử lý) + đơn ứng tuyển mới. "Đã đọc" lưu trên máy này (localStorage).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { AlertTriangle, BellOff, BellRing, CalendarClock, CheckCircle2, ClipboardList, Inbox, Monitor, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { opsService, type AlertsData } from '../services/opsService.ts';
import { rehireService, type RehireNotices } from '../services/rehireService.ts';
import { markStuckSeen, STUCK_STATE_LABEL, stuckService, type StuckState, type StuckSummary } from '../services/stuckService.ts';
import { applicationsService, type ApplicationItem } from '../services/applicationsService.ts';
import { overviewService, type Nudge } from '../services/overviewService.ts';
import { EmptyState } from '../components/EmptyState.tsx';
import { TopBar } from './MobileShell.tsx';
import { addSeen, buildNotices, unreadCount, type Notice, type NoticeTone } from './noticesLogic.ts';

const SEEN_KEY = 'ta_m_notice_seen';
const readSeen = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
const writeSeen = (v: string[]) => {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(v));
  } catch {
    /* hết chỗ / chế độ riêng tư: chỉ mất trạng thái đã đọc */
  }
};

export interface MobileNoticesState {
  items: Notice[];
  loaded: boolean;
  failed: boolean;
  unread: number;
  newApps: number;
  isRead: (key: string) => boolean;
  markRead: (keys: string[]) => void;
  reload: () => void;
}

/** Tải các nguồn thông báo (5 phút một lần, và khi gọi reload) – dùng ở khung để có số trên thanh dưới. */
export function useMobileNotices(user: UserProfile): MobileNoticesState {
  const [alerts, setAlerts] = useState<AlertsData | null>(() => opsService.peekAlerts());
  const [stuck, setStuck] = useState<StuckSummary | null>(() => stuckService.peek());
  const [rehire, setRehire] = useState<RehireNotices | null>(null);
  const [apps, setApps] = useState<ApplicationItem[] | null>(null);
  const [nudges, setNudges] = useState<Nudge[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [seen, setSeen] = useState<string[]>(readSeen);
  const [now, setNow] = useState(() => new Date());

  const reload = useCallback(() => {
    setNow(new Date());
    Promise.allSettled([
      opsService.getAlerts().then(setAlerts),
      stuckService.summary().then(setStuck),
      rehireService.notices().then(setRehire),
      applicationsService.listApplications('new').then((r) => setApps(r.items)),
      overviewService.myNudges().then(setNudges),
    ]).then((rs) => {
      setLoaded(true);
      setFailed(rs.every((r) => r.status === 'rejected'));
    });
  }, []);
  useEffect(() => {
    reload();
    const h = window.setInterval(reload, 5 * 60 * 1000);
    return () => window.clearInterval(h);
  }, [reload]);

  const items = useMemo(
    () => buildNotices({ now, alerts, stuck, rehire, apps, nudges, isAdmin: user.role === 'admin', stuckLabel: (s) => STUCK_STATE_LABEL[s as StuckState] || s }),
    [now, alerts, stuck, rehire, apps, nudges, user.role],
  );
  const seenSet = useMemo(() => new Set(seen), [seen]);
  const markRead = useCallback(
    (keys: string[]) => {
      setSeen((cur) => {
        const next = addSeen(cur, keys);
        writeSeen(next);
        return next;
      });
      // dòng hồ sơ kẹt: đọc trên điện thoại thì chuông bản máy tính cũng thôi tính
      // lượt nhắc đã đọc: chuông bản máy tính cũng thôi tính
      const seenNudges = keys.filter((k) => k.startsWith('nudge:')).map((k) => Number(k.slice(6)));
      if (seenNudges.length) overviewService.seen(seenNudges).catch(() => undefined);
      if (stuck?.today && keys.some((k) => k.startsWith('stuck:'))) markStuckSeen(stuck.today);
    },
    [stuck],
  );
  return {
    items,
    loaded,
    failed,
    unread: unreadCount(items, seenSet),
    newApps: apps?.length || 0,
    isRead: (k) => seenSet.has(k),
    markRead,
    reload,
  };
}

const TONE: Record<NoticeTone, string> = {
  red: 'bg-red-50 text-red-700',
  amber: 'bg-orange-50 text-orange-700',
  blue: 'bg-blue-50 text-[#2563EB]',
  green: 'bg-green-50 text-green-700',
  slate: 'bg-slate-100 text-slate-600',
};
const iconOf = (n: Notice): LucideIcon => {
  if (n.key.startsWith('stuck:')) return AlertTriangle;
  if (n.key.startsWith('nudge:')) return BellRing;
  if (n.key.startsWith('apps:')) return Inbox;
  if (n.key.startsWith('task:')) return CalendarClock;
  if (n.key.startsWith('rehire-pending:')) return ShieldAlert;
  if (n.key.startsWith('rehire:')) return n.tone === 'green' ? CheckCircle2 : XCircle;
  return ClipboardList;
};

interface Props {
  user: UserProfile;
  notices: MobileNoticesState;
  onOpenAccount: () => void;
  onOpenCandidate: (id: number) => void;
  onGoStuck: () => void;
  onGoApplications: () => void;
  onGoApprovals: () => void;
  onUseDesktop: () => void;
}

export const MobileNotifications: React.FC<Props> = ({ user, notices, onOpenAccount, onOpenCandidate, onGoStuck, onGoApplications, onGoApprovals, onUseDesktop }) => {
  const { items, loaded, failed, unread, isRead, markRead, reload } = notices;
  // Vào màn là tải lại cho mới
  useEffect(() => {
    reload();
  }, [reload]);

  const open = (n: Notice) => {
    markRead([n.key]);
    const a = n.action;
    if (a.kind === 'stuck') onGoStuck();
    else if (a.kind === 'applications') onGoApplications();
    else if (a.kind === 'approvals') onGoApprovals();
    else if (a.kind === 'candidate') onOpenCandidate(a.id);
    else if (a.kind === 'desktop') onUseDesktop();
  };

  return (
    <>
      <TopBar title="Thông báo" sub={unread > 0 ? `${unread} chưa đọc` : 'Đã đọc hết'} user={user} onOpenAccount={onOpenAccount} />
      <div className="flex flex-col gap-3 p-4">
        {failed && (
          <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
            <span>Không tải được thông báo.</span>
            <button type="button" onClick={reload} className="flex h-11 shrink-0 items-center gap-1 px-2 font-semibold"><RefreshCw className="h-4 w-4" />Thử lại</button>
          </div>
        )}
        {unread > 0 && (
          <div className="flex justify-end">
            <button type="button" onClick={() => markRead(items.map((n) => n.key))} className="h-9 px-1 text-[13px] font-semibold text-[#2563EB]">Đọc hết</button>
          </div>
        )}
        {!loaded && items.length === 0 ? (
          <div className="flex flex-col gap-2" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-[72px] animate-pulse rounded-[14px] bg-white" />)}
          </div>
        ) : items.length === 0 ? (
          !failed && (
            <div className="rounded-[14px] border border-[#E2E8F0] bg-white">
              <EmptyState icon={BellOff} title="Không có thông báo nào." hint="Việc quá hạn, hồ sơ kẹt và đơn ứng tuyển mới sẽ hiện ở đây." />
            </div>
          )
        ) : (
          <ul className="overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white">
            {items.map((n) => {
              const Icon = iconOf(n);
              const read = isRead(n.key);
              const clickable = n.action.kind !== 'none';
              const body = (
                <>
                  <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${TONE[n.tone]}`}><Icon className="h-[18px] w-[18px]" /></span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[14px] leading-snug ${read ? 'font-medium text-slate-700' : 'font-bold text-slate-900'}`} data-no-i18n={n.key.startsWith('task:') ? true : undefined}>{n.title}</span>
                    {n.sub && <span className="mt-0.5 block text-xs text-slate-600">{n.sub}</span>}
                    {n.action.kind === 'desktop' && <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#2563EB]"><Monitor className="h-3.5 w-3.5" />Mở bản máy tính</span>}
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1.5">
                    {n.time && <span className="text-[11px] text-slate-500">{n.time}</span>}
                    {!read && <span className="h-2 w-2 rounded-full bg-[#2563EB]" aria-label="Chưa đọc" />}
                  </span>
                </>
              );
              return (
                <li key={n.key} className={`border-t border-[#E2E8F0] first:border-t-0 ${read ? '' : 'bg-[#F5F9FF]'}`}>
                  {clickable ? (
                    <button type="button" onClick={() => open(n)} className="flex w-full items-start gap-3 px-3.5 py-3 text-left active:bg-slate-50">{body}</button>
                  ) : (
                    <div className="flex items-start gap-3 px-3.5 py-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
};
