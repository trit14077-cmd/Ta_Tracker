// Chuyển từ OLD/src/App.tsx (M3-1): màn hình đăng nhập, khung (thanh menu kéo được, header), hộp đổi mật khẩu.
// Giữ chữ/màu/bố cục cũ. Thay dataService (Apps Script) bằng authService (Supabase Auth). Các màn hình chưa chuyển
// (M4+) vẫn hiện trong menu nhưng bị làm mờ, để người dùng quen vị trí. Bỏ: Workspace (D-09), tìm nhanh (cần M4-3).
import React, { useState, useEffect, useMemo } from 'react';
import { LangSwitch, useLang } from './i18n.tsx';
import {
  Users, FileSpreadsheet, BarChart3, ListFilter, History, ShieldCheck, ShieldAlert, LogOut, KeyRound,
  ClipboardCheck, ChevronsLeft, Menu, ListTodo, CalendarDays, Target, Construction, Table2, SquareKanban, Search, Inbox,
  Armchair, ClipboardList, Gift, Workflow, Building2, Handshake, Warehouse, TrendingUp, ChevronDown, LayoutDashboard, Smartphone, BriefcaseBusiness, LifeBuoy, BookOpen,
} from 'lucide-react';
import { OverviewHome } from './components/OverviewHome.tsx';
import { SEG, segBtn } from './components/ui.tsx';
import logoUrl from './assets/the-supra-logo.png';
import { LoginScreen } from './components/LoginScreen.tsx';
// Task 37: giao diện điện thoại riêng
import { MobileLogin } from './mobile/MobileLogin.tsx';
import { MobileShell } from './mobile/MobileShell.tsx';
import { MOBILE_AUTO, NARROW_QUERY, UI_PREF_KEY, normalizePref, pickUi, prefFromSearch, type UiPref } from './mobile/mobileLogic.ts';
import { authService, canEditPic, type UserProfile } from './services/authService.ts';
import { configError } from './lib/supabase.ts';
import { canSeeTab, SELECTABLE_TABS, staffKind } from './lib/navTabs.ts';
import { setDownloadsBlocked } from './lib/downloadGuard.ts';
import { UserAdminView } from './components/UserAdminView.tsx';
import { CandidateTableView } from './components/CandidateTableView.tsx';
import { OverviewDashboard } from './components/OverviewDashboard.tsx';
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

type NavTab = 'overview' | 'candidates' | 'tasks' | 'calendar' | 'targets' | 'import_excel' | 'reports' | 'follow_wd' | 'droplist' | 'audit' | 'users' | 'seat_codes' | 'cnb_ob' | 'bonus' | 'interview_flow' | 'hiring_operation' | 'hiring_requests' | 'hr_profiles' | 'ctv' | 'ffm' | 'dc_hub' | 'rehire' | 'help' | 'guide';

const SIDEBAR_MIN = 68; // icons only
const SIDEBAR_DEFAULT = 240;
const SIDEBAR_MAX = 340;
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
  hiring_requests: 'Yêu cầu tuyển dụng theo phòng ban (khối văn phòng / quản lý)',
  hr_profiles: 'Hồ sơ nhân sự: thông tin nhân sự và checklist WD của người đã Joined',
  ctv: 'CTV: danh sách, hồ sơ, hiệu quả và trả tiền cho cộng tác viên',
  ffm: 'FFM: tỷ lệ lấp vị trí theo tuần, tổng hợp và so theo tháng',
  dc_hub: 'DC Hub: hub và nhân sự theo từng DC',
  rehire: 'Không tuyển lại: danh sách ứng viên không nên tuyển lại',
  help: 'Help / Góp ý: báo lỗi, góp ý và hỏi đáp để cải thiện hệ thống',
  guide: 'Hướng dẫn: cách dùng từng tab và dữ liệu đi từ đâu đến đâu',
};
// Màn hình đã chuyển sang hệ mới. Các mục khác hiện mờ cho tới khi chuyển xong (IMPLEMENTATION_TASKS M4–M7).
const READY: NavTab[] = ['overview', 'users', 'candidates', 'tasks', 'calendar', 'targets', 'reports', 'follow_wd', 'audit', 'droplist', 'import_excel', 'seat_codes', 'cnb_ob', 'bonus', 'interview_flow', 'hiring_operation', 'hiring_requests', 'hr_profiles', 'ctv', 'ffm', 'dc_hub', 'rehire', 'help', 'guide'];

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
  // Nhóm menu bấm để mở/đóng. Chưa bấm lần nào thì nhóm chứa tab đang mở sẽ mở sẵn.
  const [navGroupState, setNavGroupState] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY);
    const onChange = () => {
      setIsMobile(mq.matches);
      if (!mq.matches) setNavOpen(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const collapsed = !isMobile && sidebarCollapsed;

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
  const [accountOpen, setAccountOpen] = useState(false);
  const [currPass, setCurrPass] = useState<string>('');
  const [newPass, setNewPass] = useState<string>('');
  const [confirmPass, setConfirmPass] = useState<string>('');
  const [passError, setPassError] = useState<string>('');
  const [passDone, setPassDone] = useState<boolean>(false);
  const [changingPass, setChangingPass] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [bonusTab, setBonusTab] = useState<BonusTab | undefined>(undefined);
  // Quyền xem tab (0083) và hạn chế tải file của Intern.
  useEffect(() => {
    if (!user) return;
    setDownloadsBlocked(staffKind(user) === 'intern');
    if (SELECTABLE_TABS.some((t) => t.id === activeTab) && !canSeeTab(user, activeTab)) {
      setActiveTab((SELECTABLE_TABS.find((t) => canSeeTab(user, t.id))?.id ?? 'guide') as NavTab);
    }
  }, [user, activeTab]);
  const { lang } = useLang();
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
  const openStuckList = (level: 'stuck' | 'treo' = 'stuck') => {
    setCandStuck(level);
    setCandView('table');
    setCandListKey((k) => k + 1);
    setActiveTab('candidates');
  };
  // rời trang ứng viên thì bỏ bộ lọc dựng sẵn (bảng đang mở giữ bộ lọc của nó; lần dựng lại sau không tự lọc kẹt)
  useEffect(() => {
    if (activeTab !== 'candidates') setCandStuck('');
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
      window.alert(e instanceof Error ? e.message : 'Không mở được hồ sơ.');
    }
  };
  const closeKanbanForm = () => {
    if (kanbanFormDirty && !window.confirm('Có thay đổi chưa lưu. Đóng cửa sổ và bỏ các thay đổi?')) return;
    setKanbanFormDirty(false);
    setKanbanForm(null);
  };

  useEffect(() => {
    (async () => {
      try {
        const me = await authService.getMe();
        setUser(me);
        if (me) setActiveTab('overview');
      } catch (err: unknown) {
        setUser(null);
        setStartupError(err instanceof Error ? err.message : '');
      } finally {
        setAuthChecking(false);
      }
    })();
    // Phiên hết hạn / đăng xuất ở tab khác => về màn hình đăng nhập
    return authService.onSignedOut(() => setUser(null));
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

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    if (newPass.length < 8) {
      setPassError('Mật khẩu mới phải có ít nhất 8 ký tự.');
      return;
    }
    if (newPass !== confirmPass) {
      setPassError('Mật khẩu xác nhận không khớp.');
      return;
    }
    if (!user) return;
    setChangingPass(true);
    try {
      await authService.changePassword(user.username, currPass, newPass);
      setPassDone(true);
      setCurrPass('');
      setNewPass('');
      setConfirmPass('');
    } catch (err: unknown) {
      setPassError(err instanceof Error ? err.message : 'Không thể đổi mật khẩu.');
    } finally {
      setChangingPass(false);
    }
  };

  const closePasswordModal = () => {
    setShowPasswordModal(false);
    setPassError('');
    setPassDone(false);
    setCurrPass('');
    setNewPass('');
    setConfirmPass('');
  };

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
        Đang khởi tạo phiên làm việc THE SUPRA - RECRUITMENT...
      </div>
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
    { title: 'Vận hành', ids: ['interview_flow', 'hiring_operation', 'seat_codes', 'cnb_ob', 'dc_hub'] },
    { title: 'Tiền thưởng và CTV', ids: ['bonus', 'ctv'] },
    { title: 'Báo cáo', ids: ['reports', 'ffm'] },
    { title: 'Cài đặt', ids: ['import_excel', 'droplist', 'rehire', 'audit', 'users'] },
    { title: 'Hỗ trợ', ids: ['guide', 'help'] },
  ];
  const navGroups = NAV_GROUPS
    .map((group) => ({ title: group.title, items: group.ids.map((id) => visibleNavItems.find((item) => item.id === id)).filter((item): item is (typeof navItems)[number] => Boolean(item)) }))
    .filter((group) => group.items.length > 0);

  // Màn Ứng viên: nút "Ứng tuyển online" + kiểu xem Bảng / Kanban, đặt chung hàng công cụ của bảng.
  const candControls = (
    <>
      <button
        type="button"
        onClick={() => setShowApplications(true)}
        className="relative inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded-lg whitespace-nowrap hover:bg-blue-50"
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
    <label className="inline-flex items-center gap-2.5 h-10 px-4 bg-[#F4F6FA] border border-[#DCE2EE] rounded-full min-w-0 w-full focus-within:bg-white focus-within:border-blue-500">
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
    <div className="min-h-screen flex bg-[#F5F8FA] text-slate-900">
      {/* Left Sidebar Navigation */}
      {isMobile && navOpen && <div className="fixed inset-0 z-30 bg-slate-900/40" onClick={() => setNavOpen(false)} aria-hidden="true" />}
      <aside
        style={{ width: isMobile ? 260 : sidebarW }}
        className={`${collapsed ? 'hidden' : 'flex'} relative shrink-0 bg-[#10205E] text-slate-300 flex-col border-r border-[#1B2F7A] overflow-hidden max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:shadow-xl max-md:transition-transform ${
          navOpen ? '' : 'max-md:-translate-x-full'
        } ${sidebarDragging ? '' : 'md:transition-[width] md:duration-200 md:ease-out'}`}
      >
        <div className={`flex items-center gap-2.5 ${collapsed ? 'flex-col py-4 px-2' : 'px-5 pt-[22px] pb-5'}`}>
          <img src={logoUrl} alt="THE SUPRA" className="w-9 h-9 shrink-0 object-contain" />
          {!collapsed && (
            <span className="min-w-0 flex-1 leading-tight">
              <b className="block text-[13px] text-white whitespace-nowrap overflow-hidden text-ellipsis" title="THE SUPRA - RECRUITMENT" data-no-i18n>THE SUPRA</b>
              <small className="text-xs text-slate-400 whitespace-nowrap">Quản lý tuyển dụng</small>
            </span>
          )}
          <button
            type="button"
            onClick={toggleSidebar}
            title={collapsed ? 'Mở rộng thanh menu' : 'Thu gọn thanh menu'}
            className={`max-md:hidden shrink-0 border border-[#1B2F7A] bg-[#1B2F7A] hover:text-sky-300 hover:border-sky-300 flex items-center justify-center shadow-sm ${collapsed ? 'w-10 h-10 rounded-xl text-white' : 'w-6 h-6 rounded-full text-slate-400'}`}
          >
            {collapsed ? <Menu className="w-5 h-5" /> : <ChevronsLeft className="w-3.5 h-3.5" />}
          </button>
        </div>

        <nav className={`flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden ${collapsed ? 'invisible' : 'px-3.5'}`}>
          {navGroups.map((group, gIdx) => {
            const containsActive = group.items.some((item) => item.id === activeTab);
            const isOpen = navGroupState[group.title] ?? containsActive;
            // Thu gọn sidebar (chỉ icon): luôn hiện hết icon, ngăn nhóm bằng đường kẻ.
            const showItems = collapsed || isOpen;
            return (
              <div key={group.title} className={gIdx > 0 && collapsed ? 'pt-2 mt-2 border-t border-slate-700' : ''}>
                {collapsed ? null : (
                  <button
                    type="button"
                    onClick={() => setNavGroupState((prev) => ({ ...prev, [group.title]: !isOpen }))}
                    aria-expanded={isOpen}
                    className={`w-full flex items-center justify-between px-3 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide rounded-md hover:text-white ${containsActive && !isOpen ? 'text-sky-300' : 'text-slate-400'}`}
                  >
                    <span className="whitespace-nowrap overflow-hidden text-ellipsis">{group.title}</span>
                    <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${isOpen ? '' : '-rotate-90'}`} />
                  </button>
                )}
                {showItems && (
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      const ready = READY.includes(item.id);
                      const subs = item.id === 'bonus' && isActive && !collapsed ? bonusTabs(user.role === 'admin') : [];
                      return (
                        <React.Fragment key={item.id}>
                        <button
                          type="button"
                          onClick={() => { setActiveTab(item.id); setNavOpen(false); }}
                          title={collapsed ? item.label : ready ? undefined : 'Đang chuyển sang hệ thống mới'}
                          className={`w-full flex items-center rounded-[10px] text-[13px] transition-colors whitespace-nowrap ${
                            collapsed ? 'justify-center py-2.5' : 'gap-2.5 px-3 py-2'
                          } ${
                            isActive
                              ? 'bg-[#1B2F7A] text-white font-semibold'
                              : 'text-slate-300 font-medium hover:bg-[#1B2F7A] hover:text-white'
                          } ${ready ? '' : 'opacity-50'}`}
                        >
                          <Icon className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-sky-300' : 'text-slate-400'}`} />
                          {!collapsed && <span>{item.label}</span>}
                        </button>
                        {subs.map((t, i) => {
                          const on = bonusTab ? bonusTab === t.id : i === 0;
                          return (
                            <button key={t.id} type="button" aria-current={on ? 'page' : undefined} onClick={() => { setBonusTab(t.id); setNavOpen(false); }}
                              className={`w-full text-left pl-10 pr-3 py-1.5 rounded-[10px] text-xs whitespace-nowrap ${on ? 'text-white font-semibold' : 'text-slate-400 hover:text-white'}`}>
                              {t.label}
                            </button>
                          );
                        })}
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {collapsed ? (
          <div
            className="p-2 border-t border-[#ECEEF2] flex justify-center"
            title={`${user.full_name || user.username} · ${user.role}${user.pic_code ? ' · ' + user.pic_code : ''}`}
          >
            <span className="w-9 h-9 rounded-full bg-[#E3F4FF] text-[#30AFFF] text-xs font-bold flex items-center justify-center uppercase">
              {(user.full_name || user.username).trim().charAt(0)}
            </span>
          </div>
        ) : (
          <div className="px-5 py-4 border-t border-[#1B2F7A] text-[11.5px] text-slate-400 space-y-0.5 whitespace-nowrap">
            <div className="text-white text-[13px] font-semibold truncate" data-no-i18n>{user.full_name || user.username}</div>
            <div className="truncate">
              Vai trò: <span className="uppercase font-mono-tabular text-slate-300">{user.role}</span>
            </div>
            {user.pic_code && (
              <div className="truncate text-sky-300 font-mono-tabular" data-no-i18n>{user.pic_code}</div>
            )}
          </div>
        )}

        {/* Drag this edge to make the menu wider or narrower; double-click toggles it */}
        <div
          onPointerDown={startSidebarDrag}
          onDoubleClick={toggleSidebar}
          title="Kéo để đổi độ rộng, nhấp đúp để thu gọn hoặc mở rộng"
          className="max-md:hidden absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-[#30AFFF]/60 active:bg-[#30AFFF]"
        />
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Thanh trên cùng nền xanh royal ở mọi tab, liền với đầu trang ảnh nền (OverviewHome.tsx / PageHero.tsx). */}
        <header
          className={`h-14 px-3 md:px-4 lg:px-6 flex items-center justify-between gap-2 md:gap-3 lg:gap-8 shrink-0 ${
            'bg-[#10205E] text-white'
          }`}
        >
          <div className={`flex items-center gap-2 min-w-0 ${activeTab === 'candidates' ? 'md:flex-1' : ''}`}>
            <button
              type="button"
              onClick={() => (isMobile ? setNavOpen(true) : toggleSidebar())}
              aria-label="Mở menu"
              className={`${collapsed ? '' : 'md:hidden'} shrink-0 p-1.5 -ml-1 rounded-md text-white hover:bg-white/10`}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className={`text-sm font-bold whitespace-nowrap min-w-0 truncate text-white ${activeTab === 'candidates' ? '' : 'lg:shrink-0'}`}>
              {activeTab === 'overview' ? TITLES.overview : <><span className="font-medium text-white/60">Trang chủ</span><span className="mx-1.5 text-white/40">/</span>{navLabel}</>}
              {/* Màn Ứng viên không có đầu trang riêng: tên tiếng Anh và mô tả nằm luôn ở đây. */}
              {activeTab === 'candidates' && (
                <>
                  {lang !== 'en' && <span className="ml-1.5 font-medium text-white/60" data-no-i18n>/ Candidates</span>}
                  <div className="hidden xl:block text-[11px] font-normal leading-4 text-white/70 truncate">{PAGE_DESCRIPTIONS.candidates}</div>
                </>
              )}
            </div>
          </div>

          {/* Ô tìm của màn Ứng viên (điện thoại: nằm trong thanh công cụ vì thanh này hẹp). */}
          {activeTab === 'candidates' && !isMobile && (
            showKanban
              ? <div className="flex-1 min-w-0 max-w-md">{kanbanSearchBox}</div>
              : <div ref={setHeroTitleSlotEl} className="flex-1 min-w-0 max-w-md" />
          )}

          <div className="flex items-center gap-3 shrink-0">
            <AlertsBell dark onOpenCandidate={openCandidateById} onGoTasks={() => setActiveTab('tasks')} onGoRehire={user.role === 'admin' ? () => setActiveTab('rehire') : undefined} onGoStuck={() => openStuckList('stuck')} />
            <TodoLoginPopup userId={user.id} onGoTasks={() => setActiveTab('tasks')} />

            <LangSwitch className="border-white/30 bg-white" />

            {/* Menu tài khoản: gộp Đổi mật khẩu + Đăng xuất (trước là 2 nút rời trên thanh trên cùng). */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                className={`inline-flex items-center gap-2 rounded-full border py-1 pl-1 pr-2.5 text-xs transition-colors whitespace-nowrap ${
                  'border-white/25 bg-white/10 text-white/80 hover:bg-white/15'
                }`}
              >
                <span className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold uppercase bg-white text-[#10205E]`} data-no-i18n>
                  {(user.full_name || user.username).trim().charAt(0)}
                </span>
                <span className="hidden lg:inline">
                  <strong className={'text-white'} data-no-i18n>{user.username}</strong>
                  <span className="mx-1.5">·</span>
                  <span>{user.role === 'admin' ? 'Admin' : user.pic_code || 'PIC'}</span>
                </span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${accountOpen ? 'rotate-180' : ''}`} />
              </button>
              {accountOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setAccountOpen(false)} aria-hidden />
                  <div role="menu" className="absolute right-0 z-50 mt-2 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                    <div className="border-b border-slate-100 px-3.5 py-2.5 lg:hidden">
                      <strong className="block text-sm text-slate-900" data-no-i18n>{user.username}</strong>
                      <span className="text-xs text-slate-500">{user.role === 'admin' ? 'Admin' : user.pic_code || 'PIC'}</span>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setAccountOpen(false); setShowPasswordModal(true); }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <KeyRound className="h-4 w-4 text-slate-500" />
                      <span>Đổi mật khẩu</span>
                    </button>
                    {canUseMobileUi && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setAccountOpen(false); setUiPref('mobile'); }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                      >
                        <Smartphone className="h-4 w-4 text-slate-500" />
                        <span>Xem bản điện thoại</span>
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setAccountOpen(false); handleLogout(); }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-red-700 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <HeroKpiContext.Provider value={setHeroKpis}>
        <HeroSlotContext.Provider value={heroSlot}>
        <GuideTourProvider userKey={user.username} activeTab={activeTab} onOpenTab={(id) => setActiveTab(id as NavTab)}>
        <main className="app-main flex-1 p-3 md:p-6 overflow-y-auto">
          {activeTab !== 'overview' && activeTab !== 'follow_wd' && activeTab !== 'targets' && <PageHero title={navLabel} description={PAGE_DESCRIPTIONS[activeTab]} kpis={heroKpis} slotRef={setHeroSlotEl} filled={heroFilled} compact={activeTab === 'candidates'} />}
          {activeTab === 'overview' ? (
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
            <OverviewDashboard user={user} dropdowns={dropdowns} />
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
          ) : activeTab === 'hiring_requests' ? (
            <HiringRequestsView user={user} />
          ) : activeTab === 'hr_profiles' ? (
            <HrProfilesView user={user} />
          ) : activeTab === 'ctv' ? (
            <CtvView user={user} />
          ) : activeTab === 'ffm' ? (
            <FfmView user={user} dropdowns={dropdowns} />
          ) : activeTab === 'dc_hub' && user.role === 'admin' ? (
            <DcHubView />
          ) : activeTab === 'guide' ? (
            <GuideView user={user} labels={Object.fromEntries(navItems.map((n) => [n.id, n.label]))} onOpenTab={(id) => setActiveTab(id as NavTab)} />
          ) : activeTab === 'help' ? (
            <FeedbackView user={user} />
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-600 space-y-2">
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
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-3 sm:p-6 overflow-y-auto">
          <div className="relative w-full max-w-6xl bg-slate-50 rounded-lg shadow-xl border border-slate-200">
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
          </div>
        </div>
      )}

      {openDetail && (
        <CandidateDetailModal
          candidate={openDetail}
          user={user}
          canEdit={canEditPic(user, openDetail.pic)}
          error={openError}
          onClose={() => setOpenDetail(null)}
          onEdit={() => {
            setKanbanForm(openDetail);
            setOpenDetail(null);
          }}
        />
      )}

      {showPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-lg border border-slate-200 shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Đổi mật khẩu cá nhân</h3>
              <button
                type="button"
                onClick={closePasswordModal}
                className="text-slate-500 hover:text-slate-700 text-xs"
              >
                Đóng
              </button>
            </div>
            {passDone ? (
              <div className="p-5 space-y-4">
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900">
                  Đã đổi mật khẩu. Lần đăng nhập sau dùng mật khẩu mới.
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={closePasswordModal}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#10205E] rounded-md hover:bg-[#1B2F7A]"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleChangePassword} className="p-5 space-y-4">
                {passError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700">
                    {passError}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mật khẩu hiện tại
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={currPass}
                    onChange={(e) => setCurrPass(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mật khẩu mới (Tối thiểu 8 ký tự)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Xác nhận mật khẩu mới
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="new-password"
                    value={confirmPass}
                    onChange={(e) => setConfirmPass(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={closePasswordModal}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-md"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={changingPass}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#10205E] rounded-md hover:bg-[#1B2F7A]"
                  >
                    {changingPass ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
