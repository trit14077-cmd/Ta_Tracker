// Bảng danh sách dùng chung (Phase 4A): tiêu đề và cột tên đứng yên khi cuộn, chọn nhiều dòng, nút nhanh + menu "..." mỗi dòng,
// trạng thái đang tải / trống / lỗi nằm ngay trong bảng. Kéo độ rộng, ẩn cột và sắp xếp do ColumnTools lo.
// Màn hình tự giữ dữ liệu, bộ lọc và trang; bảng chỉ vẽ những dòng được đưa vào.
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { TriangleAlert, X } from 'lucide-react';
import { ColumnTools } from './ColumnTools.tsx';
import { EmptyState } from './EmptyState.tsx';
import { RowActionsMenu, type RowAction } from './RowActionsMenu.tsx';
import { LINK_BTN } from './ui.tsx';

export interface DataColumn<T> {
  key: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  /** Cột đứng yên bên trái (tên). Chỉ nên có một cột. */
  pinned?: boolean;
  /** Số canh phải. */
  align?: 'right' | 'center';
  /** Thuộc tính riêng của ô (title, style, className). */
  cellProps?: (row: T) => React.TdHTMLAttributes<HTMLTableCellElement>;
}

export interface RowSelection<T> {
  has: (row: T) => boolean;
  /** on = chọn, off = bỏ chọn các dòng này. */
  set: (rows: T[], on: boolean) => void;
  label: (row: T) => string;
}

type ToolProps = Omit<React.ComponentProps<typeof ColumnTools>, 'children' | 'locked'>;
interface Props<T> extends ToolProps {
  rows: T[];
  columns: DataColumn<T>[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  /** Lỗi tải và chưa có dòng nào để hiện. */
  failed?: { title: string; onRetry: () => void } | null;
  empty: React.ComponentProps<typeof EmptyState>;
  actions?: (row: T) => RowAction[];
  actionsLabel?: (row: T) => string;
  selection?: RowSelection<T>;
  rowProps?: (row: T, index: number) => React.HTMLAttributes<HTMLTableRowElement> & { 'data-tour'?: string };
  /** Chiều cao tối đa của khung cuộn; bỏ trống thì bảng dài theo nội dung. */
  maxHeight?: string;
}

const TH = 'sticky top-0 py-2.5 px-2 border-r border-line';
const ALIGN = { right: 'text-right', center: 'text-center' } as const;

/** Ô chọn; dòng có một phần được chọn thì hiện gạch ngang. */
const Check: React.FC<{ on: boolean; some?: boolean; label: string; onChange: (on: boolean) => void }> = ({ on, some, label, onChange }) => {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = Boolean(some) && !on; }, [some, on]);
  return <input ref={ref} type="checkbox" checked={on} aria-label={label} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 cursor-pointer rounded-sm accent-brand align-middle" />;
};

export function DataTable<T>({ rows, columns, rowKey, loading, failed, empty, actions, actionsLabel, selection, rowProps, maxHeight, ...tools }: Props<T>) {
  const box = useRef<HTMLDivElement>(null);
  // Vị trí đứng yên của cột Thao tác (--dt-act), cột tên (--dt-pin) và bề ngang khung nhìn (--dt-view): đo thật vì người dùng kéo được độ rộng.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const heads = [...el.querySelectorAll<HTMLElement>('thead th')].filter((th) => th.dataset.col === '_sel' || th.dataset.col === '#0');
    const measure = () => {
      const w = (key: string) => heads.find((th) => th.dataset.col === key)?.getBoundingClientRect().width ?? 0;
      // Chồng lên nhau 1px: đường kẻ giữa hai ô trôi theo bảng khi cuộn, không chồng thì lộ một khe hẹp.
      const act = Math.max(0, Math.floor(w('_sel')) - 1);
      el.style.setProperty('--dt-act', `${act}px`);
      el.style.setProperty('--dt-pin', `${Math.max(0, act + Math.floor(w('#0')) - 1)}px`);
      el.style.setProperty('--dt-view', `${el.clientWidth}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    [el, ...heads].forEach((x) => ro.observe(x));
    return () => ro.disconnect();
  }, [Boolean(selection), Boolean(actions)]);
  const span = columns.length + (actions ? 1 : 0) + (selection ? 1 : 0);
  const picked = selection ? rows.filter(selection.has).length : 0;
  const locked = ['_sel', '#0', ...columns.filter((c) => c.pinned).map((c) => c.key)];
  return (
    <div ref={box} className="relative overflow-auto" style={maxHeight ? { maxHeight } : undefined}>
      <ColumnTools {...tools} locked={locked}>
        <table className="tbl w-full" aria-busy={loading || undefined}>
          <thead>
            <tr className="border-b border-line bg-slate-100 font-semibold text-slate-700">
              {selection && (
                <th data-col="_sel" className={`${TH} left-0 z-30 w-10 min-w-10 bg-slate-100 text-center`}>
                  <Check on={rows.length > 0 && picked === rows.length} some={picked > 0} label="Chọn mọi dòng của trang này" onChange={(on) => selection.set(rows, on)} />
                </th>
              )}
              {/* data-col "#0": giữ độ rộng cột Thao tác mà người dùng đã lưu từ trước. */}
              {actions && <th data-col="#0" className={`${TH} left-(--dt-act) z-30 w-[84px] min-w-[84px] bg-slate-100 text-center`}>Thao tác</th>}
              {columns.map((c) => (
                <th key={c.key} data-col={c.key} aria-sort={tools.sort?.by === c.key ? (tools.sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={`${TH} z-20 whitespace-nowrap bg-slate-100 ${c.align ? ALIGN[c.align] : ''} ${c.pinned ? 'w-[180px] min-w-[180px] md:left-(--dt-pin) md:z-30' : ''}`}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {loading ? (
              Array.from({ length: 6 }, (_, i) => (
                <tr key={i} className="animate-pulse">
                  {Array.from({ length: Math.min(span, 11) }, (__, j) => <td key={j} className="border-r border-line px-3 py-3"><div className="h-3.5 w-20 rounded-sm bg-slate-200" /></td>)}
                </tr>
              ))
            ) : rows.length === 0 ? (
              // Khối thông báo rộng bằng khung nhìn và đứng yên, để vẫn thấy khi bảng đang cuộn ngang.
              <tr>
                <td colSpan={span} className="p-0">
                  <div className="sticky left-0 w-(--dt-view)">
                    {failed ? <EmptyState icon={TriangleAlert} title={failed.title} actions={[{ label: 'Thử lại', onClick: failed.onRetry }]} /> : <EmptyState {...empty} />}
                  </div>
                </td>
              </tr>
            ) : rows.map((row, i) => {
              const { className = '', ...rest } = rowProps?.(row, i) ?? {};
              const on = selection?.has(row) ?? false;
              const bg = on ? 'bg-tint' : 'bg-white group-hover:bg-slate-50';
              return (
                <tr key={rowKey(row)} {...rest} aria-selected={selection ? on : undefined} className={`group h-11 transition-colors ${on ? 'bg-tint' : ''} ${className}`}>
                  {selection && (
                    <td className={`sticky left-0 z-10 border-r border-line px-2 py-2 text-center ${bg}`} onDoubleClick={(e) => e.stopPropagation()}>
                      <Check on={on} label={selection.label(row)} onChange={(v) => selection.set([row], v)} />
                    </td>
                  )}
                  {actions && (
                    <td className={`sticky left-(--dt-act) z-10 border-r border-line px-1 py-2 ${bg}`} onDoubleClick={(e) => e.stopPropagation()}>
                      <RowActionsMenu label={actionsLabel?.(row) ?? 'Thao tác'} actions={actions(row)} />
                    </td>
                  )}
                  {columns.map((c) => {
                    const { className: tdClass = '', ...td } = c.cellProps?.(row) ?? {};
                    return (
                      <td key={c.key} {...td}
                        className={`whitespace-nowrap border-r border-line px-2 py-2 ${c.align ? ALIGN[c.align] : ''} ${c.pinned ? `w-[180px] min-w-[180px] font-semibold text-ink md:sticky md:left-(--dt-pin) md:z-10 ${bg}` : ''} ${tdClass}`}>
                        {c.cell(row)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </ColumnTools>
    </div>
  );
}

/** Các bộ lọc đang bật, mỗi cái là một thẻ gỡ được. raw = giá trị lấy từ dữ liệu, không dịch. */
export interface FilterChipItem { key: string; label: string; value: string; raw?: boolean; onRemove: () => void }
export const FilterChips: React.FC<{ items: FilterChipItem[]; onClear: () => void; className?: string }> = ({ items, onClear, className = '' }) =>
  items.length > 0 ? (
    <div className={`flex flex-wrap items-center gap-1.5 text-xs ${className}`} role="group" aria-label="Bộ lọc đang bật">
      {items.map((c) => (
        <span key={c.key} className="inline-flex h-7 max-w-full items-center gap-1 rounded-full border border-polo bg-tint pl-2.5 pr-1 text-ink">
          <span className="text-muted">{c.label}</span>
          {c.value && <b className="max-w-[220px] truncate font-semibold" title={c.value} {...(c.raw ? { 'data-no-i18n': true } : {})}>{c.value}</b>}
          <button type="button" onClick={c.onRemove} title="Bỏ lọc này" aria-label={`Bỏ lọc: ${c.label}`} className="inline-flex h-5 w-5 items-center justify-center rounded-full text-muted hover:bg-white hover:text-brand"><X className="h-3 w-3" /></button>
        </span>
      ))}
      <button type="button" onClick={onClear} className={`${LINK_BTN} ml-1`}>Xóa hết</button>
    </div>
  ) : null;
