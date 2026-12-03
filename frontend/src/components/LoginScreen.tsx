// Màn hình đăng nhập (bản "Tòa nhà SUPRA", màu theo logo: navy + xanh bạc).
// Tách khỏi App.tsx: App vẫn giữ state đăng nhập và gọi authService, component này chỉ vẽ giao diện.
import React, { useState } from 'react';
import { AlertTriangle, ArrowRight, Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react';
import { LangSwitch, useLang } from '../i18n.tsx';
import markUrl from '../assets/supra-mark.png';
import buildingUrl from '../assets/supra-building.jpg';

/** Lời chào theo giờ trong ngày của máy đang dùng. */
export function greetingByHour(date: Date): string {
  const h = date.getHours();
  if (h < 12) return 'Chào buổi sáng';
  if (h < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

/** Tách từ cuối của lời chào để tô màu riêng ("Chào buổi " + "sáng"). */
function splitLastWord(s: string): [string, string] {
  const i = s.lastIndexOf(' ');
  return i < 0 ? ['', s] : [s.slice(0, i + 1), s.slice(i + 1)];
}

// Ảnh tòa nhà mờ dần lên trên và sang phải để hòa vào nền.
const BUILDING_MASK =
  'linear-gradient(to bottom, transparent 0%, #000 30%), linear-gradient(to right, #000 60%, transparent 100%)';

const INPUT_CLASS =
  'w-full h-12 pl-12 text-[15px] text-[#0F1A3D] bg-[#EEF2F9] border border-[#DDE4F2] rounded-2xl placeholder:text-[#6B7593] focus:outline-none focus:bg-white focus:border-[#1C2E8C] focus:ring-4 focus:ring-[#1C2E8C]/15 transition';

interface LoginScreenProps {
  username: string;
  password: string;
  onUsernameChange: (v: string) => void;
  onPasswordChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  error?: string;
  loggingIn: boolean;
  disabled: boolean;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  username, password, onUsernameChange, onPasswordChange, onSubmit, error, loggingIn, disabled,
}) => {
  const { t } = useLang();
  const [showPassword, setShowPassword] = useState(false);
  const [greetHead, greetTail] = splitLastWord(t(greetingByHour(new Date())));

  return (
    <div className="min-h-screen relative overflow-hidden bg-[linear-gradient(160deg,#D9E4F6_0%,#E9EFF9_42%,#F6F8FC_100%)] text-[#0F1A3D]">
      {/* Nền: vòng tròn nhạt và ảnh tòa nhà, chỉ để trang trí */}
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 w-full h-full" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice">
        <circle cx="1180" cy="40" r="260" fill="#E4EAF6" opacity=".8" />
        <circle cx="1040" cy="460" r="420" fill="none" stroke="#FFFFFF" strokeOpacity=".7" strokeWidth="1.5" />
        <circle cx="1120" cy="420" r="520" fill="none" stroke="#FFFFFF" strokeOpacity=".5" strokeWidth="1.5" />
        <circle cx="980" cy="760" r="300" fill="#FFFFFF" opacity=".35" />
      </svg>
      <img
        src={buildingUrl}
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none absolute left-0 bottom-0 w-[min(62vw,900px)] h-[44vh] max-h-[420px] object-cover object-left-top opacity-60 lg:opacity-100"
        style={{ WebkitMaskImage: BUILDING_MASK, maskImage: BUILDING_MASK, WebkitMaskComposite: 'source-in', maskComposite: 'intersect' }}
      />

      {/* Thanh trên: logo + chọn ngôn ngữ */}
      <header className="relative z-10 flex items-center justify-between px-5 pt-5 md:px-16 md:pt-9">
        <div className="flex items-center gap-3">
          <img src={markUrl} alt="" className="h-11 w-auto drop-shadow-[0_1px_2px_rgba(28,46,140,0.35)]" />
          <span className="text-base md:text-[17px] font-extrabold tracking-[0.04em] text-[#1C2E8C]">THE SUPRA</span>
        </div>
        <LangSwitch variant="pill" />
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-[1180px] flex-col items-center gap-8 px-5 pb-16 pt-8 md:px-16 lg:min-h-[calc(100vh-90px)] lg:flex-row lg:items-start lg:justify-between lg:gap-12 lg:pt-[9vh]">
        {/* Lời chào */}
        <section className="w-full max-w-[600px] text-center lg:mt-14 lg:text-left">
          <span className="inline-flex items-center gap-2.5 rounded-full border border-white bg-white/70 px-4 py-2 text-xs font-semibold tracking-[0.04em] text-[#1C2E8C]">
            <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-br from-[#1C2E8C] to-[#7F96D6]" />
            THE SUPRA – RECRUITMENT
          </span>
          <h1 className="mt-6 text-4xl font-extrabold leading-[1.1] tracking-[-0.025em] text-[#0E1A4F] md:text-6xl lg:text-[64px]" data-no-i18n>
            {greetHead}
            <span className="bg-gradient-to-r from-[#1C2E8C] via-[#3D5FCB] to-[#8BA2DC] bg-clip-text text-transparent">{greetTail}</span>
          </h1>
          <p className="mt-3.5 text-base text-[#2A3563] md:text-xl">Đăng nhập để tiếp tục quản lý tuyển dụng.</p>
          <div className="mx-auto mt-6 h-[3px] w-[110px] rounded-full bg-gradient-to-r from-[#1C2E8C] to-[#8BA2DC] lg:mx-0" />
        </section>

        {/* Thẻ đăng nhập */}
        <div className="w-full max-w-[428px] shrink-0 rounded-3xl border border-white bg-white/90 px-6 pb-8 pt-7 shadow-[0_1px_2px_rgba(14,26,79,0.05),0_24px_60px_rgba(28,46,140,0.14)] backdrop-blur-xl md:px-9 md:pb-9">
          <div className="flex flex-col items-center text-center">
            <span className="flex h-[72px] w-[72px] items-center justify-center rounded-2xl bg-gradient-to-b from-[#F3F6FC] to-[#E3E9F6] shadow-[inset_0_1px_0_#FFFFFF,0_4px_12px_rgba(28,46,140,0.10)]">
              <img src={markUrl} alt="THE SUPRA" className="h-12 w-auto drop-shadow-[0_1px_2px_rgba(28,46,140,0.35)]" />
            </span>
            <span className="mt-3 h-0.5 w-6 rounded-full bg-[#C5CFE6]" />
            <h2 className="mt-3.5 text-xl font-extrabold tracking-[0.01em] text-[#0E1A4F]">THE SUPRA – RECRUITMENT</h2>
            <p className="mt-1.5 text-[12.5px] leading-normal text-[#4C5678]">Hệ thống Quản lý & Theo dõi Ứng viên Tuyển dụng Nội bộ</p>
          </div>

          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            {error && (
              <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="login-username" className="mb-2 block text-sm font-semibold text-[#0E1A4F]">
                Tên đăng nhập
              </label>
              <div className="relative">
                <UserRound aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#2A3563]" />
                <input
                  id="login-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => onUsernameChange(e.target.value)}
                  placeholder="Nhập tên đăng nhập..."
                  className={`${INPUT_CLASS} pr-4`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="mb-2 block text-sm font-semibold text-[#0E1A4F]">
                Mật khẩu
              </label>
              <div className="relative">
                <LockKeyhole aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#2A3563]" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => onPasswordChange(e.target.value)}
                  placeholder="Nhập mật khẩu..."
                  className={`${INPUT_CLASS} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#4C5678] hover:text-[#1C2E8C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1C2E8C]/40"
                >
                  {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={disabled || loggingIn}
              className="!mt-6 flex h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#1C2E8C] via-[#2F4DB5] to-[#4F6FD0] text-[15px] font-semibold text-white shadow-[0_10px_24px_rgba(28,46,140,0.28)] transition hover:brightness-110 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#1C2E8C]/30 disabled:opacity-50 disabled:hover:brightness-100"
            >
              {loggingIn ? 'Đang xác thực...' : 'Đăng nhập hệ thống'}
              {!loggingIn && <ArrowRight aria-hidden="true" className="h-[18px] w-[18px]" />}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
};
