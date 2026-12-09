// Task 37: đầu trang Trang chủ / Số tổng – ảnh tòa nhà phủ xanh đậm (#10205E) như Tổng quan bản máy tính, logo trắng, lời chào, ngày.
import React from 'react';
import { HelpCircle } from 'lucide-react';
import { useOpenMobileGuide } from './guideContext.ts';
import type { UserProfile } from '../services/authService.ts';
import { useLang } from '../i18n.tsx';
import markUrl from '../assets/supra-mark.png';
import buildingUrl from '../assets/supra-building.jpg';
import { initial, longDate } from './mobileLogic.ts';

interface Props {
  user: UserProfile;
  title: string;
  /** dòng nhỏ dưới tiêu đề; mặc định là ngày hôm nay */
  sub?: string;
  today: string;
  onOpenAccount: () => void;
}

export const MobileHero: React.FC<Props> = ({ user, title, sub, today, onOpenAccount }) => {
  const { lang } = useLang();
  const openGuide = useOpenMobileGuide();
  return (
    <header
      className="flex items-center gap-2.5 bg-[#10205E] bg-cover px-[18px] pb-5 text-white"
      style={{
        backgroundImage: `linear-gradient(90deg, rgba(16,32,94,.92) 0%, rgba(16,32,94,.7) 50%, rgba(16,32,94,.35) 100%), url(${buildingUrl})`,
        backgroundPosition: 'center 35%',
        paddingTop: 'max(20px, env(safe-area-inset-top))',
      }}
    >
      <img src={markUrl} alt="THE SUPRA" className="h-[30px] w-auto shrink-0 brightness-0 invert" />
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg font-bold leading-tight">{title}</h1>
        <p className="mt-0.5 text-xs text-[#CBD5E1]">{sub ?? longDate(today, lang)}</p>
      </div>
      {openGuide && (
        <button type="button" onClick={openGuide} aria-label="Hướng dẫn" className="flex h-11 w-9 shrink-0 items-center justify-center">
          <HelpCircle className="h-[22px] w-[22px]" />
        </button>
      )}
      <button
        type="button"
        onClick={onOpenAccount}
        aria-label="Tài khoản"
        className="flex h-11 w-11 shrink-0 items-center justify-center"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2563EB] font-bold" data-no-i18n>
          {initial(user.full_name || user.username)}
        </span>
      </button>
    </header>
  );
};
