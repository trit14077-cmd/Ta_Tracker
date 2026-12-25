// Bonus hàng tháng (task #8–#10). Admin: tính, chốt kỳ, xuất Excel trình duyệt, cấu hình mức tiền.
// TA: "Bonus của tôi" – chỉ các khoản đã chốt có ta_pic = PIC của mình (RLS 0045). Quy tắc: shared/bonus/*.ts.
import { SEG, segBtn, subTab, Loading, CARD } from './ui.tsx';
import { SortedTable, NUM } from './DataTable.tsx';
import React, { useEffect, useMemo, useState } from 'react';
import { Gift } from 'lucide-react';
import { EmptyState } from './EmptyState.tsx';
import type { UserProfile } from '../services/authService.ts';
import { bonusService, type MyBonusLine } from '../services/bonusService.ts';
import { BonusReferralPanel } from './BonusReferralPanel.tsx';
import { BonusSignonPanel, SignonSchemeSettings } from './BonusSignonPanel.tsx';
import { BonusTaCreditPanel, TaProfileSettings } from './BonusTaCreditPanel.tsx';
import { BonusOnsitePanel } from './BonusOnsitePanel.tsx';
import { OnsiteRegisterPanel } from './OnsiteRegisterPanel.tsx';
import { BonusFreelancerPanel } from './BonusFreelancerPanel.tsx';
import { ReferralSettings, OnsiteSettings, TaCreditSettings, FreelancerSettings } from './BonusSettings.tsx';
import { BonusSummaryPanel } from './BonusSummaryPanel.tsx';
import { fmtVnd, periodLabel, type BonusKind } from '../../../shared/bonus/period.ts';

export type BonusTab = 'referral' | 'signon' | 'ta_credit' | 'onsite' | 'freelancer' | 'summary' | 'settings' | 'mine' | 'onsite_register';
type Tab = BonusTab;

/** Tab nhỏ của Bonus: dùng cho cả hàng tab trong trang và mục con ở menu trái. */
export const bonusTabs = (isAdmin: boolean): { id: BonusTab; label: string }[] => (isAdmin
  ? [{ id: 'referral', label: 'Referral' }, { id: 'signon', label: 'Sign-on' }, { id: 'ta_credit', label: 'TA Credit' }, { id: 'onsite', label: 'Onsite' }, { id: 'freelancer', label: 'CTV / Freelancer' }, { id: 'summary', label: 'Tổng hợp' }, { id: 'settings', label: 'Cấu hình' }]
  : [{ id: 'mine', label: 'Bonus của tôi' }, { id: 'onsite_register', label: 'Đăng ký Onsite' }]);

const SETTING_TABS = [
  { id: 'referral', label: 'Referral', el: ReferralSettings }, { id: 'signon', label: 'Sign-on', el: SignonSchemeSettings },
  { id: 'ta_profile', label: 'Hồ sơ TA', el: TaProfileSettings }, { id: 'ta_credit', label: 'TA Credit', el: TaCreditSettings },
  { id: 'onsite', label: 'Onsite', el: OnsiteSettings }, { id: 'freelancer', label: 'CTV / Freelancer', el: FreelancerSettings },
] as const;

const SettingsTabs: React.FC = () => {
  const [cur, setCur] = useState<(typeof SETTING_TABS)[number]['id']>('referral');
  const El = SETTING_TABS.find((t) => t.id === cur)!.el;
  return (
    <div className="w-full space-y-4">
      <div className={`${SEG} flex-wrap`} role="tablist">
        {SETTING_TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={cur === t.id} className={segBtn(cur === t.id)} onClick={() => setCur(t.id)}>{t.label}</button>)}
      </div>
      <El />
    </div>
  );
};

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

  if (loading) return <Loading />;
  if (err) return <div className="text-xs text-red-600">{err}</div>;
  if (!groups.length) {
    return (
      <div className={CARD}>
        <EmptyState icon={Gift} title="Chưa có bonus nào được chốt cho bạn." hint="Bonus TA Credit, Onsite, Recruitment sẽ hiện ở đây sau khi Admin chốt kỳ." />
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {groups.map(([k, ls]) => {
        const total = ls.reduce((s, l) => s + l.net, 0);
        return (
          <div key={k} className={`${CARD} overflow-hidden`}>
            <div className="px-3 py-2 bg-slate-50 flex justify-between text-xs font-semibold">
              <span>{k ? periodLabel(k) : '—'}</span><span className="tabular-nums">{`${fmtVnd(total)} đ`}</span>
            </div>
            <SortedTable<(typeof ls)[number]> id="bonus_mine" rows={ls} rowKey={(l) => l.id} empty={{ title: 'Không có dữ liệu.' }} columns={[
              { key: 'kind', header: 'Loại bonus', pinned: true, sort: (l) => BONUS_KIND_LABELS[l.kind] ?? l.kind, cell: (l) => BONUS_KIND_LABELS[l.kind] ?? l.kind },
              { key: 'amount', header: 'Số tiền', ...NUM, sort: (l) => l.amount, cell: (l) => fmtVnd(l.amount) },
              { key: 'pit', header: 'Khấu trừ TNCN', align: 'right', sort: (l) => l.pit, cell: (l) => (l.pit ? `PIT ${fmtVnd(l.pit)}` : ''), cellProps: () => ({ className: 'tabular-nums text-slate-500' }) },
              { key: 'net', header: 'Thực nhận', align: 'right', sort: (l) => l.net, cell: (l) => fmtVnd(l.net), cellProps: () => ({ className: 'tabular-nums font-medium' }) },
            ]} />
          </div>
        );
      })}
    </div>
  );
};

export const BonusView: React.FC<{ user: UserProfile; onOpenCandidate?: (id: number) => void; tab?: BonusTab; onTab: (t: BonusTab) => void }> = ({ user, onOpenCandidate, tab: wanted, onTab }) => {
  const isAdmin = user.role === 'admin';
  const tabs = bonusTabs(isAdmin);
  const tab: Tab = tabs.find((t) => t.id === wanted)?.id ?? tabs[0].id;
  return (
    <div className="space-y-3">
      <div data-tour="bonus-tabs" className="flex gap-1 border-b border-slate-200 overflow-x-auto">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => onTab(t.id)}
            className={`${subTab(tab === t.id)} whitespace-nowrap shrink-0`}>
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
        <SettingsTabs />
      )}
      {tab === 'mine' && <MyBonusPanel />}
      {tab === 'onsite_register' && <OnsiteRegisterPanel pic={user.pic_code ?? ''} />}
    </div>
  );
};
