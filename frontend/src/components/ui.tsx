// Bộ class và khối dùng chung cho giao diện mới (xanh royal #10205E). Các màn hình dùng chung để nút,
// ô lọc, tab con trông giống nhau. Màu nút theo ý nghĩa: royal = chính / tạo mới, xanh lá = Excel,
// cam = hủy / drop hàng loạt, viền = phụ.
import React from 'react';

const base = 'inline-flex items-center justify-center gap-2 h-10 px-4 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed';
export const BTN = {
  primary: `${base} text-white bg-[#10205E] hover:bg-[#1B2F7A]`,
  excel: `${base} text-white bg-emerald-600 hover:bg-emerald-700`,
  warn: `${base} text-white bg-amber-600 hover:bg-amber-700`,
  danger: `${base} text-white bg-red-600 hover:bg-red-700`,
  outline: `${base} text-[#10205E] bg-white border border-[#D5DBE6] hover:bg-slate-50`,
  /** Nút chính cỡ nhỏ (h-8, chữ 12px) cho thao tác trong bảng, khung phụ, panel. */
  primarySm: 'inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap text-white bg-[#10205E] hover:bg-[#1B2F7A] disabled:opacity-50 disabled:cursor-not-allowed',
  /** Nút xóa / hủy cỡ nhỏ (h-8, chữ 12px). */
  dangerSm: 'inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed',
  /** Nút viền (phụ) cỡ nhỏ (h-8, chữ 12px) cho thao tác trong bảng, khung phụ, panel. */
  outlineSm: 'inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap text-[#10205E] bg-white border border-[#D5DBE6] hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed',
  /** Nút viền đang bật (bật/tắt bảng phụ). */
  outlineOn: `${base} text-[#10205E] bg-[#E8ECF8] border border-[#10205E]`,
};

/** Ô tiêu đề cột bảng dùng chung (chữ nhỏ, đậm, màu xám xanh như bảng Tổng quan). Căn phải thêm TH_R. */
export const TH = 'px-1.5 py-2 font-semibold text-xs text-[#56607F] text-left';
export const TH_R = 'px-1.5 py-2 font-semibold text-xs text-[#56607F] text-right';

/** Ô chọn / ô nhập trong khung lọc (đặt trong FilterField để có nhãn nằm trên viền). */
export const FIELD = 'w-full h-10 px-2.5 rounded-lg border border-[#D5DBE6] bg-white text-[13px] text-slate-800 focus:outline-none focus:border-[#10205E]';

/** Ô lọc "nhãn nằm trên viền". */
export const FilterField: React.FC<{ label: string; className?: string; children: React.ReactNode }> = ({ label, className = 'w-44', children }) => (
  <div className={`fl ${className}`}>
    <label>{label}</label>
    {children}
  </div>
);

/** Khung trắng chứa hàng ô lọc + nút; nút đặt trong <FilterActions> sẽ dạt sang phải. */
export const FilterCard: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="bg-white rounded-xl border border-[#E6EAF1] shadow-sm px-4 pt-5 pb-4 flex flex-wrap items-end gap-x-3 gap-y-5">{children}</div>
);
export const FilterActions: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>
);

/** Nhóm nút bật/tắt (chọn một trong vài chế độ xem): khung viền chung, nút đang chọn nền royal. Dùng: <div className={SEG}> + segBtn(on). */
export const SEG = 'inline-flex flex-wrap p-0.5 gap-0.5 rounded-lg border border-[#D5DBE6] bg-white';
export function segBtn(on: boolean): string {
  return `inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${on ? 'bg-[#10205E] text-white' : 'text-slate-600 hover:bg-slate-100'}`;
}

/** Chip lọc chọn một (ví dụ chọn tháng): nút tròn rời nhau, đang chọn nền royal. */
export function chipBtn(on: boolean): string {
  return `h-8 px-3 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap ${on ? 'bg-[#10205E] text-white border-[#10205E]' : 'bg-white text-slate-600 border-[#D5DBE6] hover:bg-slate-50'}`;
}

/** Tab con gạch chân xanh royal. */
export function subTab(on: boolean): string {
  return `px-3 py-2 text-sm border-b-2 -mb-px transition-colors ${on ? 'border-[#10205E] text-[#10205E] font-semibold' : 'border-transparent text-slate-500 hover:text-slate-800'}`;
}
