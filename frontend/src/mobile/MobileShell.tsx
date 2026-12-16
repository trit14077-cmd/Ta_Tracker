// Task 37: khung bản điện thoại – nội dung cuộn + thanh điều hướng dưới 5 mục + bảng tài khoản trượt từ dưới lên.
// TA: Trang chủ, Tìm, Thêm, Lịch, Thông báo. Admin: Số tổng, Tìm, Duyệt, Lịch, Thông báo.
// Đơn ứng tuyển, "Mục chỉ có trên máy tính", Theo dõi WD, Admin thêm ứng viên không có trên thanh dưới: mở đè lên mục hiện tại.
// Checklist WD của một hồ sơ mở đè lên cả hồ sơ / Theo dõi WD; Quay lại thì về màn trước đó.
import React, { useEffect, useState } from 'react';
import { canSeeTab } from '../lib/navTabs.ts';
import type { LucideIcon } from 'lucide-react';
import { ArrowLeft, Bell, CalendarDays, ClipboardCheck, Home, Inbox, LayoutDashboard, HelpCircle, LogOut, Monitor, MonitorSmartphone, Plus, Search, X } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { LangSwitch } from '../i18n.tsx';
import { MobileGuide } from './MobileGuide.tsx';
import { MobileFullForm } from './MobileFullForm.tsx';
import { MobileFullFormContext, MobileGuideContext, useOpenMobileGuide } from './guideContext.ts';
import { initial, mobileTabs, type MobileTab } from './mobileLogic.ts';
import { MobileHome } from './MobileHome.tsx';
import { MobileSearch } from './MobileSearch.tsx';
import { MobileCandidate } from './MobileCandidate.tsx';
import { MobileCalendar } from './MobileCalendar.tsx';
import { MobileApplications } from './MobileApplications.tsx';
import { MobileNotifications, useMobileNotices } from './MobileNotifications.tsx';
import { MobileAdminHome } from './MobileAdminHome.tsx';
import { MobileApprovals, useApprovalCount } from './MobileApprovals.tsx';
import { MobileDesktopOnly } from './MobileDesktopOnly.tsx';
import { MobileWdChecklist } from './MobileWdChecklist.tsx';
import { MobileFollowWd } from './MobileFollowWd.tsx';
import type { QuickFilter } from './candidateLogic.ts';

type Page = 'apps' | 'desktop_only' | 'follow_wd' | 'admin_add' | 'guide';

interface Props {
  user: UserProfile;
  onLogout: () => void;
  onUseDesktop: () => void;
}

const TAB_META: Record<MobileTab, { label: string; icon: LucideIcon }> = {
  home: { label: 'Trang chủ', icon: Home },
  admin_home: { label: 'Số tổng', icon: LayoutDashboard },
  search: { label: 'Tìm', icon: Search },
  add: { label: 'Thêm', icon: Plus },
  approvals: { label: 'Duyệt', icon: ClipboardCheck },
  calendar: { label: 'Lịch', icon: CalendarDays },
  notifications: { label: 'Thông báo', icon: Bell },
};

export const MobileShell: React.FC<Props> = ({ user, onLogout, onUseDesktop }) => {
  // Quyền xem tab (0083): tab mobile nào ứng với tab nào trên desktop; không có trong bảng = luôn hiện.
  const needs: Partial<Record<MobileTab, string>> = { home: 'overview', search: 'candidates', add: 'candidates', calendar: 'calendar' };
  const tabs = mobileTabs(user.role).filter((id) => { const k = needs[id]; return !k || canSeeTab(user, k); });
  // Admin cũng có nút Thêm nổi bật ở giữa thanh dưới (không thành mục riêng)
  const navTabs: MobileTab[] = user.role === 'admin' ? [...tabs.slice(0, 2), 'add', ...tabs.slice(2)] : tabs;
  const [tab, setTab] = useState<MobileTab>(tabs[0]);
  const [accountOpen, setAccountOpen] = useState(false);
  // Form đầy đủ (đè lên tất cả): undefined = đóng, null = nhập mới, số = sửa hồ sơ đó
  const [fullForm, setFullForm] = useState<number | null | undefined>(undefined);
  const [searchFilter, setSearchFilter] = useState<QuickFilter>('all');
  // Hồ sơ đang mở (đè lên mục hiện tại; Quay lại thì về mục đó)
  const [candidateId, setCandidateId] = useState<number | null>(null);
  // Màn đè không có trên thanh dưới: Đơn ứng tuyển (từ Trang chủ / Thông báo / bảng tài khoản),
  // Mục chỉ có trên máy tính (từ bảng tài khoản), Theo dõi WD (từ Trang chủ), Admin thêm ứng viên (từ bảng tài khoản)
  const [page, setPage] = useState<Page | null>(null);
  // Checklist WD đang mở (đè lên hồ sơ / Theo dõi WD); wdRev tăng khi đã lưu bước để các màn dưới tải lại
  const [wdId, setWdId] = useState<number | null>(null);
  const [wdChanged, setWdChanged] = useState(false);
  const [wdRev, setWdRev] = useState(0);
  const notices = useMobileNotices(user);
  const approvals = useApprovalCount(user.role === 'admin');

  // Mỗi lần đổi mục / mở hồ sơ: cuộn lên đầu
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, candidateId, page, wdId]);
  // Lưu kết quả ở hồ sơ thì khi quay lại, tải lại mục đang mở (số kẹt, nhãn trạng thái)
  const [refreshKey, setRefreshKey] = useState(0);
  const [changed, setChanged] = useState(false);
  const [searchText, setSearchText] = useState('');
  const closeWd = () => {
    setWdId(null);
    if (wdChanged) {
      setWdChanged(false);
      setWdRev((k) => k + 1);
    }
  };
  const closeCandidate = () => {
    closeWd();
    setCandidateId(null);
    if (changed) {
      setChanged(false);
      setRefreshKey((k) => k + 1);
    }
  };

  const openAccount = () => setAccountOpen(true);
  const openCandidate = (id: number) => setCandidateId(id);
  const goTab = (t: MobileTab) => {
    closeCandidate();
    setPage(null);
    setTab(t);
  };
  const openPage = (p: Page) => {
    closeCandidate();
    setAccountOpen(false);
    setPage(p);
  };
  const goApplications = () => openPage('apps');
  // Nút Thêm: TA vào mục Thêm, Admin vào màn thêm hộ (chọn TA phụ trách)
  const goAdd = () => (user.role === 'admin' ? openPage('admin_add') : (closeCandidate(), setAccountOpen(false), goTab('add')));
  const goStuck = () => {
    setSearchFilter('stuck');
    goTab('search');
  };

  // Mục đang mở vẫn giữ (ẩn) khi xem hồ sơ, để Quay lại còn nguyên ô tìm và danh sách.
  let body: React.ReactNode;
  if (page === 'apps') {
    body = <MobileApplications user={user} onBack={() => setPage(null)} onOpenAccount={openAccount} onOpenCandidate={openCandidate} onChanged={notices.reload} />;
  } else if (page === 'desktop_only') {
    body = <MobileDesktopOnly user={user} onBack={() => setPage(null)} onGoHome={() => goTab(tabs[0])} onOpenAccount={openAccount} onUseDesktop={onUseDesktop} />;
  } else if (page === 'follow_wd') {
    body = <MobileFollowWd user={user} onBack={() => setPage(null)} onOpenAccount={openAccount} onOpenWd={setWdId} reloadKey={wdRev} />;
  } else if (page === 'guide') {
    body = <MobileGuide user={user} onBack={() => setPage(null)} onOpenAccount={openAccount} onGoAdd={goAdd} />;
  } else if (page === 'admin_add') {
    body = <MobileFullForm user={user} id={null} onClose={() => setPage(null)} onSaved={(c) => { setChanged(true); openCandidate(c.id); }} inline={{ onOpenAccount: openAccount, onBack: () => setPage(null) }} />;
  } else if (tab === 'home') {
    body = <MobileHome user={user} onOpenAccount={openAccount} onOpenCandidate={openCandidate} onGoCalendar={() => goTab('calendar')} onGoStuck={goStuck} newApps={notices.newApps} onGoApplications={goApplications} onGoFollowWd={() => openPage('follow_wd')} wdRev={wdRev} />;
  } else if (tab === 'search') {
    body = <MobileSearch user={user} text={searchText} onTextChange={setSearchText} filter={searchFilter} onFilterChange={setSearchFilter} onOpenCandidate={openCandidate} onOpenAccount={openAccount} />;
  } else if (tab === 'add') {
    body = <MobileFullForm user={user} id={null} onClose={() => undefined} onSaved={(c) => { setChanged(true); openCandidate(c.id); }} inline={{ onOpenAccount: openAccount }} />;
  } else if (tab === 'calendar') {
    body = <MobileCalendar user={user} onOpenAccount={openAccount} onOpenCandidate={openCandidate} />;
  } else if (tab === 'notifications') {
    body = <MobileNotifications user={user} notices={notices} onOpenAccount={openAccount} onOpenCandidate={openCandidate} onGoStuck={goStuck} onGoApplications={goApplications} onGoApprovals={() => goTab('approvals')} onUseDesktop={onUseDesktop} />;
  } else if (tab === 'admin_home') {
    body = <MobileAdminHome user={user} onOpenAccount={openAccount} onGoStuck={goStuck} onUseDesktop={onUseDesktop} />;
  } else {
    body = <MobileApprovals user={user} onOpenAccount={openAccount} onOpenCandidate={openCandidate} onChanged={() => { approvals.reload(); notices.reload(); }} />;
  }

  return (
    <MobileGuideContext.Provider value={() => openPage('guide')}>
    <MobileFullFormContext.Provider value={setFullForm}>
    <div className="min-h-[100dvh] bg-[#F5F7FB] text-slate-900">
      <main className="pb-[calc(64px+env(safe-area-inset-bottom))]">
        {wdId !== null && <MobileWdChecklist key={wdId} id={wdId} user={user} onBack={closeWd} onChanged={() => setWdChanged(true)} />}
        {candidateId !== null && (
          <div hidden={wdId !== null}>
            <MobileCandidate key={`${candidateId}-${wdRev}`} id={candidateId} user={user} onOpenWd={setWdId} onBack={closeCandidate} onChanged={() => setChanged(true)} onUseDesktop={onUseDesktop} />
          </div>
        )}
        <div key={refreshKey} hidden={candidateId !== null || wdId !== null}>{body}</div>
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-[#E2E8F0] bg-white"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Điều hướng chính"
      >
        {navTabs.map((id) => {
          const { label, icon: Icon } = TAB_META[id];
          const adminAdd = id === 'add' && user.role === 'admin';
          const on = adminAdd ? page === 'admin_add' && candidateId === null && wdId === null : tab === id && candidateId === null && wdId === null && page === null;
          const badge = id === 'notifications' ? notices.unread : id === 'approvals' ? approvals.count : 0;
          if (id === 'add') {
            return (
              <button key={id} type="button" onClick={() => (adminAdd ? goAdd() : goTab(id))} aria-current={on ? 'page' : undefined} className="flex h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500">
                <span className="flex h-8 w-10 items-center justify-center rounded-[10px] bg-[#2563EB] text-white"><Icon className="h-5 w-5" /></span>
                <span className={on ? 'font-bold text-[#2563EB]' : ''}>{label}</span>
              </button>
            );
          }
          return (
            <button
              key={id}
              type="button"
              onClick={() => goTab(id)}
              aria-current={on ? 'page' : undefined}
              aria-label={badge > 0 ? (id === 'notifications' ? `Thông báo, ${badge} chưa đọc` : `Duyệt, ${badge} mục chờ`) : undefined}
              className={`flex h-16 flex-1 flex-col items-center justify-center gap-[3px] text-[11px] ${on ? 'font-bold text-[#2563EB]' : 'font-medium text-slate-500'}`}
            >
              <span className="relative">
                <Icon className="h-[22px] w-[22px]" />
                {badge > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-red-600 px-1 text-[10px] font-bold leading-none text-white" data-no-i18n>{badge > 99 ? '99+' : badge}</span>
                )}
              </span>
              {label}
            </button>
          );
        })}
      </nav>

      {accountOpen && <AccountSheet user={user} onClose={() => setAccountOpen(false)} onLogout={onLogout} onUseDesktop={onUseDesktop} onGoApplications={goApplications} onGoDesktopOnly={() => openPage('desktop_only')} onGoGuide={() => openPage('guide')} />}
      {fullForm !== undefined && (
        <MobileFullForm
          key={String(fullForm)}
          user={user}
          id={fullForm}
          onClose={() => setFullForm(undefined)}
          onSaved={(c) => { setFullForm(undefined); setChanged(true); setRefreshKey((k) => k + 1); setPage(null); setCandidateId(c.id); }}
        />
      )}
    </div>
    </MobileFullFormContext.Provider>
    </MobileGuideContext.Provider>
  );
};

/** Thanh trên của các màn thường (không phải Trang chủ / Số tổng). */
export const TopBar: React.FC<{ title: string; sub?: string; user: UserProfile; onOpenAccount: () => void; onBack?: () => void }> = ({ title, sub, user, onOpenAccount, onBack }) => {
  const openGuide = useOpenMobileGuide();
  return (
  <header className={`sticky top-0 z-20 flex items-center gap-2 bg-[#10205E] pb-3 pr-[18px] text-white ${onBack ? 'pl-1.5' : 'pl-[18px]'}`} style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
    {onBack && <button type="button" onClick={onBack} aria-label="Quay lại" className="flex h-11 w-11 shrink-0 items-center justify-center"><ArrowLeft className="h-[22px] w-[22px]" /></button>}
    <div className="min-w-0 flex-1">
      <h1 className="truncate text-lg font-bold leading-tight">{title}</h1>
      {sub && <p className="mt-0.5 truncate text-xs text-[#CBD5E1]">{sub}</p>}
    </div>
    {openGuide && <button type="button" onClick={openGuide} aria-label="Hướng dẫn" className="flex h-11 w-9 items-center justify-center"><HelpCircle className="h-[22px] w-[22px]" /></button>}
    <button type="button" onClick={onOpenAccount} aria-label="Tài khoản" className="flex h-11 w-11 items-center justify-center">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2563EB] font-bold" data-no-i18n>{initial(user.full_name || user.username)}</span>
    </button>
  </header>
  );
};

const AccountSheet: React.FC<{ user: UserProfile; onClose: () => void; onLogout: () => void; onUseDesktop: () => void; onGoApplications: () => void; onGoDesktopOnly: () => void; onGoGuide: () => void }> = ({ user, onClose, onLogout, onUseDesktop, onGoApplications, onGoDesktopOnly, onGoGuide }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const row = 'flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-medium active:bg-slate-100';
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end bg-slate-900/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Tài khoản" className="rounded-t-[22px] bg-white px-4 pt-2" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }} onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-300" />
        <div className="flex items-center gap-3 px-1 py-2">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#2563EB] text-lg font-bold text-white" data-no-i18n>{initial(user.full_name || user.username)}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold" data-no-i18n>{user.full_name || user.username}</div>
            <div className="text-[13px] text-slate-600">{user.role === 'admin' ? 'Admin' : <span data-no-i18n>{user.pic_code || 'PIC'}</span>}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-11 w-11 items-center justify-center text-slate-500"><X className="h-5 w-5" /></button>
        </div>
        <div className="flex items-center justify-between px-3 py-2">
          <span className="text-[15px] font-medium">Ngôn ngữ</span>
          <LangSwitch variant="pill" />
        </div>
        <button type="button" className={row} onClick={onGoGuide}><HelpCircle className="h-5 w-5 text-slate-500" />Hướng dẫn</button>
        <button type="button" className={row} onClick={onGoApplications}><Inbox className="h-5 w-5 text-slate-500" />Đơn ứng tuyển online</button>
        <button type="button" className={row} onClick={onGoDesktopOnly}><MonitorSmartphone className="h-5 w-5 text-slate-500" />Mục chỉ có trên máy tính</button>
        <button type="button" className={row} onClick={onUseDesktop}><Monitor className="h-5 w-5 text-slate-500" />Xem bản máy tính</button>
        <button type="button" className={`${row} text-red-700`} onClick={onLogout}><LogOut className="h-5 w-5" />Đăng xuất</button>
      </div>
    </div>
  );
};
