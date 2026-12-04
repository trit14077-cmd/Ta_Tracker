// Task 37 (phần 2): màn Tìm ứng viên trên điện thoại – ô tìm (mã, tên, SĐT), lọc nhanh, thẻ hồ sơ có nút gọi.
// Cùng RPC list_candidates với bảng ứng viên bản máy tính nên cùng quyền (TA chỉ thấy hồ sơ của mình).
import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Phone, RefreshCw, Search, SearchX } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { candidateService, type CandidateRecord } from '../services/candidateService.ts';
import { EmptyState } from '../components/EmptyState.tsx';
import { QUICK_FILTERS, quickFilterParams, stageChip, telNumber, type QuickFilter, type Tone } from './candidateLogic.ts';
import { TopBar } from './MobileShell.tsx';

const PAGE = 20;

interface Props {
  user: UserProfile;
  /** chữ trong ô tìm (giữ ở khung để quay lại từ hồ sơ còn nguyên) */
  text: string;
  onTextChange: (v: string) => void;
  filter: QuickFilter;
  onFilterChange: (f: QuickFilter) => void;
  onOpenCandidate: (id: number) => void;
  onOpenAccount: () => void;
}

export const TONE_CLASS: Record<Tone, string> = {
  blue: 'bg-[#EFF6FF] text-[#1D4ED8]',
  green: 'bg-[#ECFDF5] text-[#047857]',
  red: 'bg-[#FEF2F2] text-[#B91C1C]',
  gray: 'bg-slate-100 text-slate-600',
};

export const MobileSearch: React.FC<Props> = ({ user, text: q, onTextChange: setQ, filter, onFilterChange, onOpenCandidate, onOpenAccount }) => {
  const [query, setQuery] = useState(q.trim());
  const [items, setItems] = useState<CandidateRecord[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const reqId = useRef(0);

  // Gõ xong 350ms mới tìm
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(q.trim()), 350);
    return () => window.clearTimeout(t);
  }, [q]);

  const fetchPage = async (p: number) => {
    const id = ++reqId.current;
    setError('');
    if (p === 1) setItems(null);
    else setLoadingMore(true);
    try {
      const res = await candidateService.listCandidates({ page: p, pageSize: PAGE, sortBy: filter === 'stuck' ? 'stuck_days' : 'id', sortDir: 'desc', search: query, ...quickFilterParams(filter) });
      if (id !== reqId.current) return;
      setItems((prev) => (p === 1 ? res.items : [...(prev || []), ...res.items]));
      setTotal(res.total);
      setPage(p);
    } catch (e) {
      if (id !== reqId.current) return;
      setError(e instanceof Error ? e.message : 'Không tải được danh sách ứng viên.');
      if (p === 1) setItems([]);
    } finally {
      if (id === reqId.current) setLoadingMore(false);
    }
  };

  useEffect(() => {
    fetchPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filter]);

  const filtered = filter !== 'all' || query !== '';
  return (
    <>
      <TopBar title="Tìm ứng viên" sub={user.role === 'admin' ? 'Cả team' : 'Hồ sơ của bạn'} user={user} onOpenAccount={onOpenAccount} />
      <div className="px-4 pb-2 pt-3">
        <label className="relative block">
          <span className="sr-only">Tìm theo mã, tên, SĐT</span>
          <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            inputMode="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Mã, tên hoặc SĐT"
            className="h-12 w-full rounded-xl border border-[#E2E8F0] bg-white pl-11 pr-3 text-[15px] focus:border-[#2563EB] focus:outline-none focus:ring-4 focus:ring-[#2563EB]/15"
          />
        </label>
        <div className="-mx-4 mt-2.5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {QUICK_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => onFilterChange(f.key)}
              aria-pressed={filter === f.key}
              className={`h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold ${filter === f.key ? 'border-[#1A2540] bg-[#1A2540] text-white' : 'border-[#E2E8F0] bg-white text-slate-700'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pb-4">
        {error && (
          <div role="alert" className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
            <span>{error}</span>
            <button type="button" onClick={() => fetchPage(1)} className="flex h-11 shrink-0 items-center gap-1 px-2 font-semibold"><RefreshCw className="h-4 w-4" />Thử lại</button>
          </div>
        )}
        {items && !error && <p className="mb-2 text-xs text-slate-600">{`${total} hồ sơ`}{filter === 'stuck' ? '' : ' · mới nhất trước'}</p>}
        {!items ? (
          <div className="flex flex-col gap-2" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-[84px] animate-pulse rounded-[14px] bg-white" />)}
          </div>
        ) : items.length === 0 ? (
          !error && (
            <div className="rounded-[14px] border border-[#E2E8F0] bg-white">
              {filtered ? (
                <EmptyState kind="filtered" icon={SearchX} title="Không có hồ sơ khớp." actions={[{ label: 'Xóa bộ lọc', onClick: () => { setQ(''); setQuery(''); onFilterChange('all'); } }]} />
              ) : (
                <EmptyState title="Chưa có hồ sơ nào." />
              )}
            </div>
          )
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((c) => <CandidateCard key={c.id} c={c} onOpen={() => onOpenCandidate(c.id)} />)}
          </ul>
        )}
        {items && items.length < total && (
          <button type="button" onClick={() => fetchPage(page + 1)} disabled={loadingMore} className="mt-3 h-11 w-full rounded-xl border border-[#E2E8F0] bg-white text-sm font-semibold text-[#2563EB] disabled:opacity-60">
            {loadingMore ? 'Đang tải...' : 'Xem thêm'}
          </button>
        )}
      </div>
    </>
  );
};

const CandidateCard: React.FC<{ c: CandidateRecord; onOpen: () => void }> = ({ c, onOpen }) => {
  const chip = stageChip(c);
  const tel = telNumber(String(c.phone ?? ''));
  const where = [c.position, c.site].map((v) => String(v ?? '').trim()).filter(Boolean).join(' · ');
  const stuck = c.stuck_level === 'stuck';
  return (
    <li className="flex items-center gap-2 rounded-[14px] border border-[#E2E8F0] bg-white py-1 pl-3.5 pr-1.5">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-2 py-2.5 text-left">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold" data-no-i18n>
            {String(c.full_name || '')} <span className="text-[13px] font-normal text-slate-500">{String(c.candidate_code || '')}</span>
          </span>
          {where && <span className="mt-0.5 block truncate text-[12.5px] text-slate-600" data-no-i18n>{where}</span>}
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            <span className={`inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-semibold ${TONE_CLASS[chip.tone]}`}>
              <span>{chip.label}</span>
              {chip.detail && <span data-no-i18n>{chip.label ? '· ' : ''}{chip.detail}</span>}
            </span>
            {stuck && <span className="inline-flex h-6 items-center rounded-full bg-[#FFF7ED] px-2.5 text-[11.5px] font-semibold text-[#C2410C]">{`Kẹt ${Number(c.stuck_days) || 0} ngày`}</span>}
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-slate-300" />
      </button>
      {tel && (
        <a href={`tel:${tel}`} aria-label="Gọi" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
          <Phone className="h-5 w-5" />
        </a>
      )}
    </li>
  );
};
