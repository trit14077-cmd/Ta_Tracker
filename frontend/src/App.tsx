// Chuyển từ OLD/src/App.tsx (M3-1): màn hình đăng nhập, khung (thanh menu kéo được, header), hộp đổi mật khẩu.
// Giữ chữ/màu/bố cục cũ. Thay dataService (Apps Script) bằng authService (Supabase Auth). Các màn hình chưa chuyển
// (M4+) vẫn hiện trong menu nhưng bị làm mờ, để người dùng quen vị trí. Bỏ: Workspace (D-09), tìm nhanh (cần M4-3).
import React, { useCallback, useState, useEffect, useMemo, useRef } from 'react';
import {
  Users, FileSpreadsheet, BarChart3, ListFilter, History, ShieldCheck, ShieldAlert,
  ClipboardCheck, ListTodo, CalendarDays, Target, Construction, Table2, SquareKanban, Search, Inbox,
  Armchair, ClipboardList, Gift, Workflow, Building2, Megaphone, Handshake, Warehouse, TrendingUp, LayoutDashboard, BriefcaseBusiness, LifeBuoy, BookOpen,
} from 'lucide-react';
import { OverviewHome } from './components/OverviewHome.tsx';
import { BTN, Loading, SEG, segBtn, CARD } from './components/ui.tsx';
import { Sidebar } from './components/shell/Sidebar.tsx';
import { Topbar, type Crumb, type Density } from './components/shell/Topbar.tsx';
import { CommandPalette } from './components/shell/CommandPalette.tsx';
import { PasswordDialog } from './components/shell/PasswordDialog.tsx';
import { parseRoute, routeOf, type NavGroup } from './components/shell/navModel.ts';
import logoUrl from './assets/the-supra-logo.png';
import { LoginScreen } from './components/LoginScreen.tsx';
// Task 37: giao diện điện thoại riêng
import { MobileLogin } from './mobile/MobileLogin.tsx';
import { MobileShell } from './mobile/MobileShell.tsx';
import { MOBILE_AUTO, NARROW_QUERY, UI_PREF_KEY, normalizePref, pickUi, prefFromSearch, type UiPref } from './mobile/mobileLogic.ts';
import { authService, canEditPic, type UserProfile } from './services/authService.ts';
import { configError } from './lib/supabase.ts';
import { canSeeTab, EXTRA_RIGHTS, SELECTABLE_TABS, staffKind } from './lib/navTabs.ts';
import { setDownloadsBlocked } from './lib/downloadGuard.ts';
import { UserAdminView } from './components/UserAdminView.tsx';
import { CandidateTableView } from './components/CandidateTableView.tsx';
import { OverviewDashboard } from './components/OverviewDashboard.tsx';
import { ReportsTabs } from './components/HrReportView.tsx';
import { FollowWdView } from './components/FollowWdView.tsx';
import { KanbanBoardView } from './components/KanbanBoardView.tsx';
import { CandidateFormView } from './components/CandidateFormView.tsx';
import { CandidateDetailModal } from './components/CandidateDetailModal.tsx';
import { TasksView } from './components/TasksView.tsx';
import { CalendarView } from './components/CalendarView.tsx';
import { TargetsView } from './components/TargetsView.tsx';
import { AlertsBell } from './components/AlertsBell.tsx';
import { TodoLoginPopup } from './components/TodoLoginPopup.tsx';
import { AuditLogView } from './components/AuditLogView.tsx';
import { RehireAdminView } from './components/RehireAdminView.tsx';
import { AuditPurgeCard } from './components/AuditPurgeCard.tsx';
import { DropdownAdminView } from './components/DropdownAdminView.tsx';
import { HrFormConfigCard } from './components/HrFormConfigCard.tsx';
import { StuckRulesCard } from './components/StuckRulesCard.tsx';
import { BriefAiCard } from './components/BriefAiCard.tsx';
import { ImportExcelView } from './components/ImportExcelView.tsx';
import { ApplicationsInbox } from './components/ApplicationsInbox.tsx';
import { SeatRequestsView } from './components/SeatRequestsView.tsx';
import { CnbObView } from './components/CnbObView.tsx';
import { BonusView, bonusTabs, type BonusTab } from './components/BonusView.tsx';
import { InterviewFlowView } from './components/InterviewFlowView.tsx';
import { JdPagesView } from './components/JdPagesView.tsx';
import { HiringOperationView } from './components/HiringOperationView.tsx';
import { HiringRequestsView } from './components/HiringRequestsView.tsx';
import { FeedbackView } from './components/FeedbackView.tsx';
import { GuideView } from './components/GuideView.tsx';
import { GuideTourProvider } from './components/GuideTour.tsx';
import { HrProfilesView } from './components/HrProfilesView.tsx';
import { CtvView } from './components/CtvView.tsx';
import { FfmView } from './components/FfmView.tsx';
import { DcHubView } from './components/DcHubView.tsx';
import { HeroKpiContext, HeroSlotContext, PageHero, PAGE_DESCRIPTIONS, type HeroKpi } from './components/PageHero.tsx';
import { applicationsService } from './services/applicationsService.ts';
import { candidateService, type CandidateRecord, type DropdownDataResponse } from './services/candidateService.ts';
import { Modal, alertDialog, confirmDialog } from './components/overlay.tsx';
import { ControlCenter } from './components/ControlCenter.tsx';
import type { FilterValues } from './services/savedFiltersService.ts';
import { clearQuery, withQuery } from './lib/routeQuery.ts';

type NavTab = 'overview' | 'candidates' | 'tasks' | 'calendar' | 'targets' | 'import_excel' | 'reports' | 'follow_wd' | 'droplist' | 'audit' | 'users' | 'seat_codes' | 'cnb_ob' | 'bonus' | 'interview_flow' | 'hiring_operation' | 'jd_pages' | 'hiring_requests' | 'hr_profiles' | 'ctv' | 'ffm' | 'dc_hub' | 'rehire' | 'help' | 'guide';

const SIDEBAR_MIN = 68; // icons only
const SIDEBAR_DEFAULT = 240;
const SIDEBAR_MAX = 340;
/** Dưới bề ngang này menu trái là ngăn kéo. */
const DRAWER_QUERY = '(max-width: 1023px)';
const clampSidebar = (w: number) => Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(w)));

const TITLES: Record<NavTab, string> = {
  overview: 'Tổng quan',
  candidates: 'Danh sách Ứng viên',
  tasks: 'Công việc',
  calendar: 'Lịch tuyển dụng',
  targets: 'Target theo kỳ',
  import_excel: 'Nhập dữ liệu Excel / CSV',
  reports: 'Báo cáo tuyển dụng theo TA',
  follow_wd: 'Follow WD: theo dõi nhân sự đã Joined',
  droplist: 'Quản trị Danh mục Drop-list',
  audit: 'Nhật ký Thay đổi (Audit Log)',
  users: 'Quản trị Tài khoản Người dùng',
  seat_codes: 'Mã ghế (tạo và cấp mã)',
  cnb_ob: 'Chốt OB / CnB (chốt danh sách ngày 25, kiểm hồ sơ)',
  bonus: 'Bonus hàng tháng (Referral, Sign-on, TA)',
  interview_flow: 'Interview Flow: quy trình tuyển dụng và ma trận phỏng vấn',
  hiring_operation: 'Hiring Operation: JD và điều kiện từng vị trí theo site',
  jd_pages: 'Trang tuyển dụng theo JD',
  hiring_requests: 'Yêu cầu tuyển dụng theo phòng ban (khối văn phòng / quản lý)',
  hr_profiles: 'Hồ sơ nhân sự: thông tin nhân sự và checklist WD của người đã Joined',
  ctv: 'CTV: danh sách, hồ sơ, hiệu quả và trả tiền cho cộng tác viên',
  ffm: 'FFM: tỷ lệ lấp vị trí theo tuần, tổng hợp và so theo tháng',
  dc_hub: 'DC Hub: hub và nhân sự theo từng DC',
  rehire: 'Không tuyển lại: danh sách ứng viên không nên tuyển lại',
  help: 'Help / Góp ý: báo lỗi, góp ý và hỏi đáp để cải thiện hệ thống',
  guide: 'Hướng dẫn: cách dùng từng tab và dữ liệu đi từ đâu đến đâu',
};
const ADMIN_TABS: NavTab[] = ['import_excel', 'dc_hub', 'droplist', 'users', 'rehire'];
/** Màn hình ghi trên địa chỉ; tên lạ thì bỏ qua. */
function tabFromHash(): { tab: NavTab; child?: string } | null {
  const r = parseRoute(window.location.hash);
  return r && r.tab in TITLES ? { tab: r.tab as NavTab, child: r.child } : null;
}

const OVERVIEW_TABS = [{ id: 'control', label: 'Điều hành' }, { id: 'today', label: 'Việc hôm nay' }];
/** Tab con ghi trên địa chỉ. */
const childOf = (tab: NavTab, bonus?: string, overview?: string) => (tab === 'bonus' ? bonus : tab === 'overview' ? overview : undefined);

export default function App() {
  const [sidebarW, setSidebarW] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('ta_sidebar_w'));
      return v ? clampSidebar(v) : SIDEBAR_DEFAULT;
    } catch {
      return SIDEBAR_DEFAULT;
    }
  });
  const [sidebarDragging, setSidebarDragging] = useState(false);
  const sidebarCollapsed = sidebarW <= 110;
  const saveSidebarW = (w: number) => {
    try {
      localStorage.setItem('ta_sidebar_w', String(w));
    } catch {
      // storage may be blocked; the width just is not remembered
    }
  };
  const startSidebarDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    setSidebarDragging(true);
    const move = (ev: PointerEvent) => setSidebarW(ev.clientX < 120 ? SIDEBAR_MIN : clampSidebar(ev.clientX));
    const up = (ev: PointerEvent) => {
      handle.releasePointerCapture(e.pointerId);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      setSidebarDragging(false);
      saveSidebarW(ev.clientX < 120 ? SIDEBAR_MIN : clampSidebar(ev.clientX));
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
  };
  const toggleSidebar = () => {
    const w = sidebarCollapsed ? SIDEBAR_DEFAULT : SIDEBAR_MIN;
    setSidebarW(w);
    saveSidebarW(w);
  };
  // Điện thoại (<768px): menu trái thành ngăn kéo ẩn mặc định, mở bằng nút ☰ ở thanh trên.
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(NARROW_QUERY).matches);
  const [navOpen, setNavOpen] = useState(false);
  // Tablet (dưới 1024px) cũng dùng ngăn kéo: cột menu cố định chiếm mất một phần ba bề ngang.
  const [navDrawer, setNavDrawer] = useState(() => window.matchMedia(DRAWER_QUERY).matches);
  const closeNav = useCallback(() => setNavOpen(false), []);
  useEffect(() => {
    const narrow = window.matchMedia(NARROW_QUERY);
    const drawer = window.matchMedia(DRAWER_QUERY);
    const onChange = () => {
      setIsMobile(narrow.matches);
      setNavDrawer(drawer.matches);
      if (!drawer.matches) setNavOpen(false);
    };
    narrow.addEventListener('change', onChange);
    drawer.addEventListener('change', onChange);
    return () => { narrow.removeEventListener('change', onChange); drawer.removeEventListener('change', onChange); };
  }, []);
  // Mật độ dòng của mọi bảng: gọn / vừa / rộng, nhớ trên máy.
  const [density, setDensityState] = useState<Density>(() => {
    try { const v = localStorage.getItem('ta_density'); return v === 'compact' || v === 'relaxed' ? v : 'normal'; } catch { return 'normal'; }
  });
  const setDensity = (d: Density) => {
    setDensityState(d);
    try { localStorage.setItem('ta_density', d); } catch { /* không nhớ được thì thôi */ }
  };
  // Tìm nhanh toàn app: Ctrl+K (⌘K).
  const [showSearch, setShowSearch] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        // Đang mở cửa sổ khác thì không chồng thêm ô tìm lên.
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
        e.preventDefault();
        setShowSearch(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Task 37: màn hẹp dùng giao diện điện thoại riêng; người dùng chọn "Xem bản máy tính" thì nhớ lại.
  // ?ui=mobile | desktop | auto trên link ghi đè (để thử trước khi bật tự chuyển – xem MOBILE_AUTO).
  const [uiPref, setUiPrefState] = useState<UiPref>(() => {
    const fromUrl = prefFromSearch(window.location.search);
    try {
      if (fromUrl) localStorage.setItem(UI_PREF_KEY, fromUrl);
      return fromUrl ?? normalizePref(localStorage.getItem(UI_PREF_KEY));
    } catch {
      return fromUrl ?? 'auto';
    }
  });
  const setUiPref = (p: UiPref) => {
    setUiPrefState(p);
    try {
      localStorage.setItem(UI_PREF_KEY, p);
    } catch {
      // storage may be blocked; the choice lasts until reload
    }
    window.scrollTo(0, 0);
  };
  const uiKind = pickUi(isMobile, uiPref);
  // Đang xem bản máy tính trên màn hẹp: cho quay lại bản điện thoại (chỉ khi bản điện thoại đã mở cho người này)
  const canUseMobileUi = isMobile && uiKind === 'desktop' && (MOBILE_AUTO || uiPref === 'desktop');

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [startupError, setStartupError] = useState<string>('');

  const [dropdowns, setDropdowns] = useState<DropdownDataResponse>({
    lists: {},
    pics: [],
    subSourceMapping: {},
    regionToLocations: {},
    locationToSites: {},
  });
  const loadDropdowns = async () => {
    try {
      const dd = await candidateService.getDropdowns();
      setDropdowns(dd);
    } catch {
      // fallback
    }
  };
  useEffect(() => {
    if (user) loadDropdowns();
  }, [user]);

  // Login form state
  const [loginUsername, setLoginUsername] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [loginError, setLoginError] = useState<string>('');
  const [loggingIn, setLoggingIn] = useState<boolean>(false);

  // Change password modal state
  const [showPasswordModal, setShowPasswordModal] = useState<boolean>(false);

  // Màn hình đang mở nằm trên địa chỉ (#/candidates, #/bonus/referral): tải lại trang vẫn ở đúng chỗ, nút Back dùng được.
  const [activeTab, setActiveTab] = useState<NavTab>(() => tabFromHash()?.tab ?? 'overview');
  const [bonusTab, setBonusTab] = useState<BonusTab | undefined>(() => tabFromHash()?.child as BonusTab | undefined);
  /** Tổng quan: Điều hành (mặc định) hoặc Việc hôm nay (#/overview/today). */
  const [overviewTab, setOverviewTab] = useState<'today' | undefined>(() => (tabFromHash()?.tab === 'overview' && tabFromHash()?.child === 'today' ? 'today' : undefined));
  const signedIn = Boolean(user);
  useEffect(() => {
    if (!signedIn) return;
    const want = routeOf(activeTab, childOf(activeTab, bonusTab, overviewTab));
    if (window.location.hash.split('?')[0] === want) return;
    // Lần đầu vào app chưa có địa chỉ màn hình thì thay tại chỗ, không thêm một bước Back thừa.
    if (parseRoute(window.location.hash)) window.history.pushState(null, '', withQuery(want));
    else window.history.replaceState(null, '', withQuery(want));
  }, [signedIn, activeTab, bonusTab, overviewTab]);
  const currentRoute = useRef('');
  useEffect(() => { currentRoute.current = routeOf(activeTab, childOf(activeTab, bonusTab, overviewTab)); }, [activeTab, bonusTab, overviewTab]);
  useEffect(() => {
    const onRoute = () => {
      const stay = () => window.history.pushState(null, '', withQuery(currentRoute.current));
      // Đang mở cửa sổ (form, chi tiết...): nút Back chỉ đóng cửa sổ đó, không đổi màn. Form có thay đổi chưa lưu vẫn hỏi lại.
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        stay();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return;
      }
      const r = tabFromHash();
      if (!r) {
        if (window.location.hash.startsWith('#/')) stay();
        return;
      }
      setActiveTab(r.tab);
      if (r.tab === 'bonus') setBonusTab(r.child as BonusTab | undefined);
      if (r.tab === 'overview') setOverviewTab(r.child === 'today' ? 'today' : undefined);
    };
    window.addEventListener('popstate', onRoute);
    return () => window.removeEventListener('popstate', onRoute);
  }, []);
  // Quyền xem tab (0083) và hạn chế tải file của Intern.
  useEffect(() => {
    if (!user) return;
    setDownloadsBlocked(staffKind(user) === 'intern');
    // Tab chỉ dành cho Admin mở bằng địa chỉ dán vào thì cũng đưa về màn đầu tiên được xem.
    const adminOnly = ADMIN_TABS.includes(activeTab) && user.role !== 'admin' && !(activeTab === 'users' && user.can_create_interns);
    if (adminOnly || ([...SELECTABLE_TABS, ...EXTRA_RIGHTS].some((t) => t.id === activeTab) && !canSeeTab(user, activeTab))) {
      setActiveTab((SELECTABLE_TABS.find((t) => canSeeTab(user, t.id))?.id ?? 'guide') as NavTab);
    }
  }, [user, activeTab]);
  // Thẻ số trên đầu trang (PageHero) do màn hình đang mở đưa lên qua useHeroKpis.
  const [heroKpis, setHeroKpis] = useState<HeroKpi[] | undefined>(undefined);
  // Chỗ trống trong đầu trang (vd. 6 thẻ bước tuyển màn Ứng viên đặt lên ảnh nền như Tổng quan).
  const [heroSlotEl, setHeroSlotEl] = useState<HTMLDivElement | null>(null);
  const [heroTitleSlotEl, setHeroTitleSlotEl] = useState<HTMLDivElement | null>(null);
  const [heroFilled, setHeroFilled] = useState(false);
  const heroSlot = useMemo(() => ({ el: heroSlotEl, titleEl: heroTitleSlotEl, setFilled: setHeroFilled }), [heroSlotEl, heroTitleSlotEl]);
  // Danh sách ứng viên: kiểu xem Bảng / Kanban (nhớ trong trình duyệt như hệ cũ, khóa 'supra.candidateView').
  const [candView, setCandView] = useState<'table' | 'kanban'>(() => {
    try {
      return localStorage.getItem('supra.candidateView') === 'kanban' ? 'kanban' : 'table';
    } catch {
      return 'table';
    }
  });
  const chooseCandView = (v: 'table' | 'kanban') => {
    setCandView(v);
    try {
      localStorage.setItem('supra.candidateView', v);
    } catch {
      // storage may be blocked; the choice just is not remembered
    }
  };
  const showKanban = candView === 'kanban';
  // Kanban: ô tìm (hệ cũ dùng ô tìm trên thanh đầu trang), form sửa hồ sơ mở từ thẻ, khóa để tải lại sau khi lưu.
  const [kanbanSearch, setKanbanSearch] = useState('');
  const [kanbanKey, setKanbanKey] = useState(0);
  const [kanbanForm, setKanbanForm] = useState<CandidateRecord | null>(null);
  const [kanbanFormDirty, setKanbanFormDirty] = useState(false);
  // "Ứng tuyển online" (M7-3, như hệ cũ): hộp hồ sơ ứng viên gửi qua form công khai + số hồ sơ mới trên nút
  const [showApplications, setShowApplications] = useState(false);
  const [newApplications, setNewApplications] = useState(0);
  const [candListKey, setCandListKey] = useState(0);
  // Task 28: chuông / trang chủ mở bảng ứng viên ở sẵn bộ lọc hồ sơ kẹt (bảng mới, sắp theo số ngày kẹt)
  const [candStuck, setCandStuck] = useState<'' | 'stuck' | 'treo'>('');
  // Trung tâm điều hành mở danh sách ứng viên đã lọc sẵn theo kho / vị trí
  const [candPreset, setCandPreset] = useState<Partial<FilterValues> | undefined>(undefined);
  const openFilteredList = (f: Partial<FilterValues>) => {
    setCandPreset(f);
    setCandView('table');
    setCandListKey((k) => k + 1);
    setActiveTab('candidates');
  };
  const openStuckList = (level: 'stuck' | 'treo' = 'stuck') => {
    setCandStuck(level);
    setCandView('table');
    setCandListKey((k) => k + 1);
    setActiveTab('candidates');
  };
  // rời trang ứng viên thì bỏ bộ lọc dựng sẵn (bảng đang mở giữ bộ lọc của nó; lần dựng lại sau không tự lọc kẹt)
  useEffect(() => {
    if (activeTab !== 'candidates') { setCandStuck(''); setCandPreset(undefined); }
  }, [activeTab]);
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    applicationsService.countApplications().then((c) => setNewApplications(c.new || 0), () => undefined);
  }, [userId]);
  // Mở hồ sơ từ Công việc / Lịch (hệ cũ: openCandidateById): cửa sổ chi tiết, "Sửa" mở form, "Lưu trữ" như danh sách.
  const [openDetail, setOpenDetail] = useState<CandidateRecord | null>(null);
  const [openError, setOpenError] = useState('');
  const openCandidateById = async (id: number) => {
    if (!id) return;
    try {
      setOpenError('');
      setOpenDetail(await candidateService.getCandidate(id));
    } catch (e) {
      void alertDialog(e instanceof Error ? e.message : 'Không mở được hồ sơ.');
    }
  };
  const closeKanbanForm = async () => {
    if (kanbanFormDirty && !(await confirmDialog('Có thay đổi chưa lưu. Đóng cửa sổ và bỏ các thay đổi?'))) return;
    setKanbanFormDirty(false);
    setKanbanForm(null);
  };

  useEffect(() => {
    (async () => {
      try {
        const me = await authService.getMe();
        setUser(me);
      } catch (err: unknown) {
        setUser(null);
        setStartupError(err instanceof Error ? err.message : '');
      } finally {
        setAuthChecking(false);
      }
    })();
    // Phiên hết hạn / đăng xuất ở tab khác => về màn hình đăng nhập
    return authService.onSignedOut(() => { clearQuery(); setUser(null); });
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setStartupError('');
    setLoggingIn(true);
    try {
      const me = await authService.login(loginUsername.trim(), loginPassword);
      setUser(me);
      setActiveTab('overview');
      setLoginPassword('');
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await authService.logout();
    setUser(null);
    setActiveTab('overview');
  };

  if (authChecking) {
    return (
      <div className="app-ui flex min-h-dvh items-center justify-center bg-ice"><Loading>Đang khởi tạo phiên làm việc THE SUPRA - RECRUITMENT...</Loading></div>
    );
  }

  // 1. Unauthenticated Login Screen
  if (!user) {
    const shownError = configError || loginError || startupError;
    if (uiKind === 'mobile') {
      return (
        <MobileLogin
          username={loginUsername}
          password={loginPassword}
          onUsernameChange={setLoginUsername}
          onPasswordChange={setLoginPassword}
          onSubmit={handleLogin}
          error={shownError || undefined}
          loggingIn={loggingIn}
          disabled={!!configError}
          onUseDesktop={() => setUiPref('desktop')}
        />
      );
    }
    return (
      <LoginScreen
        username={loginUsername}
        password={loginPassword}
        onUsernameChange={setLoginUsername}
        onPasswordChange={setLoginPassword}
        onSubmit={handleLogin}
        error={shownError || undefined}
        loggingIn={loggingIn}
        disabled={!!configError}
      />
    );
  }

  if (uiKind === 'mobile') {
    return <MobileShell user={user} onLogout={handleLogout} onUseDesktop={() => setUiPref('desktop')} />;
  }

  const navItems: { id: NavTab; label: string; icon: React.FC<{ className?: string }>; adminOnly?: boolean }[] = [
    { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
    { id: 'candidates', label: 'Ứng viên', icon: Users },
    { id: 'tasks', label: 'Công việc', icon: ListTodo },
    { id: 'calendar', label: 'Lịch', icon: CalendarDays },
    { id: 'targets', label: 'Chỉ tiêu', icon: Target },
    { id: 'hiring_requests', label: 'Yêu cầu tuyển dụng', icon: BriefcaseBusiness },
    { id: 'hr_profiles', label: 'Hồ sơ nhân sự', icon: ClipboardList },
    { id: 'import_excel', label: 'Nhập Excel', icon: FileSpreadsheet, adminOnly: true },
    { id: 'reports', label: 'Báo cáo', icon: BarChart3 },
    { id: 'follow_wd', label: 'Theo dõi WD', icon: ClipboardCheck },
    { id: 'seat_codes', label: 'Mã ghế', icon: Armchair },
    { id: 'cnb_ob', label: 'Chốt OB / CnB', icon: ClipboardList },
    { id: 'bonus', label: 'Bonus', icon: Gift },
    { id: 'interview_flow', label: 'Interview Flow', icon: Workflow },
    { id: 'hiring_operation', label: 'Hiring Operation', icon: Building2 },
    { id: 'jd_pages', label: 'Trang tuyển dụng', icon: Megaphone },
    { id: 'ctv', label: 'CTV', icon: Handshake },
    { id: 'ffm', label: 'FFM', icon: TrendingUp },
    { id: 'dc_hub', label: 'DC Hub', icon: Warehouse, adminOnly: true },
    { id: 'droplist', label: 'Drop-list', icon: ListFilter, adminOnly: true },
    { id: 'audit', label: 'Nhật ký', icon: History },
    { id: 'users', label: 'Tài khoản', icon: ShieldCheck, adminOnly: true },
    { id: 'rehire', label: 'Không tuyển lại', icon: ShieldAlert, adminOnly: true },
    { id: 'guide', label: 'Hướng dẫn', icon: BookOpen },
    { id: 'help', label: 'Help / Góp ý', icon: LifeBuoy },
  ];
  const navLabel = navItems.find((n) => n.id === activeTab)?.label ?? TITLES[activeTab];
  const visibleNavItems = navItems.filter((item) => (!item.adminOnly || user.role === 'admin' || (item.id === 'users' && Boolean(user.can_create_interns))) && (item.adminOnly || canSeeTab(user, item.id)));
  // 5 nhóm theo mockup task 32 (menu gom nhóm, thay cho danh sách phẳng 17 mục).
  const NAV_GROUPS: { title: string; ids: NavTab[] }[] = [
    { title: 'Tuyển dụng', ids: ['overview', 'candidates', 'tasks', 'calendar', 'follow_wd', 'targets', 'hiring_requests', 'hr_profiles'] },
    { title: 'Vận hành', ids: ['interview_flow', 'hiring_operation', 'jd_pages', 'seat_codes', 'cnb_ob', 'dc_hub'] },
    { title: 'Tiền thưởng và CTV', ids: ['bonus', 'ctv'] },
    { title: 'Báo cáo', ids: ['reports', 'ffm'] },
    { title: 'Cài đặt', ids: ['import_excel', 'droplist', 'rehire', 'audit', 'users'] },
    { title: 'Hỗ trợ', ids: ['guide', 'help'] },
  ];
  const navGroups: NavGroup[] = NAV_GROUPS
    .map((group) => ({
      title: group.title,
      items: group.ids.map((id) => visibleNavItems.find((item) => item.id === id)).filter((item): item is (typeof navItems)[number] => Boolean(item)).map((item) => ({
        id: item.id,
        label: item.label,
        icon: item.icon,
        keywords: TITLES[item.id],
        badge: item.id === 'candidates' ? newApplications : undefined,
        children: item.id === 'bonus' ? bonusTabs(user.role === 'admin') : item.id === 'overview' ? OVERVIEW_TABS : undefined,
      })),
    }))
    .filter((group) => group.items.length > 0);
  const openScreen = (id: string, child?: string) => {
    setActiveTab(id as NavTab);
    if (id === 'bonus') setBonusTab(child as BonusTab | undefined);
    if (id === 'overview') setOverviewTab(child === 'today' ? 'today' : undefined);
    setNavOpen(false);
  };
  const activeGroup = navGroups.find((g) => g.items.some((it) => it.id === activeTab));
  const activeSubs: { id: string; label: string }[] = activeTab === 'bonus' ? bonusTabs(user.role === 'admin') : activeTab === 'overview' ? OVERVIEW_TABS : [];
  const activeSub = activeSubs.find((t) => t.id === childOf(activeTab, bonusTab, overviewTab)) ?? activeSubs[0];
  const crumbs: Crumb[] = [
    ...(activeGroup && activeTab !== 'overview' ? [{ label: activeGroup.title }] : []),
    { label: navLabel, onClick: activeSub ? () => openScreen(activeTab) : undefined },
    ...(activeSub ? [{ label: activeSub.label }] : []),
  ];
  const roleLabel = user.role === 'admin' ? 'Admin' : user.pic_code || 'PIC';

  // Màn Ứng viên: nút "Ứng tuyển online" + kiểu xem Bảng / Kanban, đặt chung hàng công cụ của bảng.
  const candControls = (
    <>
      <button
        type="button"
        onClick={() => setShowApplications(true)}
        className={BTN.outline}
      >
        <Inbox className="w-3.5 h-3.5" /> Ứng tuyển online
        {newApplications > 0 && (
          <span className="ml-0.5 min-w-[18px] px-1.5 py-0.5 rounded-full bg-red-600 text-white text-xs leading-none" data-no-i18n>
            {newApplications > 99 ? '99+' : newApplications}
          </span>
        )}
      </button>
      <div role="tablist" aria-label="Kiểu xem danh sách ứng viên" className={SEG}>
        {([
          ['table', 'Bảng', Table2],
          ['kanban', 'Kanban', SquareKanban],
        ] as const).map(([key, label, Icon]) => {
          const on = (key === 'kanban') === showKanban;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => chooseCandView(key)}
              className={segBtn(on)}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          );
        })}
      </div>
    </>
  );
  const kanbanSearchBox = (
    <label className="inline-flex items-center gap-2.5 h-9 px-3 bg-white border border-line-strong rounded-lg min-w-0 w-full focus-within:border-steel">
      <Search className="w-4 h-4 text-slate-500 shrink-0" />
      <input
        value={kanbanSearch}
        onChange={(e) => setKanbanSearch(e.target.value)}
        placeholder="Tìm mã, tên, SĐT…"
        className="w-full min-w-0 text-sm text-slate-900 outline-none bg-transparent"
      />
    </label>
  );

  return (
    <div className="app-ui flex min-h-dvh bg-ice text-ink" data-density={density}>
      <Sidebar
        groups={navGroups}
        activeId={activeTab}
        activeChild={activeSub?.id}
        onSelect={openScreen}
        logoUrl={logoUrl}
        user={{ name: user.full_name || user.username, role: user.role === 'admin' ? 'Admin' : 'PIC', code: user.pic_code }}
        drawer={navDrawer}
        open={navOpen}
        onClose={closeNav}
        hidden={sidebarCollapsed}
        width={sidebarW}
        resizing={sidebarDragging}
        onResizeStart={startSidebarDrag}
        onToggle={toggleSidebar}
      />

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          crumbs={crumbs}
          note={activeTab === 'ffm' ? PAGE_DESCRIPTIONS.ffm : undefined}
          onHome={activeTab !== 'overview' && canSeeTab(user, 'overview') ? () => openScreen('overview') : undefined}
          onMenu={navDrawer ? () => setNavOpen(true) : sidebarCollapsed ? toggleSidebar : undefined}
          onSearch={() => setShowSearch(true)}
          alerts={
            <>
              <AlertsBell dark onOpenCandidate={openCandidateById} onGoTasks={() => setActiveTab('tasks')} onGoRehire={user.role === 'admin' ? () => setActiveTab('rehire') : undefined} onGoStuck={() => openStuckList('stuck')} />
              <TodoLoginPopup userId={user.id} onGoTasks={() => setActiveTab('tasks')} />
            </>
          }
          username={user.username}
          roleLabel={roleLabel}
          density={density}
          onDensity={setDensity}
          onPassword={() => setShowPasswordModal(true)}
          onLogout={() => void handleLogout()}
          onMobileUi={canUseMobileUi ? () => setUiPref('mobile') : undefined}
        >
          {/* Ô tìm của màn Ứng viên (điện thoại: nằm trong thanh công cụ vì thanh này hẹp). */}
          {activeTab === 'candidates' && !isMobile ? (showKanban ? kanbanSearchBox : <div ref={setHeroTitleSlotEl} />) : undefined}
        </Topbar>

        <HeroKpiContext.Provider value={setHeroKpis}>
        <HeroSlotContext.Provider value={heroSlot}>
        <GuideTourProvider userKey={user.username} activeTab={activeTab} onOpenTab={(id) => setActiveTab(id as NavTab)}>
        <main className="app-main flex-1 p-3 md:p-6 overflow-y-auto">
          {activeTab !== 'overview' && activeTab !== 'follow_wd' && activeTab !== 'targets' && <PageHero title={navLabel} description={PAGE_DESCRIPTIONS[activeTab]} kpis={heroKpis} slotRef={setHeroSlotEl} filled={heroFilled} compact={activeTab === 'candidates' || activeTab === 'ffm'} />}
          {activeTab === 'overview' && overviewTab !== 'today' ? (
            <ControlCenter user={user} dropdowns={dropdowns} onNavigate={(tab) => setActiveTab(tab)} onOpenCandidate={openCandidateById} onOpenStuck={openStuckList} onOpenList={openFilteredList} />
          ) : activeTab === 'overview' ? (
            <OverviewHome user={user} onNavigate={(tab) => setActiveTab(tab)} onOpenCandidate={openCandidateById} onOpenStuck={openStuckList} />
          ) : activeTab === 'users' && (user.role === 'admin' || user.can_create_interns) ? (
            <UserAdminView currentUserId={user.id} limited={user.role !== 'admin'} />
          ) : activeTab === 'candidates' ? (
            <div className="space-y-3">
              {showKanban && (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {isMobile && kanbanSearchBox}
                  {candControls}
                </div>
              )}
              {showApplications && (
                <ApplicationsInbox
                  user={user}
                  dropdowns={dropdowns}
                  onClose={() => setShowApplications(false)}
                  onCandidateCreated={() => {
                    setCandListKey((k) => k + 1);
                    setKanbanKey((k) => k + 1);
                  }}
                  onCountChange={setNewApplications}
                />
              )}
              {showKanban ? (
                <KanbanBoardView
                  key={`kanban-${kanbanKey}`}
                  user={user}
                  dropdowns={dropdowns}
                  globalSearch={kanbanSearch}
                  onEditCandidate={(c) => setKanbanForm(c)}
                />
              ) : (
                <CandidateTableView
                  key={`table-${candListKey}`}
                  user={user}
                  dropdowns={dropdowns}
                  globalSearch=""
                  onRefreshDropdowns={loadDropdowns}
                  initialStuck={candStuck}
                  initialFilters={candPreset}
                  toolbarExtra={candControls}
                  onImportExcel={() => setActiveTab('import_excel')}
                />
              )}
            </div>
          ) : activeTab === 'tasks' ? (
            <TasksView user={user} onOpenCandidate={openCandidateById} />
          ) : activeTab === 'calendar' ? (
            <CalendarView user={user} dropdowns={dropdowns} onOpenCandidate={openCandidateById} />
          ) : activeTab === 'targets' ? (
            <TargetsView user={user} dropdowns={dropdowns} />
          ) : activeTab === 'import_excel' && user.role === 'admin' ? (
            <ImportExcelView onImportSuccess={() => {}} />
          ) : activeTab === 'droplist' && user.role === 'admin' ? (
            <>
              <DropdownAdminView dropdowns={dropdowns} onRefresh={loadDropdowns} />
              <HrFormConfigCard />
              <StuckRulesCard />
              <BriefAiCard />
            </>
          ) : activeTab === 'rehire' && user.role === 'admin' ? (
            <RehireAdminView onOpenCandidate={openCandidateById} />
          ) : activeTab === 'audit' ? (
            <div className="space-y-4">
              <AuditLogView />
              {user.role === 'admin' && <AuditPurgeCard />}
            </div>
          ) : activeTab === 'reports' ? (
            <ReportsTabs isAdmin={user.role === 'admin'}><OverviewDashboard user={user} dropdowns={dropdowns} onOpenCandidate={openCandidateById} /></ReportsTabs>
          ) : activeTab === 'follow_wd' ? (
            <FollowWdView user={user} dropdowns={dropdowns} />
          ) : activeTab === 'seat_codes' ? (
            <SeatRequestsView user={user} dropdowns={dropdowns} />
          ) : activeTab === 'cnb_ob' ? (
            <CnbObView user={user} dropdowns={dropdowns} onOpenCandidate={openCandidateById} />
          ) : activeTab === 'bonus' ? (
            <BonusView user={user} onOpenCandidate={openCandidateById} tab={bonusTab} onTab={setBonusTab} />
          ) : activeTab === 'interview_flow' ? (
            <InterviewFlowView user={user} />
          ) : activeTab === 'hiring_operation' ? (
            <HiringOperationView user={user} dropdowns={dropdowns} />
          ) : activeTab === 'jd_pages' ? (
            canSeeTab(user, 'jd_pages') ? <JdPagesView user={user} dropdowns={dropdowns} /> : null
          ) : activeTab === 'hiring_requests' ? (
            <HiringRequestsView user={user} />
          ) : activeTab === 'hr_profiles' ? (
            <HrProfilesView user={user} />
          ) : activeTab === 'ctv' ? (
            <CtvView user={user} />
          ) : activeTab === 'ffm' ? (
            <FfmView user={user} dropdowns={dropdowns} onOpenList={openFilteredList} />
          ) : activeTab === 'dc_hub' && user.role === 'admin' ? (
            <DcHubView />
          ) : activeTab === 'guide' ? (
            <GuideView user={user} labels={Object.fromEntries(navItems.filter((n) => n.id !== 'jd_pages' || canSeeTab(user, 'jd_pages')).map((n) => [n.id, n.label]))} onOpenTab={(id) => setActiveTab(id as NavTab)} />
          ) : activeTab === 'help' ? (
            <FeedbackView user={user} />
          ) : (
            <div className={`${CARD} p-8 text-center text-xs text-slate-600 space-y-2`}>
              <Construction className="w-8 h-8 text-slate-500 mx-auto" />
              <div className="text-sm font-semibold text-slate-800">{TITLES[activeTab]}</div>
              <p>Màn hình này đang được chuyển sang hệ thống mới. Trong thời gian chuyển đổi, vui lòng tiếp tục dùng hệ thống cũ.</p>
            </div>
          )}
        </main>
        </GuideTourProvider>
        </HeroSlotContext.Provider>
        </HeroKpiContext.Provider>
      </div>

      {/* Form sửa hồ sơ mở từ Kanban, Công việc, Lịch */}
      {kanbanForm && (
        <Modal onClose={closeKanbanForm} label="Hồ sơ ứng viên" size="2xl" align="top" dismissable={false} className="!bg-ice">
<CandidateFormView
              user={user}
              dropdowns={dropdowns}
              editingCandidate={kanbanForm}
              onDirtyChange={setKanbanFormDirty}
              onSaved={() => {
                setKanbanFormDirty(false);
                setKanbanForm(null);
                setKanbanKey((k) => k + 1);
              }}
              onCancel={closeKanbanForm}
              onRefreshDropdowns={loadDropdowns}
            />
</Modal>
      )}

      {openDetail && (
        <CandidateDetailModal
          candidate={openDetail}
          user={user}
          canEdit={canEditPic(user, openDetail.pic)}
          error={openError}
          onClose={() => setOpenDetail(null)}
          onDeleted={() => {
            setOpenDetail(null);
            setCandListKey((k) => k + 1);
            setKanbanKey((k) => k + 1);
          }}
          onEdit={() => {
            setKanbanForm(openDetail);
            setOpenDetail(null);
          }}
        />
      )}

      {showPasswordModal && <PasswordDialog username={user.username} onClose={() => setShowPasswordModal(false)} />}
      {showSearch && (
        <CommandPalette
          groups={navGroups}
          withCandidates={canSeeTab(user, 'candidates')}
          onClose={() => setShowSearch(false)}
          onOpenScreen={openScreen}
          onOpenCandidate={(id) => void openCandidateById(id)}
        />
      )}
    </div>
  );
}
