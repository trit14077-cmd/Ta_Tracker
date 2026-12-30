// Chuyển từ OLD/src/components/UserAdminView.tsx (M3-3). Giữ bố cục/chữ/màu; thay dataService bằng userAdminService.
// Khác bản cũ: id là UUID (bỏ cột ID), thêm cột "Xem mọi target" (TARGET, G1), bỏ thông báo workspace (D-09),
// không cho Admin tự khóa mình (server cũng chặn: SELF_LOCKOUT).
import React, { useState, useEffect, useCallback } from 'react';
import { ToneChip } from './StatusChip.tsx';
import { Users, UserPlus, KeyRound, CheckCircle2, AlertTriangle, Trash2, LayoutList } from 'lucide-react';
import { userAdminService } from '../services/userAdminService.ts';
import type { UserProfile } from '../services/authService.ts';
import { defaultTabs, EXTRA_RIGHTS, SELECTABLE_TABS, STAFF_LABEL, staffKind } from '../lib/navTabs.ts';
import { confirmDialog } from './overlay.tsx';
import { TaCoverCard } from './TaCoverCard.tsx';
import { BTN, LABEL, FIELD, FIELD_SM, CARD_PAD, CARD, H, SortTh, useSort, LoadingRows } from './ui.tsx';

interface UserAdminViewProps {
  currentUserId: string;
  /** TA quản lý nhóm: chỉ tạo/quản lý Intern do mình tạo (không đổi role, PIC, target). */
  limited?: boolean;
}

export const UserAdminView: React.FC<UserAdminViewProps> = ({ currentUserId, limited = false }) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const userSort = useSort(users, (u, k: 'username' | 'full_name' | 'role' | 'pic_code' | 'active') => (k === 'active' ? (u.active ? 0 : 1) : u[k]));
  const [picOptions, setPicOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [username, setUsername] = useState<string>('');
  const [fullName, setFullName] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [role, setRole] = useState<'pic' | 'admin'>('pic');
  const [picCode, setPicCode] = useState<string>('');
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  const [resetTarget, setResetTarget] = useState<{ id: string; username: string } | null>(null);
  const [newResetPass, setNewResetPass] = useState<string>('');
  // Gắn quyền xem tab: useDefault = theo mặc định của loại tài khoản (allowed_tabs NULL), ngược lại chỉ các tab trong selected.
  const [tabsTarget, setTabsTarget] = useState<{ id: string; username: string; useDefault: boolean; intern: boolean; selected: string[] } | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const [list, pics] = await Promise.all([userAdminService.listUsers(), userAdminService.listPicCodes()]);
      setUsers(limited ? list.filter((u) => u.id !== currentUserId) : list);
      setPicOptions(limited ? pics.filter((p) => /^Intern\d+-/.test(p)) : pics);
    } catch (err: unknown) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : 'Không tải được danh sách tài khoản.' });
    } finally {
      setLoading(false);
    }
  }, [limited, currentUserId]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const run = async (fn: () => Promise<unknown>, success?: string, fallback = 'Thao tác không thành công.') => {
    setMsg(null);
    setBusy(true);
    try {
      await fn();
      if (success) setMsg({ type: 'success', text: success });
      await loadUsers();
      return true;
    } catch (err: unknown) {
      setMsg({ type: 'error', text: err instanceof Error ? err.message : fallback });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const u = username.trim();
    const ok = await run(
      () => userAdminService.createUser({ username: u, password, role, pic_code: picCode, full_name: fullName.trim() || u }),
      `Đã tạo tài khoản "${u}" thành công. Người dùng đăng nhập bằng mật khẩu khởi tạo và nên tự đổi mật khẩu (nút "Đổi MK").`,
      'Không thể tạo tài khoản.',
    );
    if (ok) {
      setUsername('');
      setFullName('');
      setPassword('');
    }
  };

  const handleEnsureFolders = () =>
    run(
      async () => {
        const f = await userAdminService.ensureDriveFolders();
        setMsg({ type: 'success', text: `Đã tạo sẵn thư mục Drive: ${f.join(', ')} và "TA Tracker Nhật ký".` });
      },
      undefined,
      'Không tạo được thư mục Drive.',
    );

  const handleToggleActive = (u: UserProfile) =>
    run(() => userAdminService.updateUser(u.id, { active: !u.active }), undefined, 'Không thể cập nhật trạng thái tài khoản.');

  const handleChangePicAssignment = (u: UserProfile, newPic: string) =>
    run(() => userAdminService.updateUser(u.id, { pic_code: newPic || null }), undefined, 'Không thể cập nhật mã PIC.');

  const handleToggleTargets = (u: UserProfile) =>
    run(() => userAdminService.updateUser(u.id, { can_view_all_targets: !u.can_view_all_targets }), undefined, 'Không thể cập nhật quyền xem target.');

  const handleDelete = async (u: UserProfile) => {
    if (!(await confirmDialog(`Xóa tài khoản "${u.username}"? Tài khoản sẽ không đăng nhập được và biến khỏi danh sách. Hồ sơ ứng viên và lịch sử của tài khoản vẫn giữ nguyên.`))) return;
    return run(() => userAdminService.deleteUser(u.id), `Đã xóa tài khoản "${u.username}".`, 'Không xóa được tài khoản.');
  };

  const openTabs = (u: UserProfile) =>
    setTabsTarget({ id: u.id, username: u.username, useDefault: !u.allowed_tabs, intern: staffKind(u) === 'intern', selected: u.allowed_tabs ?? defaultTabs(u) });

  const handleSaveTabs = async () => {
    if (!tabsTarget) return;
    const t = tabsTarget;
    const ok = await run(
      () => userAdminService.updateUser(t.id, { allowed_tabs: t.useDefault ? null : t.selected }),
      `Đã lưu quyền xem tab cho "${t.username}". Họ tải lại trang là thấy.`,
      'Không lưu được quyền xem tab.',
    );
    if (ok) setTabsTarget(null);
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || !newResetPass) return;
    const t = resetTarget;
    const ok = await run(
      () => userAdminService.resetPassword(t.id, newResetPass),
      `Đã đặt lại mật khẩu cho "${t.username}". Người dùng đăng nhập ngay bằng mật khẩu này.`,
      'Không thể đặt lại mật khẩu.',
    );
    if (ok) {
      setResetTarget(null);
      setNewResetPass('');
    }
  };

  return (
    <div className="space-y-5">
      {!limited && <TaCoverCard users={users} pics={picOptions} />}
      {!limited && (
        <div className={`${CARD_PAD} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
          <p className="text-xs text-slate-600">
            Thư mục Drive: mỗi TA một thư mục theo mã PIC, Intern dùng chung, cộng "TA Tracker Nhật ký". Bấm để tạo sẵn (không đụng tới file đã có).
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={handleEnsureFolders}
            className={BTN.primary}
          >
            Tạo sẵn thư mục Drive
          </button>
        </div>
      )}
      {/* Create Account Form */}
      <div className={`${CARD} p-5 space-y-4`}>
        <div>
          <h2 className={`${H.card} flex items-center gap-2`}>
            <Users className="w-5 h-5 text-blue-600" />
            <span>Quản lý Tài khoản Người dùng (PIC & Admin)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tạo tài khoản cho TA / Intern (vai trò <code className="font-mono-tabular">pic</code>) và gán với mã PIC tương ứng để phân quyền chỉnh sửa hồ sơ.
          </p>
        </div>

        {msg && (
          <div
            className={`p-3 rounded-md border text-xs flex items-center gap-2 ${
              msg.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {msg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{msg.text}</span>
          </div>
        )}

        <form data-tour="usr-form"
          onSubmit={handleCreateUser}
          className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div>
            <label className={LABEL}>
              Tên đăng nhập *
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="VD: pic01_anhnm"
              className={FIELD}
            />
          </div>

          <div>
            <label className={LABEL}>
              Họ và tên hiển thị
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="VD: Nguyễn Minh Anh"
              className={FIELD}
            />
          </div>

          <div>
            <label className={LABEL}>
              Mật khẩu khởi tạo *
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tối thiểu 8 ký tự"
              className={FIELD}
            />
          </div>

          {!limited && (
          <div>
            <label className={LABEL}>
              Vai trò (Role) *
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'pic' | 'admin')}
              className={FIELD}
            >
              <option value="pic">PIC (TA / Intern)</option>
              <option value="admin">Admin (Quản trị viên)</option>
            </select>
          </div>
          )}

          <div>
            <label className={LABEL}>
              Gán mã PIC {role === 'pic' ? '*' : '(Tùy chọn)'}
            </label>
            <select
              value={picCode}
              onChange={(e) => setPicCode(e.target.value)}
              className={FIELD}
            >
              <option value="">-- Chọn mã PIC --</option>
              {picOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <button
              type="submit"
              disabled={busy}
              className={`${BTN.primary} w-full`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Tạo tài khoản</span>
            </button>
          </div>
        </form>
      </div>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-amber-900 font-medium">
            Đặt lại mật khẩu mới cho tài khoản <strong>{resetTarget.username}</strong>:
          </div>
          <form onSubmit={handleResetPassword} className="flex items-center gap-2">
            <input
              type="password"
              required
              minLength={8}
              value={newResetPass}
              onChange={(e) => setNewResetPass(e.target.value)}
              placeholder="Mật khẩu mới (Tối thiểu 8 ký tự)"
              className={FIELD_SM}
            />
            <button
              type="submit"
              disabled={busy}
              className={BTN.warnSm}
            >
              Xác nhận đặt lại
            </button>
            <button
              type="button"
              onClick={() => {
                setResetTarget(null);
                setNewResetPass('');
              }}
              className={BTN.outlineSm}
            >
              Hủy
            </button>
          </form>
        </div>
      )}

      {tabsTarget && (
        <div className="bg-sky-50 border border-sky-200 rounded-lg p-4 space-y-3">
          <div className="text-xs text-sky-900 font-medium">
            Tab được xem của <strong>{tabsTarget.username}</strong> (Admin luôn thấy hết; Hướng dẫn và Góp ý luôn hiện):
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
            <input type="checkbox" checked={tabsTarget.useDefault} onChange={(e) => setTabsTarget({ ...tabsTarget, useDefault: e.target.checked })} />
            <span>{tabsTarget.intern ? 'Mặc định của Intern (Tổng quan, Ứng viên, Công việc, Lịch, Interview Flow)' : 'Mặc định của TA (thấy tất cả tab)'}</span>
          </label>
          {!tabsTarget.useDefault && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-1.5">
              {[...SELECTABLE_TABS, ...EXTRA_RIGHTS].map((t) => (
                <label key={t.id} className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tabsTarget.selected.includes(t.id)}
                    onChange={(e) =>
                      setTabsTarget({ ...tabsTarget, selected: e.target.checked ? [...tabsTarget.selected, t.id] : tabsTarget.selected.filter((x) => x !== t.id) })
                    }
                  />
                  <span>{t.label}</span>
                </label>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2">
            <button type="button" disabled={busy} onClick={handleSaveTabs} className={BTN.primarySm}>
              Lưu quyền xem
            </button>
            <button type="button" onClick={() => setTabsTarget(null)} className={BTN.outlineSm}>
              Hủy
            </button>
          </div>
        </div>
      )}

      {/* Users Table */}
      <div data-tour="usr-table" className={`${CARD} overflow-x-auto`}>
        <table className="tbl w-full">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
              <SortTh k="username" sort={userSort.sort} toggle={userSort.toggle} className="py-2.5 px-4">Tên đăng nhập</SortTh>
              <SortTh k="full_name" sort={userSort.sort} toggle={userSort.toggle} className="py-2.5 px-4">Họ và tên</SortTh>
              <SortTh k="role" sort={userSort.sort} toggle={userSort.toggle} className="py-2.5 px-4">Vai trò</SortTh>
              <SortTh k="pic_code" sort={userSort.sort} toggle={userSort.toggle} className="py-2.5 px-4">Mã PIC được gán</SortTh>
              <th className="py-2.5 px-4" title="TA được xem target của mọi TA (Admin luôn xem được)">Xem mọi target</th>
              <SortTh k="active" sort={userSort.sort} toggle={userSort.toggle} className="py-2.5 px-4">Trạng thái</SortTh>
              <th className="py-2.5 px-4 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading ? (
              <LoadingRows cols={7} />
            ) : (
              userSort.sorted.map((u) => {
                const isSelf = u.id === currentUserId;
                return (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono-tabular font-semibold text-slate-900" data-no-i18n>
                      {u.username}
                      {isSelf && <span className="ml-1.5 text-xs font-normal text-slate-500">(bạn)</span>}
                    </td>
                    <td className="py-2.5 px-4" data-no-i18n>{u.full_name}</td>
                    <td className="py-2.5 px-4 uppercase font-mono-tabular font-semibold">
                      <span className={u.role === 'admin' ? 'text-blue-700' : 'text-slate-700'}>{STAFF_LABEL[staffKind(u)]}</span>
                    </td>
                    <td className="py-2.5 px-4">
                      {limited ? (
                        <span className="font-mono-tabular" data-no-i18n>{u.pic_code}</span>
                      ) : (
                      <select
                        value={u.pic_code || ''}
                        disabled={busy}
                        onChange={(e) => handleChangePicAssignment(u, e.target.value)}
                        className={FIELD_SM}
                      >
                        <option value="">-- Chưa gán PIC --</option>
                        {picOptions.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      {limited ? (
                        <span className="text-slate-500">—</span>
                      ) : u.role === 'admin' ? (
                        <span className="text-slate-500">Luôn xem</span>
                      ) : (
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={u.can_view_all_targets}
                            disabled={busy}
                            onChange={() => handleToggleTargets(u)}
                          />
                          <span>{u.can_view_all_targets ? 'Có' : 'Không'}</span>
                        </label>
                      )}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      {u.active ? (
                        <ToneChip tone="ok">Đang hoạt động</ToneChip>
                      ) : (
                        <ToneChip tone="fail">Đã khóa</ToneChip>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setResetTarget({ id: u.id, username: u.username })}
                        className={BTN.outlineSm}
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Đặt lại MK</span>
                      </button>
                      {!limited && u.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => openTabs(u)}
                          className={BTN.ghostSm}
                        >
                          <LayoutList className="w-3 h-3" />
                          <span>Quyền tab</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy || isSelf}
                        title={isSelf ? 'Không thể tự khóa tài khoản của chính mình' : undefined}
                        onClick={() => handleToggleActive(u)}
                        className={u.active ? BTN.dangerOutlineSm : BTN.ghostSm}
                      >
                        {u.active ? 'Khóa TK' : 'Mở khóa'}
                      </button>
                      {!limited && u.role !== 'admin' && !isSelf && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDelete(u)}
                          className={BTN.dangerSm}
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Xóa TK</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
