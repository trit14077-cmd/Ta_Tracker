// Hướng dẫn dùng trên điện thoại: mỗi việc một thẻ, bấm để xổ các bước và lưu ý.
import React, { useState } from 'react';
import { ChevronDown, TriangleAlert } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { TopBar } from './MobileShell.tsx';
import mobileJson from '../guide/mobile.vi.json';

type Section = { id: string; title: string; who: 'all' | 'admin'; intro: string; steps: string[]; warn?: string };
const SECTIONS = mobileJson.sections as Section[];

interface Props {
  user: UserProfile;
  onBack: () => void;
  onOpenAccount: () => void;
  /** Mở thẳng Thêm ứng viên. */
  onGoAdd: () => void;
}

export const MobileGuide: React.FC<Props> = ({ user, onBack, onOpenAccount, onGoAdd }) => {
  const [open, setOpen] = useState<string | null>('add');
  const list = SECTIONS.filter((s) => s.who === 'all' || user.role === 'admin');
  return (
    <>
      <TopBar title="Hướng dẫn" sub="Dùng trên điện thoại" user={user} onOpenAccount={onOpenAccount} onBack={onBack} />
      <div className="flex flex-col gap-2.5 p-4">
        {list.map((s) => {
          const on = open === s.id;
          return (
            <section key={s.id} className="rounded-[14px] border border-[#E2E8F0] bg-white">
              <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : s.id)} className="flex min-h-[52px] w-full items-center gap-2 px-3.5 text-left">
                <span className="flex-1 text-[15px] font-bold text-slate-900">{s.title}</span>
                <ChevronDown className={`h-5 w-5 text-slate-500 transition-transform ${on ? 'rotate-180' : ''}`} />
              </button>
              {on && (
                <div className="border-t border-[#F1F5F9] px-3.5 pb-3.5 pt-3">
                  <p className="text-[13px] text-slate-600">{s.intro}</p>
                  <ol className="mt-2.5 flex flex-col gap-2">
                    {s.steps.map((st, i) => (
                      <li key={i} className="flex gap-2.5 text-[14px] leading-snug text-slate-800">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[11px] font-bold text-[#2563EB]">{i + 1}</span>
                        <span>{st}</span>
                      </li>
                    ))}
                  </ol>
                  {s.warn && (
                    <p className="mt-3 flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[13px] leading-snug text-amber-900">
                      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{s.warn}</span>
                    </p>
                  )}
                  {s.id === 'add' && (
                    <button type="button" onClick={onGoAdd} className="mt-3 flex h-11 w-full items-center justify-center rounded-xl bg-[#2563EB] text-sm font-semibold text-white">Thêm ứng viên ngay</button>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
};
