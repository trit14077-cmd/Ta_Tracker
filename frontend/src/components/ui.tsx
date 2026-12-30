// Bộ thành phần giao diện dùng chung của cả app. Màn hình không tự viết kiểu nút, ô nhập, thẻ, tab...; lấy ở đây.
// Màu nút theo ý nghĩa: xanh đậm = việc chính, xanh lá = Excel, cam = hủy / bỏ hàng loạt, đỏ = xóa, viền = việc phụ.
// Cỡ: thường cao 36px (h-9), nhỏ cao 32px (h-8) dùng trong bảng và thanh công cụ dày. Cửa sổ, hộp xác nhận: overlay.tsx.
import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, ChevronLeft, ChevronRight, ChevronsUpDown, Info, Loader2, X, XCircle } from 'lucide-react';
import { compareCells, type SortDir } from '../lib/tableSort';

/* ---------- nút ---------- */
const base = 'inline-flex items-center justify-center gap-2 h-9 px-3.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed';
const small = 'inline-flex items-center justify-center gap-1.5 h-8 px-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed';
const TONE = {
  primary: 'text-white bg-brand border border-brand hover:bg-brand-hover hover:border-brand-hover active:bg-brand-dark',
  excel: 'text-white bg-emerald-700 border border-emerald-700 hover:bg-emerald-800 active:bg-emerald-900',
  warn: 'text-white bg-amber-700 border border-amber-700 hover:bg-amber-800 active:bg-amber-900',
  danger: 'text-white bg-red-600 border border-red-600 hover:bg-red-700 active:bg-red-800',
  dangerOutline: 'text-red-700 bg-white border border-red-200 hover:bg-red-50 hover:border-red-300 active:bg-red-100',
  outline: 'text-brand bg-white border border-line-strong hover:bg-tint hover:border-polo active:bg-blue-100',
  ghost: 'text-ink-soft border border-transparent hover:bg-tint hover:text-brand active:bg-blue-100',
  on: 'text-brand bg-tint border border-brand',
} as const;
export const BTN = {
  primary: `${base} ${TONE.primary}`,
  excel: `${base} ${TONE.excel}`,
  warn: `${base} ${TONE.warn}`,
  danger: `${base} ${TONE.danger}`,
  dangerOutline: `${base} ${TONE.dangerOutline}`,
  outline: `${base} ${TONE.outline}`,
  ghost: `${base} ${TONE.ghost}`,
  /** Nút viền đang bật (vd. "Bộ lọc" khi đang có lọc). */
  outlineOn: `${base} ${TONE.on}`,
  primarySm: `${small} ${TONE.primary}`,
  excelSm: `${small} ${TONE.excel}`,
  warnSm: `${small} ${TONE.warn}`,
  dangerSm: `${small} ${TONE.danger}`,
  dangerOutlineSm: `${small} ${TONE.dangerOutline}`,
  outlineSm: `${small} ${TONE.outline}`,
  ghostSm: `${small} ${TONE.ghost}`,
  outlineOnSm: `${small} ${TONE.on}`,
} as const;
/** Nút chỉ có biểu tượng. Luôn kèm aria-label và title. */
export const ICON_BTN = 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-tint hover:text-brand active:bg-blue-100 disabled:opacity-40 disabled:cursor-not-allowed';
/** Như ICON_BTN, dùng cho nút xóa. */
export const ICON_BTN_DANGER = 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-red-50 hover:text-red-700 active:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed';
/** Nút trông như liên kết trong câu chữ hoặc trong ô bảng. */
export const LINK_BTN = 'font-semibold text-steel underline-offset-2 hover:text-brand hover:underline disabled:opacity-50 disabled:cursor-not-allowed';
export const LINK_DANGER = 'font-semibold text-red-700 underline-offset-2 hover:underline disabled:opacity-50 disabled:cursor-not-allowed';

type Variant = Exclude<keyof typeof BTN, `${string}Sm`>;
/** Nút có trạng thái đang chạy: hiện vòng xoay và khóa bấm lặp. */
export const Button: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'md' | 'sm'; loading?: boolean }> = ({
  variant = 'outline', size = 'md', loading, disabled, className = '', children, type = 'button', ...rest
}) => (
  <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={`${BTN[size === 'sm' ? (`${variant}Sm` as keyof typeof BTN) : variant]} ${className}`} {...rest}>
    {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
    {children}
  </button>
);

/* ---------- ô nhập ---------- */
/** Ô nhập / chọn: FIELD rộng hết khung, FIELD_BASE tự đặt bề rộng, FIELD_SM cỡ nhỏ (trong bảng, thanh công cụ dày). */
export const FIELD_BASE = 'h-9 px-2.5 rounded-lg border border-line-strong bg-white text-sm text-ink transition-shadow';
export const FIELD = `w-full ${FIELD_BASE}`;
export const FIELD_SM = 'h-8 px-2 rounded-lg border border-line-strong bg-white text-xs text-ink transition-shadow';
/** Ô nhiều dòng. */
export const AREA = 'w-full px-2.5 py-2 rounded-lg border border-line-strong bg-white text-sm text-ink transition-shadow';
/** Nhãn phía trên ô nhập trong form. */
export const LABEL = 'mb-1 block text-xs font-semibold text-ink-soft';

/* ---------- chữ và bố cục ---------- */
/** Bậc tiêu đề: trang (đầu trang ảnh) > mục lớn > thẻ > mục con > nhóm nhỏ. */
export const H = {
  section: 'text-lg font-bold text-ink',
  card: 'text-base font-bold text-ink',
  sub: 'text-sm font-semibold text-ink',
  group: 'text-xs font-bold uppercase tracking-wide text-ink-soft',
} as const;
/** Khung trắng chuẩn; CARD_PAD khi nội dung không phải bảng. */
export const CARD = 'bg-white border border-line rounded-xl shadow-sm';
export const CARD_PAD = `${CARD} p-4`;

/** Đầu một khối: tiêu đề bên trái, mô tả bên dưới, nút bên phải. */
export const SectionHead: React.FC<{ title: React.ReactNode; hint?: React.ReactNode; children?: React.ReactNode; className?: string }> = ({ title, hint, children, className = '' }) => (
  <div className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-2 ${className}`}>
    <div className="min-w-0">
      <h3 className={H.card}>{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </div>
);

/** Ô tiêu đề bảng (màu nền do CSS chung). */
export const TH = 'px-1.5 py-2 font-semibold text-xs text-ink-soft text-left';
export const TH_R = 'px-1.5 py-2 font-semibold text-xs text-ink-soft text-right';

/** Ô lọc "nhãn nằm trên viền". */
export const FilterField: React.FC<{ label: string; className?: string; children: React.ReactNode }> = ({ label, className = 'w-44', children }) => (
  <div className={`fl ${className}`}>
    <label>{label}</label>
    {children}
  </div>
);

/** Khung trắng chứa hàng ô lọc + nút; nút đặt trong <FilterActions> sẽ dạt sang phải. */
export const FilterCard: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="bg-white rounded-xl border border-line shadow-sm px-4 pt-5 pb-4 flex flex-wrap items-end gap-x-3 gap-y-5">{children}</div>
);
export const FilterActions: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>
);

/** Nhóm nút bật/tắt (chọn một trong vài chế độ xem): khung viền chung, nút đang chọn nền xanh đậm. Dùng: <div className={SEG}> + segBtn(on). */
export const SEG = 'inline-flex flex-wrap p-0.5 gap-0.5 rounded-lg border border-line-strong bg-white';
export function segBtn(on: boolean): string {
  return `inline-flex items-center gap-1.5 h-[30px] px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${on ? 'bg-brand text-white' : 'text-slate-600 hover:bg-slate-100'}`;
}

/** Chip lọc chọn một (ví dụ chọn tháng): nút tròn rời nhau, đang chọn nền xanh đậm. */
export function chipBtn(on: boolean): string {
  return `h-8 px-3 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap ${on ? 'bg-brand text-white border-brand' : 'bg-white text-slate-600 border-line-strong hover:bg-slate-50'}`;
}

/** Tab con gạch chân xanh đậm. */
export function subTab(on: boolean): string {
  return `px-3 py-2 text-sm border-b-2 -mb-px transition-colors ${on ? 'border-brand text-brand font-semibold' : 'border-transparent text-slate-500 hover:text-slate-800'}`;
}

/* ---------- thông báo tại chỗ ---------- */
/** Màu trạng thái dùng chung (khớp ffmTone): chữ và phần tô. */
export const TONE_TEXT = { bad: 'text-bad', warn: 'text-warn', good: 'text-good', none: 'text-muted' } as const;
export const TONE_FILL = { bad: 'bg-bad-fill', warn: 'bg-warn-fill', good: 'bg-good-fill', none: 'bg-slate-300' } as const;

export type BannerTone = 'error' | 'success' | 'warning' | 'info';
export const BANNER: Record<BannerTone, string> = {
  error: 'rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800',
  success: 'rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900',
  warning: 'rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900',
  info: 'rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-sm text-blue-900',
};
const BANNER_ICON = { error: XCircle, success: CheckCircle2, warning: AlertTriangle, info: Info } as const;
export const Banner: React.FC<{ tone?: BannerTone; onClose?: () => void; action?: React.ReactNode; className?: string; children: React.ReactNode }> = ({ tone = 'info', onClose, action, className = '', children }) => {
  const Icon = BANNER_ICON[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2.5 ${BANNER[tone]} ${className}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 whitespace-pre-line break-words">{children}</div>
      {action}
      {onClose && <button type="button" onClick={onClose} aria-label="Đóng" className="shrink-0 rounded-sm p-0.5 opacity-70 hover:opacity-100"><X className="h-4 w-4" /></button>}
    </div>
  );
};

/* ---------- đang tải ---------- */
export const Loading: React.FC<{ children?: React.ReactNode; className?: string }> = ({ children = 'Đang tải...', className = 'py-8' }) => (
  <div role="status" className={`flex items-center justify-center gap-2 text-sm text-muted ${className}`}>
    <Loader2 className="h-4 w-4 animate-spin text-steel" aria-hidden /><span>{children}</span>
  </div>
);
/** Dòng chờ trong bảng: khung xám nhấp nháy thay cho chữ, đỡ giật khi số liệu về. */
export const LoadingRows: React.FC<{ cols: number; rows?: number }> = ({ cols, rows = 5 }) => (
  <>
    {Array.from({ length: rows }, (_, i) => (
      <tr key={i} className="border-t border-line">
        <td colSpan={cols} className="px-3 py-2.5">
          {i === 0 && <span role="status" className="sr-only">Đang tải...</span>}
          <span className="block h-3.5 animate-pulse rounded-sm bg-slate-100" style={{ width: `${92 - ((i * 13) % 34)}%` }} />
        </td>
      </tr>
    ))}
  </>
);

/* ---------- bảng ---------- */
export type { SortDir };
export interface SortState<K extends string> { key: K; dir: SortDir }
/** Đúng kiểu prop sort của ColumnTools. */
export interface ColumnSort { by: string; dir: SortDir; columns: string[]; onSort: (key: string | null, dir: SortDir) => void }
/** Sắp xếp danh sách đã tải sẵn. Bấm tiêu đề cột: tăng, giảm, rồi về thứ tự ban đầu. */
export function useSort<T, K extends string>(rows: T[], value: (row: T, key: K) => unknown): { sorted: T[]; sort: SortState<K> | null; toggle: (key: K) => void; tools: (columns: K[]) => ColumnSort } {
  const [sort, setSort] = useState<SortState<K> | null>(null);
  // value thường là hàm viết ngay trong màn hình (đổi mỗi lần vẽ) nên không đưa vào danh sách theo dõi.
  const sorted = useMemo(() => (sort ? [...rows].sort((a, b) => compareCells(value(a, sort.key), value(b, sort.key), sort.dir)) : rows), [rows, sort]);
  const toggle = (key: K) => setSort((s) => (s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null));
  // Bảng có menu cột ▾ (ColumnTools) dùng chung trạng thái sắp xếp này.
  const tools = (columns: K[]): ColumnSort => ({ by: sort?.key ?? '', dir: sort?.dir ?? 'asc', columns, onSort: (key, dir) => setSort(key ? { key: key as K, dir } : null) });
  return { sorted, sort, toggle, tools };
}
export function SortTh<K extends string>({ k, sort, toggle, children, className = 'px-3 py-2', right }: {
  k: K; sort: SortState<K> | null; toggle: (key: K) => void; children: React.ReactNode; className?: string; right?: boolean;
}) {
  const dir = sort?.key === k ? sort.dir : null;
  const Icon = dir === 'asc' ? ArrowUp : dir === 'desc' ? ArrowDown : ChevronsUpDown;
  return (
    <th className={className} aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}>
      <button type="button" onClick={() => toggle(k)} title="Bấm để sắp xếp" className={`inline-flex items-center gap-1 font-semibold ${right ? 'w-full justify-end' : ''}`}>
        {children}<Icon className={`h-3 w-3 shrink-0 ${dir ? '' : 'opacity-50'}`} aria-hidden />
      </button>
    </th>
  );
}

/** Dòng bảng bấm để mở: chuột bấm được, bàn phím Tab tới rồi Enter cũng mở được. */
export function rowAction(open: () => void) {
  return {
    onClick: open,
    tabIndex: 0,
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); open(); } },
  };
}

/** Phân trang chuẩn: số dòng đang xem, cỡ trang, trang trước / sau. */
export const Pagination: React.FC<{
  page: number; totalPages: number; onPage: (p: number) => void; total?: number; pageSize?: number;
  sizes?: number[]; onPageSize?: (n: number) => void; loading?: boolean; className?: string; children?: React.ReactNode;
}> = ({ page, totalPages, onPage, total, pageSize, sizes, onPageSize, loading, className = '', children }) => {
  const from = total && pageSize ? (page - 1) * pageSize + 1 : 0;
  const to = total && pageSize ? Math.min(total, page * pageSize) : 0;
  const nf = (n: number) => n.toLocaleString('vi-VN');
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2 text-xs text-muted ${className}`}>
      <div className="flex flex-wrap items-center gap-3">
        {total !== undefined && (
          <span>{total ? <><b className="text-ink tabular-nums" data-no-i18n>{from ? `${nf(from)}–${nf(to)}` : nf(total)}</b>{from > 0 && <> / <b className="text-ink tabular-nums" data-no-i18n>{nf(total)}</b></>} <span>dòng</span></> : 'Không có dòng nào'}</span>
        )}
        {children}
      </div>
      <div className="flex items-center gap-2">
        {sizes && onPageSize && pageSize !== undefined && (
          <label className="inline-flex items-center gap-1.5"><span>Số dòng mỗi trang</span>
            <select value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} className={FIELD_SM}>
              {sizes.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
        <button type="button" aria-label="Trang trước" title="Trang trước" disabled={page <= 1 || loading} onClick={() => onPage(Math.max(1, page - 1))} className={`${BTN.outlineSm} !w-8 !px-0`}><ChevronLeft className="h-4 w-4" /></button>
        <span className="tabular-nums text-ink-soft">Trang {page} / {Math.max(1, totalPages)}</span>
        <button type="button" aria-label="Trang sau" title="Trang sau" disabled={page >= totalPages || loading} onClick={() => onPage(Math.min(totalPages, page + 1))} className={`${BTN.outlineSm} !w-8 !px-0`}><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
};

/** Thanh việc làm hàng loạt: chỉ hiện khi đã chọn dòng. */
export const BulkBar: React.FC<{ count: number; onClear: () => void; children: React.ReactNode; className?: string }> = ({ count, onClear, children, className = '' }) =>
  count > 0 ? (
    <div className={`flex flex-wrap items-center gap-2 rounded-xl border border-polo bg-tint px-3 py-2 text-sm text-ink ${className}`}>
      <span><span>Đã chọn</span> <b className="tabular-nums" data-no-i18n>{count}</b></span>
      <span className="mx-1 h-5 w-px bg-polo" aria-hidden />
      {children}
      <button type="button" onClick={onClear} className={`${BTN.ghostSm} ml-auto`}><X className="h-3.5 w-3.5" /> Bỏ chọn</button>
    </div>
  ) : null;
