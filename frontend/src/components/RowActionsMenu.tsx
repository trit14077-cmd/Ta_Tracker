// Giao diện mới (PR3): nút ☰ cuối/đầu dòng bảng, bấm mở menu thao tác.
// Menu dùng position: fixed để không bị khung cuộn ngang của bảng cắt mất; cuộn trang hoặc bấm ra ngoài thì đóng.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Menu } from 'lucide-react';

export type RowAction = { label: string; icon?: React.ReactNode; onClick: () => void };

export const RowActionsMenu: React.FC<{ actions: RowAction[]; label: string }> = ({ actions, label }) => {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !btn.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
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
    setPos({ top: below ? r.bottom + 4 : Math.max(8, r.top - 4 - height), left: Math.min(r.left, window.innerWidth - 200) });
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={Boolean(pos)}
        aria-label={label}
        title={label}
        className="inline-flex items-center gap-0.5 h-7 px-2 rounded-md bg-[#10205E] text-white hover:bg-[#1B2F7A]"
      >
        <Menu className="w-3.5 h-3.5" />
        <ChevronDown className="w-3 h-3 opacity-80" />
      </button>
      {pos &&
        // Render ra body: tránh bị khung cha (sticky/overflow/backdrop-filter/transform) cắt hoặc đẩy lệch.
        createPortal(
          <div ref={menu} role="menu" className="fixed z-[100] w-48 rounded-lg border border-slate-200 bg-white py-1 shadow-xl text-left" style={{ top: pos.top, left: pos.left }}>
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
                className="w-full flex items-center gap-2 px-3 h-9 text-xs text-slate-700 hover:bg-slate-50 hover:text-[#10205E]"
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
