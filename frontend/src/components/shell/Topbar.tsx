// Thanh trên cùng: nút menu, đường dẫn (nhóm / màn hình / tab con), tìm nhanh, chuông, ngôn ngữ, tài khoản.
import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Home, KeyRound, LogOut, Menu, Rows3, Search, Smartphone } from 'lucide-react';
import { SEG, segBtn } from '../ui.tsx';
import { LangSwitch } from '../../i18n.tsx';

export interface Crumb { label: string; onClick?: () => void }

const Breadcrumb: React.FC<{ crumbs: Crumb[]; onHome?: () => void }> = ({ crumbs, onHome }) => (
  <nav aria-label="Vị trí hiện tại" className="min-w-0">
    <ol className="flex min-w-0 items-center gap-1 text-sm">
      {onHome && (
        <li className="hidden shrink-0 md:block">
          <button type="button" onClick={onHome} aria-label="Về Tổng quan" title="Về Tổng quan" className="flex h-7 w-7 items-center justify-center rounded-md text-white/70 transition-colors hover:bg-white/10 hover:text-white"><Home className="h-4 w-4" /></button>
        </li>
      )}
      {crumbs.map((c, i) => {
        const last = i === crumbs.length - 1;
        return (
          <li key={`${i}-${c.label}`} className={`flex items-center gap-1 ${last ? 'min-w-0' : 'hidden shrink-0 md:flex'}`}>
            {(i > 0 || onHome) && <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-white/40 md:block" aria-hidden />}
            {last
              ? <span aria-current="page" className="truncate font-bold text-white">{c.label}</span>
              : c.onClick
                ? <button type="button" onClick={c.onClick} className="rounded-md px-1 text-white/70 transition-colors hover:text-white">{c.label}</button>
                : <span className="px-1 text-white/65">{c.label}</span>}
          </li>
        );
      })}
    </ol>
  </nav>
);

const MENU_ITEM = 'flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-ink transition-colors hover:bg-tint focus-visible:bg-tint';

export type Density = 'compact' | 'normal' | 'relaxed';
const DENSITIES: [Density, string][] = [['compact', 'Gọn'], ['normal', 'Vừa'], ['relaxed', 'Rộng']];

const AccountMenu: React.FC<{
  username: string; roleLabel: string; density: Density; onDensity: (d: Density) => void;
  onPassword: () => void; onLogout: () => void; onMobileUi?: () => void;
}> = ({ username, roleLabel, density, onDensity, onPassword, onLogout, onMobileUi }) => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const items = () => [...(box.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
    items()[0]?.focus({ preventScroll: true });
    const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); trigger.current?.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const l = items();
      l[(l.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length]?.focus();
    };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  const pick = (fn: () => void) => () => { setOpen(false); fn(); };
  return (
    <div ref={box} className="relative">
      <button ref={trigger} type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="Tài khoản"
        className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg pl-1 pr-1.5 text-xs text-white/80 transition-colors hover:bg-white/10">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-bold uppercase text-brand" data-no-i18n aria-hidden>{username.trim().charAt(0)}</span>
        <strong className="hidden max-w-32 truncate text-white xl:block" data-no-i18n>{username}</strong>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div role="menu" className="ui-rise absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl border border-line bg-white py-1.5 shadow-lg">
          <div className="mb-1.5 border-b border-line px-3.5 pb-2.5 pt-1">
            <strong className="block truncate text-sm text-ink" data-no-i18n>{username}</strong>
            <span className="text-xs text-muted" data-no-i18n>{roleLabel}</span>
          </div>
          <div role="group" aria-label="Giãn dòng trong bảng" className="px-3.5 py-2">
            <div className="mb-1.5 flex items-center gap-2.5 text-sm text-ink"><Rows3 className="h-4 w-4 text-muted" /><span>Giãn dòng trong bảng</span></div>
            <div className={`${SEG} w-full`}>
              {DENSITIES.map(([d, label]) => <button key={d} type="button" role="menuitemradio" aria-checked={density === d} onClick={() => onDensity(d)} className={`${segBtn(density === d)} flex-1`}>{label}</button>)}
            </div>
          </div>
          {onMobileUi && <button type="button" role="menuitem" onClick={pick(onMobileUi)} className={MENU_ITEM}><Smartphone className="h-4 w-4 text-muted" /><span>Xem bản điện thoại</span></button>}
          <button type="button" role="menuitem" onClick={pick(onPassword)} className={MENU_ITEM}><KeyRound className="h-4 w-4 text-muted" /><span>Đổi mật khẩu</span></button>
          <div className="my-1.5 border-t border-line" />
          <button type="button" role="menuitem" onClick={pick(onLogout)} className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-red-700 transition-colors hover:bg-red-50 focus-visible:bg-red-50"><LogOut className="h-4 w-4" /><span>Đăng xuất</span></button>
        </div>
      )}
    </div>
  );
};

const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform);

export const Topbar: React.FC<React.ComponentProps<typeof AccountMenu> & {
  crumbs: Crumb[];
  /** Mô tả ngắn cạnh tên màn hình, cho màn không có đầu trang riêng. */
  note?: string;
  onHome?: () => void;
  /** Có thì hiện nút ☰ (menu đang ẩn hoặc là ngăn kéo). */
  onMenu?: () => void;
  onSearch: () => void;
  /** Ô tìm riêng của màn hình (Ứng viên): chiếm chỗ giữa, tìm nhanh thu thành nút. */
  children?: React.ReactNode;
  alerts: React.ReactNode;
}> = ({ crumbs, note, onHome, onMenu, onSearch, children, alerts, ...account }) => (
  <header className="on-dark sticky top-0 z-[35] flex h-14 shrink-0 items-center gap-2 bg-brand px-3 text-white md:gap-4 md:px-6">
    {onMenu && (
      <button type="button" onClick={onMenu} aria-label="Mở menu" title="Mở menu" className="-ml-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/10"><Menu className="h-5 w-5" /></button>
    )}
    <Breadcrumb crumbs={crumbs} onHome={onHome} />
    {note && <span className="hidden min-w-0 truncate text-sm text-white/75 lg:block">{note}</span>}
    <div className="flex min-w-0 flex-1 justify-center">{children && <div className="w-full max-w-md">{children}</div>}</div>
    <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
      <button type="button" onClick={onSearch} aria-label="Tìm nhanh" title={`Tìm nhanh (${isMac ? '⌘' : 'Ctrl'} K)`}
        className={`inline-flex h-9 items-center gap-2 rounded-lg text-sm text-white/75 transition-colors hover:bg-white/20 hover:text-white ${children ? 'w-9 justify-center' : 'w-9 justify-center lg:w-64 lg:justify-start lg:bg-white/10 lg:px-3'}`}>
        <Search className="h-4 w-4 shrink-0" />
        {!children && <><span className="hidden flex-1 truncate text-left lg:block">Tìm nhanh...</span><kbd className="hidden rounded-sm bg-white/15 px-1.5 font-sans text-2xs lg:block" data-no-i18n>{isMac ? '⌘K' : 'Ctrl K'}</kbd></>}
      </button>
      {alerts}
      <LangSwitch className="hidden border-white/30 bg-white sm:inline-flex" />
      <AccountMenu {...account} />
    </div>
  </header>
);
