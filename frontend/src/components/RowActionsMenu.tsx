// Thao tác của một dòng bảng: nút "..." luôn hiện (chuột, bàn phím, cảm ứng) và các nút nhanh (quick) hiện khi rê chuột hoặc khi được focus.
// Menu dùng position: fixed để không bị khung cuộn ngang của bảng cắt mất; cuộn trang hoặc bấm ra ngoài thì đóng.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';

export type RowAction = { label: string; icon?: React.ReactNode; onClick: () => void; /** Hiện thêm thành nút nhanh khi rê chuột vào dòng. */ quick?: boolean };

const ROW_BTN = 'inline-flex h-7 shrink-0 items-center justify-center rounded-md text-brand hover:bg-tint';

/** Nút mở menu nổi. Mũi tên lên / xuống để chọn, Esc để đóng. */
export const MenuButton: React.FC<{ actions: RowAction[]; label: string; className: string; children: React.ReactNode; disabled?: boolean; width?: number }> = ({ actions, label, className, children, disabled, width = 192 }) => {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const items = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
    items()[0]?.focus({ preventScroll: true });
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !btn.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Tab') {
        if (e.key === 'Escape') e.preventDefault();
        close();
        btn.current?.focus({ preventScroll: true });
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const l = items(), i = l.indexOf(document.activeElement as HTMLElement);
        l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length]?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [pos]);

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (pos) {
      setPos(null);
      return;
    }
    const r = btn.current!.getBoundingClientRect();
    const height = actions.length * 36 + 8;
    const below = r.bottom + 4 + height <= window.innerHeight;
    setPos({ top: below ? r.bottom + 4 : Math.max(8, r.top - 4 - height), left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) });
  };

  return (
    <>
      <button ref={btn} type="button" onClick={toggle} disabled={disabled} aria-haspopup="menu" aria-expanded={Boolean(pos)} aria-label={label} title={label} className={className}>
        {children}
      </button>
      {pos &&
        // Render ra body: tránh bị khung cha (sticky/overflow/backdrop-filter/transform) cắt hoặc đẩy lệch.
        createPortal(
          <div ref={menu} role="menu" aria-label={label} className="fixed z-[100] rounded-lg border border-line bg-white py-1 text-left shadow-xl" style={{ top: pos.top, left: pos.left, width }}
            onDoubleClick={(e) => e.stopPropagation()}>
            {actions.map((a) => (
              <button
                key={a.label}
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setPos(null);
                  a.onClick();
                }}
                className="flex h-9 w-full items-center gap-2 px-3 text-xs text-ink-soft hover:bg-tint hover:text-brand focus-visible:bg-tint"
              >
                {a.icon}
                {a.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
};

export const RowActionsMenu: React.FC<{ actions: RowAction[]; label: string }> = ({ actions, label }) => (
  <span className="inline-flex items-center">
    <MenuButton actions={actions} label={label} className={`${ROW_BTN} w-7`}><MoreHorizontal className="h-4 w-4" /></MenuButton>
    {actions.filter((a) => a.quick).map((a) => (
      <button key={a.label} type="button" title={a.label} aria-label={a.label} onClick={(e) => { e.stopPropagation(); a.onClick(); }}
        className={`${ROW_BTN} w-6 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:hidden`}>
        {a.icon}
      </button>
    ))}
  </span>
);
