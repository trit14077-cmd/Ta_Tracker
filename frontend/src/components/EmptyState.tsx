// Task 22: khung "màn hình trống" dùng chung – biểu tượng + 1 câu nói vì sao trống + 1–2 nút làm tiếp.
// 3 trường hợp: chưa có dữ liệu (nút tạo / nhập), đang lọc không khớp (nút Xóa bộ lọc), không có quyền (không nút).
// Màu xám nhạt; cam chỉ dành cho cảnh báo.
import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { FilterX, Inbox, Lock } from 'lucide-react';

export type EmptyKind = 'empty' | 'filtered' | 'no_access';

export interface EmptyAction {
  label: string;
  onClick: () => void;
  icon?: LucideIcon;
  /** nút chính (nền xanh); mặc định nút đầu là chính */
  primary?: boolean;
}

interface Props {
  kind?: EmptyKind;
  title: string;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  actions?: EmptyAction[];
  /** bản gọn cho ô nhỏ (cột Kanban, khối trên trang chủ) */
  compact?: boolean;
  className?: string;
}

const DEFAULT_ICON: Record<EmptyKind, LucideIcon> = { empty: Inbox, filtered: FilterX, no_access: Lock };

export const EmptyState: React.FC<Props> = ({ kind = 'empty', title, hint, icon, actions = [], compact, className = '' }) => {
  const Icon = icon ?? DEFAULT_ICON[kind];
  const shown = kind === 'no_access' ? [] : actions;
  return (
    <div
      role="status"
      data-empty-kind={kind}
      className={`flex flex-col items-center justify-center text-center ${compact ? 'py-6 px-3 gap-1.5' : 'py-10 px-6 gap-2'} ${className}`}
    >
      <span className={`inline-flex items-center justify-center rounded-full bg-slate-100 text-slate-400 ${compact ? 'w-9 h-9' : 'w-12 h-12'}`}>
        <Icon className={compact ? 'w-4 h-4' : 'w-6 h-6'} />
      </span>
      <p className={`font-semibold text-slate-700 ${compact ? 'text-xs' : 'text-sm'}`}>{title}</p>
      {hint && <p className="text-xs text-slate-500 max-w-md">{hint}</p>}
      {shown.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
          {shown.map((a, i) => {
            const primary = a.primary ?? i === 0;
            const A = a.icon;
            return (
              <button
                key={a.label}
                type="button"
                onClick={a.onClick}
                className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold rounded-md ${
                  primary ? 'text-white bg-[#10205E] hover:bg-[#1B2F7A]' : 'text-slate-700 bg-white border border-slate-300 hover:bg-slate-50'
                }`}
              >
                {A && <A className="w-3.5 h-3.5" />}
                {a.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

/** Trong bảng: 1 dòng chiếm hết số cột, bọc EmptyState. */
export const EmptyRow: React.FC<Props & { colSpan: number }> = ({ colSpan, ...p }) => (
  <tr>
    <td colSpan={colSpan} className="p-0">
      <EmptyState {...p} />
    </td>
  </tr>
);
