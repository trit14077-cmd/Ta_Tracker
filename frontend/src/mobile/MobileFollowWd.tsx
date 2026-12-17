// Task 37 (bổ sung): Theo dõi WD trên điện thoại – hồ sơ đã OB còn bước WD đang làm, chờ lâu nhất lên trước.
// Lọc "Chờ trên 3 ngày". Bấm một dòng mở Checklist WD của hồ sơ. Báo cáo đầy đủ, đánh dấu hàng loạt: bản máy tính.
import React, { useCallback, useEffect, useState } from 'react';
import { ChevronRight, RefreshCw } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { candidateService } from '../services/candidateService.ts';
import { wdService } from '../services/wdService.ts';
import { EmptyState } from '../components/EmptyState.tsx';
import { useLang } from '../i18n.tsx';
import { TopBar } from './MobileShell.tsx';
import { buildFollowRows, waitLabel, type FollowRow } from './wdLogic.ts';

interface Props {
  user: UserProfile;
  onBack: () => void;
  onOpenAccount: () => void;
  onOpenWd: (id: number) => void;
  /** đổi khi checklist vừa được lưu, để tải lại */
  reloadKey: number;
}

export const MobileFollowWd: React.FC<Props> = ({ user, onBack, onOpenAccount, onOpenWd, reloadKey }) => {
  const { t } = useLang();
  const [rows, setRows] = useState<FollowRow[] | null>(null);
  const [error, setError] = useState('');
  const [lateOnly, setLateOnly] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const steps = await wdService.openSteps({ currentPeriodOnly: true });
      const want = new Set(steps.map((x) => x.record_id));
      // Tên hồ sơ: lấy từ danh sách OB Joined như bản máy tính (Follow WD), dừng khi đã đủ các hồ sơ cần.
      const people = new Map<number, { name: string; code: string }>();
      for (let page = 1; want.size > 0; page += 1) {
        const res = await candidateService.listCandidates({ ob_status: 'Joined', pageSize: 200, page, sortBy: 'ob_date', sortDir: 'desc' });
        for (const r of res.items) {
          const id = Number(r.id);
          if (want.has(id)) people.set(id, { name: String(r.full_name || ''), code: String(r.emp_id || r.candidate_code || '') });
        }
        if (people.size >= want.size || page >= res.totalPages || page >= 50) break;
      }
      let progress = new Map<number, { done: number; cut_off: number }>();
      try {
        progress = await wdService.progress([...people.keys()]);
      } catch {
        // thiếu tiến độ vẫn hiện được danh sách
      }
      setRows(buildFollowRows(steps, people, progress, new Date()));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách WD.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  const late = rows?.filter((r) => r.late) || [];
  const shown = lateOnly ? late : rows || [];
  const pill = (on: boolean) => `h-9 rounded-full px-3.5 text-[13px] font-semibold ${on ? 'bg-[#10205E] text-white' : 'border border-[#E2E8F0] bg-white text-slate-700'}`;

  return (
    <>
      <TopBar title="Theo dõi WD" sub={rows ? t(`Hồ sơ còn bước WD đang làm · ${rows.length}`) : undefined} user={user} onOpenAccount={onOpenAccount} onBack={onBack} />
      <div className="flex flex-col gap-2.5 p-4">
        {error ? (
          <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
            <span>{error}</span>
            <button type="button" onClick={load} className="flex h-11 shrink-0 items-center gap-1 px-2 font-semibold"><RefreshCw className="h-4 w-4" />Thử lại</button>
          </div>
        ) : !rows ? (
          [0, 1, 2].map((i) => <div key={i} aria-hidden="true" className="h-[96px] animate-pulse rounded-[14px] bg-white" />)
        ) : (
          <>
            <div className="flex gap-2">
              <button type="button" aria-pressed={!lateOnly} onClick={() => setLateOnly(false)} className={pill(!lateOnly)}>{t(`Tất cả · ${rows.length}`)}</button>
              <button type="button" aria-pressed={lateOnly} onClick={() => setLateOnly(true)} className={pill(lateOnly)}>{t(`Chờ trên 3 ngày · ${late.length}`)}</button>
            </div>
            {shown.length === 0 ? (
              <div className="rounded-[14px] border border-[#E2E8F0] bg-white">
                <EmptyState kind="empty" title={lateOnly ? 'Không có hồ sơ nào chờ quá 3 ngày.' : 'Không còn hồ sơ nào có bước WD đang làm.'} />
              </div>
            ) : (
              shown.map((r) => (
                <button key={r.id} type="button" onClick={() => onOpenWd(r.id)} className="flex items-center gap-2 rounded-[14px] border border-[#E2E8F0] bg-white px-3.5 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-2">
                      <span className="truncate text-[15px] font-bold" data-no-i18n>{r.name || r.code}</span>
                      <span className="shrink-0 text-xs font-semibold text-slate-600" data-no-i18n>{`${r.finished}/${r.total}`}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[12.5px] text-slate-600"><span data-no-i18n>{r.code}</span>{` · ${t('GĐ')} ${r.stage} · `}{r.step}</span>
                    {(r.pending || r.days !== null) && (
                      <span className={`mt-1 block text-[12.5px] ${r.late ? 'font-semibold text-[#C2410C]' : 'text-slate-600'}`}>
                        {r.pending ? <>{t('Chờ')} <span data-no-i18n>{r.pending}</span></> : t('Đang chờ')}
                        {r.days !== null ? ` · ${t(waitLabel(r.days))}` : ''}
                      </span>
                    )}
                    <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-200"><span className="block h-1.5 bg-[#16A34A]" style={{ width: `${Math.round((r.finished / r.total) * 100)}%` }} /></span>
                  </span>
                  <ChevronRight className="h-[18px] w-[18px] shrink-0 text-slate-400" />
                </button>
              ))
            )}
            <p className="px-0.5 text-xs text-slate-600">Chỉ hồ sơ OB trong kỳ lương này. Báo cáo WD đầy đủ, đánh dấu nhiều hồ sơ một lúc: bản máy tính (Follow WD).</p>
          </>
        )}
      </div>
    </>
  );
};
