// Task 37 (phần 5): Số tổng của Admin trên điện thoại – phễu Lead → OB (hiện tại / tháng này / quý), hồ sơ kẹt
// theo bước hoặc theo TA. Cùng nguồn với bản máy tính: getBoardCounts (bảng ứng viên), report totals (Tổng quan), stuck_summary.
import React, { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Monitor, RefreshCw } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { candidateService } from '../services/candidateService.ts';
import { reportService } from '../services/reportService.ts';
import { STUCK_STATE_LABEL, stuckService, type StuckSummary } from '../services/stuckService.ts';
import { localIso } from '../components/overviewCalc.ts';
import { MobileHero } from './MobileHero.tsx';
import { FUNNEL_PERIODS, funnelFromBoard, funnelFromTotals, periodRange, stuckByState, type FunnelCell, type FunnelPeriod } from './adminLogic.ts';

interface Props {
  user: UserProfile;
  onOpenAccount: () => void;
  onGoStuck: () => void;
  onUseDesktop: () => void;
}

const fmt = (n: number) => n.toLocaleString('vi-VN');
const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Không tải được số liệu.');

export const MobileAdminHome: React.FC<Props> = ({ user, onOpenAccount, onGoStuck, onUseDesktop }) => {
  const [period, setPeriod] = useState<FunnelPeriod>('now');
  const [funnel, setFunnel] = useState<FunnelCell[] | null>(null);
  const [funnelError, setFunnelError] = useState('');
  const [stuck, setStuck] = useState<StuckSummary | null>(() => stuckService.peek());
  const [stuckError, setStuckError] = useState('');
  const [stuckView, setStuckView] = useState<'state' | 'pic'>('state');
  // Cố định khi mở màn (không đổi theo stuck.today để khỏi tải phễu 2 lần)
  const [today] = useState(localIso);

  const loadFunnel = useCallback(async () => {
    setFunnel(null);
    setFunnelError('');
    try {
      if (period === 'now') {
        const r = await candidateService.getBoardCounts('');
        setFunnel(funnelFromBoard(r.counts, r.subs || {}));
      } else {
        const [from, to] = periodRange(period, today);
        setFunnel(funnelFromTotals(await reportService.getTotals(from, to, {}, today)));
      }
    } catch (e) {
      setFunnelError(errMsg(e));
    }
  }, [period, today]);
  const loadStuck = useCallback(async () => {
    setStuckError('');
    try {
      setStuck(await stuckService.summary());
    } catch (e) {
      setStuckError(errMsg(e));
    }
  }, []);
  useEffect(() => {
    loadFunnel();
  }, [loadFunnel]);
  useEffect(() => {
    loadStuck();
  }, [loadStuck]);

  const byState = stuck ? stuckByState(stuck.by_state, STUCK_STATE_LABEL) : [];
  const byPic = (stuck?.by_pic || []).filter((p) => p.stuck > 0);
  const rows = stuckView === 'state' ? byState.map((s) => ({ key: s.state, label: s.label, n: s.n, noI18n: false })) : byPic.map((p) => ({ key: p.pic, label: p.pic, n: p.stuck, noI18n: true }));
  const max = Math.max(1, ...rows.map((r) => r.n));

  return (
    <>
      <MobileHero user={user} title="Số tổng" sub="Cả team" today={today} onOpenAccount={onOpenAccount} />
      <div className="flex flex-col gap-3.5 p-4">
        <div role="tablist" aria-label="Kỳ số liệu" className="grid grid-cols-3 gap-1 rounded-xl bg-[#E2E8F0] p-1">
          {FUNNEL_PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={period === p.key}
              onClick={() => setPeriod(p.key)}
              className={`h-10 rounded-[10px] text-[13px] font-semibold ${period === p.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <section className="rounded-[14px] border border-[#E2E8F0] bg-white p-3.5">
          <h2 className="text-[13px] font-bold">{period === 'now' ? 'Đang theo dõi theo bước' : 'Phát sinh trong kỳ'}</h2>
          {funnelError ? (
            <div role="alert" className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
              <span>{funnelError}</span>
              <button type="button" onClick={loadFunnel} className="flex h-11 shrink-0 items-center gap-1 px-2 font-semibold"><RefreshCw className="h-4 w-4" />Thử lại</button>
            </div>
          ) : (
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {(funnel || FUNNEL_SKELETON).map((c) => (
                <div key={c.key} className="rounded-xl bg-[#F5F7FB] px-2.5 py-2">
                  <div className="text-xs font-semibold text-slate-600">{c.label}</div>
                  {funnel ? (
                    <div className="mt-0.5 text-xl font-bold tabular-nums text-slate-900" data-no-i18n>{fmt(c.value)}</div>
                  ) : (
                    <div className="mt-1.5 h-5 w-12 animate-pulse rounded bg-slate-200" aria-hidden="true" />
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-[14px] border border-[#E2E8F0] bg-white p-3.5">
          <button type="button" onClick={onGoStuck} className="flex w-full items-center justify-between gap-2 text-left">
            <span>
              <span className="block text-[13px] font-bold">Hồ sơ kẹt</span>
              <span className="block text-2xl font-bold tabular-nums text-[#C2410C]" data-no-i18n>{stuck ? fmt(stuck.stuck) : '–'}</span>
            </span>
            <span className="flex items-center gap-0.5 text-[13px] font-semibold text-[#2563EB]">Xem danh sách<ChevronRight className="h-4 w-4" /></span>
          </button>
          {stuckError && (
            <div role="alert" className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
              <span>{stuckError}</span>
              <button type="button" onClick={loadStuck} className="flex h-11 shrink-0 items-center gap-1 px-2 font-semibold"><RefreshCw className="h-4 w-4" />Thử lại</button>
            </div>
          )}
          {stuck && stuck.stuck > 0 && (
            <>
              <div className="mt-3 flex gap-2">
                {(['state', 'pic'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setStuckView(v)}
                    aria-pressed={stuckView === v}
                    className={`h-9 rounded-full border px-3.5 text-[13px] font-semibold ${stuckView === v ? 'border-[#1A2540] bg-[#1A2540] text-white' : 'border-[#E2E8F0] bg-white text-slate-700'}`}
                  >
                    {v === 'state' ? 'Kẹt theo bước' : 'Theo TA'}
                  </button>
                ))}
              </div>
              <ul className="mt-3 flex flex-col gap-2.5">
                {rows.map((r) => (
                  <li key={r.key}>
                    <div className="flex items-baseline justify-between gap-2 text-[13px]">
                      <span className="min-w-0 truncate" data-no-i18n={r.noI18n ? true : undefined}>{r.label}</span>
                      <span className="font-bold tabular-nums" data-no-i18n>{fmt(r.n)}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-[#F1F5F9]">
                      <div className="h-1.5 rounded-full bg-[#F97316]" style={{ width: `${Math.max(4, Math.round((r.n / max) * 100))}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <button type="button" onClick={onUseDesktop} className="flex h-11 items-center justify-center gap-1.5 text-[13px] font-semibold text-slate-600">
          <Monitor className="h-4 w-4" />Báo cáo chi tiết, FFM: xem trên bản máy tính
        </button>
      </div>
    </>
  );
};

const FUNNEL_SKELETON: FunnelCell[] = funnelFromBoard({}, {});
