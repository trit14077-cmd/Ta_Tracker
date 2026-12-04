// Task 37 (phần 5): Chờ duyệt của Admin trên điện thoại – đề xuất Drop-list (dd_review_request) và đề xuất không tuyển lại
// (rehire_review). Cùng RPC và quy tắc với bản máy tính: từ chối không tuyển lại phải ghi lý do; duyệt chọn 12 tháng / vĩnh viễn.
import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, RefreshCw } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { adminService, type DropdownRequestItem } from '../services/adminService.ts';
import { rehireService, type RehireEntry } from '../services/rehireService.ts';
import { EmptyState } from '../components/EmptyState.tsx';
import { TopBar } from './MobileShell.tsx';
import { listLabel, requestTarget, shortDay } from './adminLogic.ts';

const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/** Số mục chờ duyệt (cho số trên thanh dưới). Chỉ Admin. */
export function useApprovalCount(isAdmin: boolean): { count: number; reload: () => void } {
  const [count, setCount] = useState(0);
  const reload = useCallback(() => {
    if (!isAdmin) return;
    Promise.allSettled([adminService.listDropdownRequests(), rehireService.adminList('pending')]).then(([dd, rh]) => {
      const a = dd.status === 'fulfilled' ? dd.value.filter((r) => r.status === 'pending').length : 0;
      const b = rh.status === 'fulfilled' ? rh.value.items.length : 0;
      setCount(a + b);
    });
  }, [isAdmin]);
  useEffect(() => {
    reload();
    const h = window.setInterval(reload, 5 * 60 * 1000);
    return () => window.clearInterval(h);
  }, [reload]);
  return { count, reload };
}

interface Props {
  user: UserProfile;
  onOpenAccount: () => void;
  onOpenCandidate: (id: number) => void;
  onChanged: () => void;
}

export const MobileApprovals: React.FC<Props> = ({ user, onOpenAccount, onOpenCandidate, onChanged }) => {
  const [tab, setTab] = useState<'dd' | 'rehire'>('dd');
  const [dd, setDd] = useState<DropdownRequestItem[] | null>(null);
  const [rh, setRh] = useState<RehireEntry[] | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busyId, setBusyId] = useState('');
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [perm, setPerm] = useState<Record<number, boolean>>({});

  const load = useCallback(async () => {
    setError('');
    const [a, b] = await Promise.allSettled([adminService.listDropdownRequests(), rehireService.adminList('pending')]);
    setDd(a.status === 'fulfilled' ? a.value.filter((r) => r.status === 'pending') : []);
    setRh(b.status === 'fulfilled' ? b.value.items : []);
    if (a.status === 'rejected' || b.status === 'rejected') {
      const e = a.status === 'rejected' ? a.reason : (b as PromiseRejectedResult).reason;
      setError(errMsg(e, 'Không tải được danh sách chờ duyệt.'));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusyId(id);
    setMsg('');
    setError('');
    try {
      await fn();
      setMsg(done);
      onChanged();
      await load();
    } catch (e) {
      setError(errMsg(e, 'Không duyệt được.'));
    } finally {
      setBusyId('');
    }
  };

  const total = (dd?.length || 0) + (rh?.length || 0);
  const loading = dd === null || rh === null;
  return (
    <>
      <TopBar title="Chờ duyệt" sub={loading ? undefined : total > 0 ? `${total} mục cần xử lý` : 'Không có mục nào'} user={user} onOpenAccount={onOpenAccount} />
      <div className="flex flex-col gap-3 p-4">
        <div role="tablist" aria-label="Loại đề xuất" className="grid grid-cols-2 gap-1 rounded-xl bg-[#E2E8F0] p-1">
          {(['dd', 'rehire'] as const).map((k) => {
            const n = k === 'dd' ? dd?.length || 0 : rh?.length || 0;
            const label = k === 'dd' ? 'Drop-list' : 'Không tuyển lại';
            return (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`h-10 rounded-[10px] text-[13px] font-semibold ${tab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
                {n > 0 ? `${label} · ${n}` : label}
              </button>
            );
          })}
        </div>

        {msg && <p role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-[13px] text-green-800">{msg}</p>}
        {error && (
          <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
            <span>{error}</span>
            <button type="button" onClick={load} className="flex h-11 shrink-0 items-center gap-1 px-2 font-semibold"><RefreshCw className="h-4 w-4" />Thử lại</button>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col gap-2" aria-hidden="true">
            {[0, 1, 2].map((i) => <div key={i} className="h-[132px] animate-pulse rounded-[14px] bg-white" />)}
          </div>
        ) : tab === 'dd' ? (
          dd!.length === 0 ? (
            <Empty title="Không có đề xuất Drop-list chờ duyệt." />
          ) : (
            <ul className="flex flex-col gap-2">
              {dd!.map((r) => (
                <li key={r.id} className="rounded-[14px] border border-[#E2E8F0] bg-white p-3.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs text-slate-600">
                    <span className="font-semibold uppercase tracking-wide">{listLabel(r.list_key)}</span>
                    <span data-no-i18n>{[r.requested_by, shortDay(r.created_at)].filter(Boolean).join(' · ')}</span>
                  </div>
                  <p className="mt-1 text-[15px] font-bold" data-no-i18n>{r.proposed_value}</p>
                  <p className="mt-0.5 text-[13px] text-slate-600">{requestTarget(r)}</p>
                  {r.reason && <p className="mt-1 text-[13px] text-slate-700" data-no-i18n>{r.reason}</p>}
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={!!busyId} onClick={() => act(`dd${r.id}`, () => adminService.reviewDropdownRequest(r.id, 'rejected'), 'Đã từ chối đề xuất.')} className="h-11 flex-1 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-slate-700 disabled:opacity-60">Từ chối</button>
                    <button type="button" disabled={!!busyId} onClick={() => act(`dd${r.id}`, () => adminService.reviewDropdownRequest(r.id, 'approved'), 'Đã duyệt, giá trị mới đã có trong Drop-list.')} className="h-11 flex-1 rounded-xl bg-[#2563EB] text-sm font-semibold text-white disabled:opacity-60">Duyệt</button>
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : rh!.length === 0 ? (
          <Empty title="Không có đề xuất không tuyển lại chờ duyệt." />
        ) : (
          <ul className="flex flex-col gap-2">
            {rh!.map((d) => {
              const note = notes[d.id] ?? '';
              return (
                <li key={d.id} className="rounded-[14px] border border-[#E2E8F0] bg-white p-3.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs text-slate-600">
                    <span className="font-semibold text-red-800">{d.reason_group}</span>
                    <span data-no-i18n>{[d.proposed_by, shortDay(d.proposed_at)].filter(Boolean).join(' · ')}</span>
                  </div>
                  {d.record_id ? (
                    <button type="button" onClick={() => onOpenCandidate(d.record_id!)} className="mt-1 block min-h-[28px] text-left text-[15px] font-bold text-[#2563EB]" data-no-i18n>
                      {d.full_name}{d.candidate_code ? ` · ${d.candidate_code}` : ''}
                    </button>
                  ) : (
                    <p className="mt-1 text-[15px] font-bold" data-no-i18n>{d.full_name}{d.candidate_code ? ` · ${d.candidate_code}` : ''}</p>
                  )}
                  {d.note && <p className="mt-0.5 whitespace-pre-wrap text-[13px] text-slate-700" data-no-i18n>{d.note}</p>}
                  <label className="mt-3 block">
                    <span className="sr-only">Ghi chú</span>
                    <input value={note} onChange={(e) => setNotes((n) => ({ ...n, [d.id]: e.target.value }))} placeholder="Ghi chú (bắt buộc khi từ chối)" className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-[15px] focus:outline-none focus:ring-4 focus:ring-[#2563EB]/15" />
                  </label>
                  <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Thời hạn">
                    {([false, true] as const).map((p) => (
                      <button key={String(p)} type="button" role="radio" aria-checked={Boolean(perm[d.id]) === p} onClick={() => setPerm((x) => ({ ...x, [d.id]: p }))} className={`h-9 rounded-full border px-3.5 text-[13px] font-semibold ${Boolean(perm[d.id]) === p ? 'border-[#1A2540] bg-[#1A2540] text-white' : 'border-[#E2E8F0] bg-white text-slate-700'}`}>
                        {p ? 'Vĩnh viễn' : '12 tháng'}
                      </button>
                    ))}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={!!busyId || !note.trim()} onClick={() => act(`rh${d.id}`, () => rehireService.review(d.id, false, note), 'Đã từ chối đề xuất.')} className="h-11 flex-1 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-slate-700 disabled:opacity-50">Từ chối</button>
                    <button type="button" disabled={!!busyId} onClick={() => act(`rh${d.id}`, () => rehireService.review(d.id, true, note, Boolean(perm[d.id])), 'Đã duyệt, hồ sơ vào danh sách không tuyển lại.')} className="h-11 flex-1 rounded-xl bg-red-600 text-sm font-semibold text-white disabled:opacity-60">Duyệt</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-xs text-slate-600">Từ chối đề xuất không tuyển lại cần ghi lý do. Sửa danh sách đầy đủ: Cài đặt → Drop-list trên máy tính.</p>
      </div>
    </>
  );
};

const Empty: React.FC<{ title: string }> = ({ title }) => (
  <div className="rounded-[14px] border border-[#E2E8F0] bg-white">
    <EmptyState icon={ClipboardCheck} title={title} />
  </div>
);
