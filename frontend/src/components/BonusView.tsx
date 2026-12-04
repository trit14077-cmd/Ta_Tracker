// Bonus hàng tháng (task #8–#10). Admin: tính, chốt kỳ, xuất Excel trình duyệt, cấu hình mức tiền.
// TA: "Bonus của tôi" – chỉ các khoản đã chốt có ta_pic = PIC của mình (RLS 0045). Quy tắc: shared/bonus/*.ts.
import React, { useEffect, useMemo, useState } from 'react';
import { Gift } from 'lucide-react';
import { EmptyState } from './EmptyState.tsx';
import type { UserProfile } from '../services/authService.ts';
import { bonusService, type MyBonusLine } from '../services/bonusService.ts';
import { BonusReferralPanel } from './BonusReferralPanel.tsx';
import { BonusSignonPanel, SignonSchemeSettings } from './BonusSignonPanel.tsx';
import { BonusTaCreditPanel, TaProfileSettings } from './BonusTaCreditPanel.tsx';
import { BonusOnsitePanel } from './BonusOnsitePanel.tsx';
import { BonusFreelancerPanel } from './BonusFreelancerPanel.tsx';
import { ReferralSettings, OnsiteSettings, TaCreditSettings, FreelancerSettings } from './BonusSettings.tsx';
import { BonusSummaryPanel } from './BonusSummaryPanel.tsx';
import { fmtVnd, periodLabel, type BonusKind } from '../../../shared/bonus/period.ts';

type Tab = 'referral' | 'signon' | 'ta_credit' | 'onsite' | 'freelancer' | 'summary' | 'settings' | 'mine';

export const BONUS_KIND_LABELS: Record<BonusKind, string> = {
  referral: 'Referral', signon: 'Sign-on', ta_credit: 'TA Credit', onsite: 'Onsite', freelancer: 'Freelancer',
};

const MyBonusPanel: React.FC = () => {
  const [lines, setLines] = useState<MyBonusLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  useEffect(() => {
    bonusService.myLines().then(setLines).catch((e: Error) => setErr(e.message)).finally(() => setLoading(false));
  }, []);
  const groups = useMemo(() => {
    const m = new Map<string, MyBonusLine[]>();
    for (const l of lines) {
      const k = l.bonus_periods?.period_key ?? '';
      m.set(k, [...(m.get(k) ?? []), l]);
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [lines]);

  if (loading) return <div className="text-xs text-slate-500">Đang tải…</div>;
  if (err) return <div className="text-xs text-red-600">{err}</div>;
  if (!groups.length) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg">
        <EmptyState icon={Gift} title="Chưa có bonus nào được chốt cho bạn." hint="Bonus TA Credit, Onsite, Recruitment sẽ hiện ở đây sau khi Admin chốt kỳ." />
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {groups.map(([k, ls]) => {
        const total = ls.reduce((s, l) => s + l.net, 0);
        return (
          <div key={k} className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <div className="px-3 py-2 bg-slate-50 flex justify-between text-xs font-semibold">
              <span>{k ? periodLabel(k) : '—'}</span><span className="tabular-nums">{`${fmtVnd(total)} đ`}</span>
            </div>
            <table className="min-w-full text-xs">
              <tbody>
                {ls.map((l) => (
                  <tr key={l.id} className="border-t border-slate-100">
                    <td className="px-3 py-1.5">{BONUS_KIND_LABELS[l.kind] ?? l.kind}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{fmtVnd(l.amount)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">{l.pit ? `PIT ${fmtVnd(l.pit)}` : ''}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums font-medium">{fmtVnd(l.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
};

export const BonusView: React.FC<{ user: UserProfile; onOpenCandidate?: (id: number) => void }> = ({ user, onOpenCandidate }) => {
  const isAdmin = user.role === 'admin';
  const [tab, setTab] = useState<Tab>(isAdmin ? 'referral' : 'mine');
  const tabs: { id: Tab; label: string }[] = isAdmin
    ? [{ id: 'referral', label: 'Referral' }, { id: 'signon', label: 'Sign-on' }, { id: 'ta_credit', label: 'TA Credit' }, { id: 'onsite', label: 'Onsite' }, { id: 'freelancer', label: 'Freelancer' }, { id: 'summary', label: 'Tổng hợp' }, { id: 'settings', label: 'Cấu hình' }]
    : [{ id: 'mine', label: 'Bonus của tôi' }];
  return (
    <div className="space-y-3">
      <div className="flex gap-1 border-b border-slate-200 overflow-x-auto">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-xs -mb-px border-b-2 whitespace-nowrap shrink-0 ${tab === t.id ? 'border-[#0B5FFF] text-[#0B5FFF] font-semibold' : 'border-transparent text-slate-600'}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'referral' && isAdmin && <BonusReferralPanel isAdmin={isAdmin} onOpenCandidate={onOpenCandidate} />}
      {tab === 'signon' && isAdmin && <BonusSignonPanel isAdmin={isAdmin} onOpenCandidate={onOpenCandidate} />}
      {tab === 'ta_credit' && isAdmin && <BonusTaCreditPanel isAdmin={isAdmin} />}
      {tab === 'onsite' && isAdmin && <BonusOnsitePanel isAdmin={isAdmin} />}
      {tab === 'freelancer' && isAdmin && <BonusFreelancerPanel isAdmin={isAdmin} onOpenCandidate={onOpenCandidate} />}
      {tab === 'summary' && isAdmin && <BonusSummaryPanel />}
      {tab === 'settings' && isAdmin && (
        <div className="w-full space-y-6"><ReferralSettings /><SignonSchemeSettings /><TaProfileSettings /><TaCreditSettings /><OnsiteSettings /><FreelancerSettings /></div>
      )}
      {tab === 'mine' && <MyBonusPanel />}
    </div>
  );
};
