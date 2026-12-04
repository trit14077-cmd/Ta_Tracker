// Task 37 (phần 5): các mục chỉ có trên bản máy tính – mở từ bảng tài khoản; có nút chuyển sang bản máy tính.
import React from 'react';
import { Home, Monitor } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { TopBar } from './MobileShell.tsx';
import { DESKTOP_ONLY } from './adminLogic.ts';

interface Props {
  user: UserProfile;
  onBack: () => void;
  onGoHome: () => void;
  onOpenAccount: () => void;
  onUseDesktop: () => void;
}

export const MobileDesktopOnly: React.FC<Props> = ({ user, onBack, onGoHome, onOpenAccount, onUseDesktop }) => (
  <>
    <TopBar title="Chỉ dùng trên máy tính" user={user} onOpenAccount={onOpenAccount} onBack={onBack} />
    <div className="flex flex-col gap-3.5 p-4">
      <section className="flex flex-col items-center rounded-[14px] border border-[#E2E8F0] bg-white px-5 py-6 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]"><Monitor className="h-7 w-7" /></span>
        <h2 className="mt-3 text-base font-bold">Mở trên máy tính để dùng các mục này</h2>
        <p className="mt-1 text-[13px] text-slate-600">Các mục này cần màn hình lớn. Trên điện thoại bạn vẫn tìm, xem và cập nhật hồ sơ được.</p>
        <div className="mt-4 flex w-full gap-2">
          <button type="button" onClick={onGoHome} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-slate-700"><Home className="h-4 w-4" />Về trang chủ</button>
          <button type="button" onClick={onUseDesktop} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] text-sm font-semibold text-white"><Monitor className="h-4 w-4" />Xem bản máy tính</button>
        </div>
      </section>
      <section className="rounded-[14px] border border-[#E2E8F0] bg-white p-3.5">
        <h2 className="text-[13px] font-bold">Các mục chỉ có trên máy tính</h2>
        <ul className="mt-2 flex flex-col">
          {DESKTOP_ONLY.map((x) => (
            <li key={x} className="flex min-h-[40px] items-center gap-2.5 border-t border-[#F1F5F9] text-[14px] first:border-t-0">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />{x}
            </li>
          ))}
        </ul>
      </section>
    </div>
  </>
);
