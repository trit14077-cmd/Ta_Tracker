// Task 37: màn đăng nhập của bản điện thoại (ảnh tòa nhà ở nửa trên, thẻ đăng nhập đè lên).
// Cùng state + authService với bản máy tính: App giữ state, component này chỉ vẽ.
import React, { useState } from 'react';
import { AlertTriangle, Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react';
import { LangSwitch, useLang } from '../i18n.tsx';
import { greetingByHour } from '../components/LoginScreen.tsx';
import markUrl from '../assets/supra-mark.png';
import buildingUrl from '../assets/supra-building.jpg';

interface Props {
  username: string;
  password: string;
  onUsernameChange: (v: string) => void;
  onPasswordChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  error?: string;
  loggingIn: boolean;
  disabled: boolean;
  /** Mở bản máy tính ngay từ màn đăng nhập */
  onUseDesktop: () => void;
}

const INPUT = 'w-full h-12 pl-11 rounded-xl border border-[#D5DCEB] bg-white text-[15px] text-[#0F1A3D] placeholder:text-[#64748B] focus:outline-none focus:border-[#1C2E8C] focus:ring-4 focus:ring-[#1C2E8C]/15';

export const MobileLogin: React.FC<Props> = ({ username, password, onUsernameChange, onPasswordChange, onSubmit, error, loggingIn, disabled, onUseDesktop }) => {
  const { t } = useLang();
  const [show, setShow] = useState(false);
  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F5F7FB] text-slate-900">
      <div
        className="relative h-[330px] shrink-0 bg-cover"
        style={{ backgroundImage: `linear-gradient(180deg, rgba(245,247,251,0) 45%, rgba(245,247,251,1) 100%), url(${buildingUrl})`, backgroundPosition: 'center 30%' }}
      >
        <div className="absolute left-4 right-4 top-4 flex items-center justify-between" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <span className="flex items-center gap-2 rounded-full bg-white/90 py-1.5 pl-2 pr-3">
            <img src={markUrl} alt="" className="h-[26px] w-auto" />
            <span className="text-[13px] font-extrabold tracking-[0.04em] text-[#1C2E8C]">THE SUPRA</span>
          </span>
          <LangSwitch variant="pill" />
        </div>
      </div>

      <div className="relative mx-4 -mt-24 rounded-[22px] bg-white px-5 pb-6 pt-6 shadow-[0_1px_2px_rgba(14,26,79,0.05),0_20px_48px_rgba(28,46,140,0.14)]">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-b from-[#F3F6FC] to-[#E3E9F6]">
            <img src={markUrl} alt="THE SUPRA" className="h-[42px] w-auto" />
          </span>
          <h1 className="mt-3 text-[19px] font-extrabold text-[#0E1A4F]">{t(greetingByHour(new Date()))}!</h1>
          <p className="mt-1 text-[12.5px] leading-snug text-[#4C5678]">Đăng nhập để tiếp tục quản lý tuyển dụng.</p>
        </div>

        <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-3.5">
          {error && (
            <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold text-[#0E1A4F]">Tên đăng nhập</span>
            <span className="relative block">
              <UserRound aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#2A3563]" />
              <input type="text" required autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => onUsernameChange(e.target.value)} placeholder="Nhập tên đăng nhập..." className={`${INPUT} pr-3`} />
            </span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold text-[#0E1A4F]">Mật khẩu</span>
            <span className="relative block">
              <LockKeyhole aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#2A3563]" />
              <input type={show ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={(e) => onPasswordChange(e.target.value)} placeholder="Nhập mật khẩu..." className={`${INPUT} pr-12`} />
              <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-[#64748B]">
                {show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
              </button>
            </span>
          </label>
          <button
            type="submit"
            disabled={disabled || loggingIn}
            className="mt-1 h-[50px] rounded-xl bg-gradient-to-r from-[#1C2E8C] to-[#3D5FCB] text-[15px] font-bold text-white disabled:opacity-50"
          >
            {loggingIn ? 'Đang xác thực...' : 'Đăng nhập'}
          </button>
        </form>
      </div>

      <div className="mt-auto px-6 pb-5 pt-6 text-center text-xs leading-relaxed text-[#64748B]" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}>
        <button type="button" onClick={onUseDesktop} className="mb-2 h-11 px-3 font-semibold text-[#1C2E8C]">
          Xem bản máy tính
        </button>
        <div>THE SUPRA – RECRUITMENT</div>
        <div>{'Hệ thống Quản lý & Theo dõi Ứng viên Tuyển dụng Nội bộ'}</div>
      </div>
    </div>
  );
};
