// Chuyển từ OLD/src/components/AlertsBell.tsx (M6-3). Giữ giao diện; dữ liệu qua RPC alerts (0017).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { opsService as dataService, type AlertsData } from '../services/opsService.ts';
import { fmtIso } from './TasksView.tsx';
import { rehireService, type RehireNotices } from '../services/rehireService.ts';
import { overviewService, type Nudge } from '../services/overviewService.ts';
import { markStuckSeen, stuckBellUnseen, stuckSeenDay, stuckService, type StuckSummary } from '../services/stuckService.ts';
import { Loading } from './ui.tsx';

/**
 * The bell in the top bar: overdue tasks, tasks due today or tomorrow, candidates who passed round 2 without verified
 * HR information, and offers missing required documents. Refreshed every 5 minutes and whenever it is opened.
 */
/** dark: đặt trên thanh trên cùng màu xanh (tab Tổng quan) thì biểu tượng màu trắng. */
export const AlertsBell: React.FC<{ onOpenCandidate: (id: number) => void; onGoTasks: () => void; onGoRehire?: () => void; onGoStuck?: () => void; dark?: boolean }> = ({ onOpenCandidate, onGoTasks, onGoRehire, onGoStuck, dark = false }) => {
  const [data, setData] = useState<AlertsData | null>(() => dataService.peekAlerts()); // last time's, until the server answers
  // Task 21: Admin – đề xuất không tuyển lại chờ duyệt; TA – đề xuất của mình vừa được duyệt / từ chối (7 ngày)
  const [rehire, setRehire] = useState<RehireNotices | null>(null);
  // Task 28: hồ sơ kẹt – 1 dòng tổng hợp; tính 1 vào số trên chuông tới khi mở chuông trong ngày
  const [stuck, setStuck] = useState<StuckSummary | null>(() => stuckService.peek());
  const [seenDay, setSeenDay] = useState<string | null>(() => stuckSeenDay());
  // 0103: quản lý nhóm / Admin bấm "Nhắc việc" ở Tổng quan; tính vào chuông tới khi bấm vào dòng nhắc
  const [nudges, setNudges] = useState<Nudge[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    rehireService.notices().then(setRehire, () => undefined);
    stuckService.summary().then(setStuck, () => undefined);
    overviewService.myNudges().then(setNudges, () => undefined);
    return dataService.getAlerts().then(setData, () => undefined);
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const c = data?.counts;
  // Số trên chuông chỉ tính công việc quá hạn / sắp đến hạn; hồ sơ cần xử lý nằm ở tab Công việc (chỉ nhắc 1 dòng).
  const rehireN = rehire ? rehire.pending + rehire.reviewed.length : 0;
  const stuckN = stuck?.stuck || 0;
  const stuckUnseen = stuckBellUnseen(stuckN, stuck?.today || '', seenDay);
  const total = (c ? c.overdue + c.due_soon : 0) + rehireN + (stuckUnseen ? 1 : 0) + nudges.length;
  // mở chuông = đã xem dòng kẹt hôm nay
  useEffect(() => {
    if (open && stuck?.today && stuckN > 0 && seenDay !== stuck.today) {
      markStuckSeen(stuck.today);
      setSeenDay(stuck.today);
    }
  }, [open, stuck, stuckN, seenDay]);
  const todo = c ? c.passed_no_hr + c.missing_docs : 0;
  const group = (title: string, n: number, cls: string, body: React.ReactNode) =>
    n > 0 ? (
      <div className="py-1.5 border-t border-slate-100 first:border-t-0">
        <div className={`px-2 text-xs font-bold uppercase tracking-wide ${cls}`}>
          {title} ({n})
        </div>
        {body}
      </div>
    ) : null;

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => { setOpen((o) => !o); if (!open) load(); }} className={`relative p-1.5 rounded-md ${dark ? 'text-white/90 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-100'}`} title="Cảnh báo" aria-label="Cảnh báo">
        <Bell className="w-4 h-4" />
        {total > 0 && <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center" data-no-i18n>{total > 99 ? '99+' : total}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 max-h-[70vh] overflow-y-auto bg-white border border-line rounded-xl shadow-sm shadow-lg z-50 p-1.5 text-xs">
          {!data && <Loading />}
          {data && total === 0 && todo === 0 && stuckN === 0 && <p className="p-3 text-slate-500">Không có cảnh báo nào.</p>}
          {group('Nhắc việc', nudges.length, 'text-red-700', nudges.map((x) => (
            <button key={x.id} type="button" onClick={() => {
              setOpen(false);
              setNudges((cur) => cur.filter((y) => y.id !== x.id));
              overviewService.seen([x.id]).catch(() => undefined);
              if (!x.overdue && x.stuck && onGoStuck) onGoStuck(); else onGoTasks();
            }} className="block w-full text-left px-2 py-1 rounded-sm hover:bg-slate-50">
              <span className="font-medium text-slate-900"><span data-no-i18n>{x.from}</span> <span>nhắc bạn xử lý công việc</span></span>
              <span className="block text-xs text-slate-500"><span>Việc quá hạn</span>: <span data-no-i18n>{x.overdue}</span> · <span>Hồ sơ kẹt</span>: <span data-no-i18n>{x.stuck}</span></span>
            </button>
          )))}
          {stuckN > 0 && group('Hồ sơ kẹt bước', stuckN, 'text-amber-700', (
            <button type="button" onClick={() => { setOpen(false); onGoStuck?.(); }} className="block w-full text-left px-2 py-1 rounded-sm hover:bg-slate-50">
              <span className="font-medium text-slate-900">{stuckN} hồ sơ chờ quá số ngày quy định</span>
              <span className="block text-xs text-slate-500">
                Lâu nhất: <span data-no-i18n>{stuck!.items[0] ? `${stuck!.items[0].full_name || stuck!.items[0].candidate_code} · ${stuck!.items[0].days}` : ''}</span> ngày. Bấm để xem danh sách.
              </span>
            </button>
          ))}
          {rehire && rehire.pending > 0 && group('Không tuyển lại – chờ duyệt', rehire.pending, 'text-red-700', (
            <button type="button" onClick={() => { setOpen(false); onGoRehire?.(); }} className="block w-full text-left px-2 py-1 rounded-sm hover:bg-slate-50">
              <span className="font-medium text-slate-900">{rehire.pending} đề xuất đang chờ Admin duyệt</span>
              <span className="block text-xs text-slate-500">Mở trang Không tuyển lại</span>
            </button>
          ))}
          {rehire && group('Đề xuất không tuyển lại của bạn', rehire.reviewed.length, 'text-slate-700', rehire.reviewed.map((r) => (
            <button key={r.id} type="button" onClick={() => { setOpen(false); if (r.record_id) onOpenCandidate(r.record_id); }} className="block w-full text-left px-2 py-1 rounded-sm hover:bg-slate-50">
              <span className="font-medium text-slate-900" data-no-i18n>{r.full_name}{r.candidate_code ? ` · ${r.candidate_code}` : ''}</span>
              <span className={`block text-xs ${r.status === 'active' ? 'text-red-700' : 'text-slate-500'}`}>
                {r.status === 'active' ? 'Đã duyệt' : 'Bị từ chối'}
                {r.status === 'rejected' && r.review_note ? <span data-no-i18n>{`: ${r.review_note}`}</span> : null}
              </span>
            </button>
          )))}
          {data && (
            <>
              {group('Quá hạn', c!.overdue, 'text-red-700', data.overdue.map((t) => (
                <button key={t.id} type="button" onClick={() => { setOpen(false); if (t.candidate_id) onOpenCandidate(t.candidate_id); else onGoTasks(); }} className="block w-full text-left px-2 py-1 rounded-sm hover:bg-slate-50" data-no-i18n>
                  <span className="font-medium text-slate-900">{t.title}</span>
                  <span className="block text-xs text-red-600">Hạn {fmtIso(t.due)}{t.candidate_code ? ` · ${t.candidate_code}` : ''}</span>
                </button>
              )))}
              {group('Sắp đến hạn', c!.due_soon, 'text-amber-700', data.due_soon.map((t) => (
                <button key={t.id} type="button" onClick={() => { setOpen(false); if (t.candidate_id) onOpenCandidate(t.candidate_id); else onGoTasks(); }} className="block w-full text-left px-2 py-1 rounded-sm hover:bg-slate-50" data-no-i18n>
                  <span className="font-medium text-slate-900">{t.title}</span>
                  <span className="block text-xs text-slate-500">Hạn {fmtIso(t.due)} {t.due_time}{t.candidate_code ? ` · ${t.candidate_code}` : ''}</span>
                </button>
              )))}
              {todo > 0 && (
                <button type="button" onClick={() => { setOpen(false); onGoTasks(); }} className="block w-full text-left px-2 py-2 border-t border-slate-100 first:border-t-0 hover:bg-slate-50" data-no-i18n>
                  <span className="font-medium text-slate-900">{todo} hồ sơ cần xử lý</span>
                  <span className="block text-xs text-slate-500">
                    {c!.missing_docs} Offer thiếu giấy tờ, {c!.passed_no_hr} đạt R2 chưa có thông tin nhân sự. Xem ở tab Công việc.
                  </span>
                </button>
              )}
              {total > 0 && (
                <button type="button" onClick={() => { setOpen(false); onGoTasks(); }} className="block w-full text-center mt-1 py-1.5 text-blue-700 border-t border-slate-100 hover:bg-slate-50">
                  Mở trang Công việc
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
