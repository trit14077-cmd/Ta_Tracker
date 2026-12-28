// Menu trái. Máy tính: cột cố định, kéo đổi độ rộng, thu gọn thì ẩn hẳn (nút ☰ ở thanh trên mở lại).
// Tablet và điện thoại (dưới 1024px): ngăn kéo, để phần nội dung dùng trọn bề ngang.
import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronsLeft, X } from 'lucide-react';
import type { NavGroup } from './navModel.ts';

const GROUPS_KEY = 'ta_nav_groups';
const readGroups = (): Record<string, boolean> => {
  try {
    return JSON.parse(localStorage.getItem(GROUPS_KEY) || '{}') as Record<string, boolean>;
  } catch {
    return {};
  }
};

interface Props {
  groups: NavGroup[];
  activeId: string;
  activeChild?: string;
  onSelect: (id: string, child?: string) => void;
  logoUrl: string;
  user: { name: string; role: string; code: string | null };
  /** Ngăn kéo (tablet, điện thoại) thay cho cột cố định. */
  drawer: boolean;
  open: boolean;
  onClose: () => void;
  /** Máy tính: đang ẩn. */
  hidden: boolean;
  width: number;
  resizing: boolean;
  onResizeStart: (e: React.PointerEvent<HTMLDivElement>) => void;
  onToggle: () => void;
}

export const Sidebar: React.FC<Props> = ({ groups, activeId, activeChild, onSelect, logoUrl, user, drawer, open, onClose, hidden, width, resizing, onResizeStart, onToggle }) => {
  const [groupState, setGroupState] = useState<Record<string, boolean>>(readGroups);
  const panel = useRef<HTMLElement>(null);
  const setGroup = (title: string, on: boolean) => setGroupState((prev) => {
    const next = { ...prev, [title]: on };
    try { localStorage.setItem(GROUPS_KEY, JSON.stringify(next)); } catch { /* không nhớ được thì thôi */ }
    return next;
  });

  useEffect(() => {
    if (!drawer || !open) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    panel.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus({ preventScroll: true });
    return () => document.removeEventListener('keydown', onKey);
  }, [drawer, open, onClose]);

  const shown = drawer ? open : !hidden;
  return (
    <>
      {drawer && open && <div className="ui-fade fixed inset-0 z-40 bg-charcoal/50" onClick={onClose} aria-hidden="true" />}
      <aside
        ref={panel}
        aria-label="Menu chính"
        // inert: menu đang ẩn thì phím Tab không lọt vào.
        inert={!shown}
        style={{ width: drawer ? 272 : width }}
        className={`on-dark shrink-0 flex-col overflow-hidden bg-brand text-slate-300 ${
          drawer
            ? `fixed inset-y-0 left-0 z-40 flex max-w-[86vw] transition-transform duration-200 ${open ? 'shadow-xl' : '-translate-x-full'}`
            : `sticky top-0 h-dvh border-r border-white/10 ${hidden ? 'hidden' : 'flex'} ${resizing ? '' : 'transition-[width] duration-200 ease-out'}`
        }`}
      >
        <div className="flex h-14 shrink-0 items-center gap-2.5 px-4">
          <img src={logoUrl} alt="THE SUPRA" className="h-8 w-8 shrink-0 object-contain" />
          <span className="min-w-0 flex-1 leading-tight">
            <b className="block truncate text-sm text-white" title="THE SUPRA - RECRUITMENT" data-no-i18n>THE SUPRA</b>
            <small className="block truncate text-2xs text-polo">Quản lý tuyển dụng</small>
          </span>
          <button type="button" onClick={drawer ? onClose : onToggle} aria-label={drawer ? 'Đóng menu' : 'Thu gọn thanh menu'} title={drawer ? 'Đóng menu' : 'Thu gọn thanh menu'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-polo transition-colors hover:bg-white/10 hover:text-white">
            {drawer ? <X className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4 [scrollbar-color:rgb(255_255_255/0.25)_transparent] [scrollbar-width:thin]">
          {groups.map((group, i) => {
            const hasActive = group.items.some((it) => it.id === activeId);
            // Chưa bấm lần nào: mở nhóm đầu và nhóm đang làm việc; nhóm còn lại gập để thấy trọn menu.
            const isOpen = groupState[group.title] ?? (hasActive || i === 0);
            const waiting = group.items.reduce((n, it) => n + (it.badge ?? 0), 0);
            return (
              <div key={group.title} className={i ? 'mt-3' : 'mt-1'}>
                <button type="button" onClick={() => setGroup(group.title, !isOpen)} aria-expanded={isOpen}
                  className="flex h-7 w-full items-center gap-2 rounded-md px-2.5 text-2xs font-semibold uppercase tracking-wider text-polo transition-colors hover:text-white">
                  <span className="truncate">{group.title}</span>
                  {!isOpen && (hasActive || waiting > 0) && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${waiting > 0 ? 'bg-amber-300' : 'bg-white'}`} aria-hidden />}
                  <ChevronDown className={`ml-auto h-3.5 w-3.5 shrink-0 transition-transform ${isOpen ? '' : '-rotate-90'}`} aria-hidden />
                </button>
                {isOpen && (
                  <ul className="mt-0.5 space-y-0.5">
                    {group.items.map((it) => {
                      const on = it.id === activeId;
                      const Icon = it.icon;
                      return (
                        <li key={it.id}>
                          <button type="button" onClick={() => onSelect(it.id)} aria-current={on ? 'page' : undefined}
                            className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors ${on ? 'bg-white font-semibold text-brand shadow-sm' : 'font-medium text-slate-200 hover:bg-white/10 hover:text-white'}`}>
                            <Icon className={`h-[18px] w-[18px] shrink-0 ${on ? 'text-brand' : 'text-polo'}`} />
                            <span className="truncate">{it.label}</span>
                            {Boolean(it.badge) && <span className={`ml-auto min-w-5 rounded-full px-1.5 text-center text-2xs font-bold tabular-nums ${on ? 'bg-brand text-white' : 'bg-white/20 text-white'}`} data-no-i18n>{it.badge! > 99 ? '99+' : it.badge}</span>}
                          </button>
                          {on && it.children && it.children.length > 0 && (
                            <ul className="my-1 ml-[19px] space-y-0.5 border-l border-white/20 pl-3">
                              {it.children.map((c, ci) => {
                                const con = activeChild ? activeChild === c.id : ci === 0;
                                return (
                                  <li key={c.id}>
                                    <button type="button" aria-current={con ? 'true' : undefined} onClick={() => onSelect(it.id, c.id)}
                                      className={`flex h-8 w-full items-center rounded-lg px-2.5 text-left text-xs transition-colors ${con ? 'bg-white/15 font-semibold text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
                                      <span className="truncate">{c.label}</span>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2.5 border-t border-white/10 px-4 py-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-bold uppercase text-white" data-no-i18n aria-hidden>{user.name.trim().charAt(0)}</span>
          <span className="min-w-0 leading-tight">
            <b className="block truncate text-sm font-semibold text-white" data-no-i18n>{user.name}</b>
            <small className="block truncate text-2xs text-polo" data-no-i18n>{[user.role, user.code].filter(Boolean).join(' · ')}</small>
          </span>
        </div>

        {!drawer && (
          <div onPointerDown={onResizeStart} onDoubleClick={onToggle} title="Kéo để đổi độ rộng, nhấp đúp để thu gọn hoặc mở rộng"
            className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize hover:bg-steel/60 active:bg-steel" />
        )}
      </aside>
    </>
  );
};
