// Bảng danh sách dùng chung (Phase 4A): tiêu đề và cột tên đứng yên khi cuộn, chọn nhiều dòng, nút nhanh + menu "..." mỗi dòng,
// trạng thái đang tải / trống / lỗi nằm ngay trong bảng. Kéo độ rộng, ẩn cột và sắp xếp do ColumnTools lo.
// Màn hình tự giữ dữ liệu, bộ lọc và trang; bảng chỉ vẽ những dòng được đưa vào.
import React, { Fragment, useEffect, useLayoutEffect, useRef } from 'react';
import { GripVertical, TriangleAlert, X } from 'lucide-react';
import { ColumnTools } from './ColumnTools.tsx';
import { EmptyState } from './EmptyState.tsx';
import { RowActionsMenu, type RowAction } from './RowActionsMenu.tsx';
import { LINK_BTN, useSort } from './ui.tsx';
import { useSheetSelection } from '../lib/useSheetSelection.ts';

export interface DataColumn<T> {
  key: string;
  header: React.ReactNode;
  /** index = thứ tự dòng đang hiện, dùng cho cột STT. */
  cell: (row: T, index: number) => React.ReactNode;
  /** Giá trị để sắp xếp (dùng với SortedTable); bỏ trống = cột không sắp xếp được. */
  sort?: (row: T) => unknown;
  /** Nhãn nhóm cột, hiện nhỏ phía trên tên cột; groupTitle = tên đầy đủ khi rê chuột. */
  group?: string;
  groupTitle?: string;
  /** Cột đứng yên bên trái (tên), tối đa 3 cột liền nhau ở đầu bảng. 'soft': vẫn cho ẩn. */
  pinned?: boolean | 'soft';
  /** Số canh phải. */
  align?: 'right' | 'center';
  /** Giá trị lấy từ dữ liệu, không dịch sang tiếng Anh. */
  raw?: boolean;
  /** Ô của dòng tổng (xem totals). */
  total?: React.ReactNode;
  /** Chỉ dùng với sheet: bề ngang theo % và màu nền tiêu đề. */
  width?: number;
  headClass?: string;
  /** Thuộc tính riêng của ô (title, style, className). */
  cellProps?: (row: T) => React.TdHTMLAttributes<HTMLTableCellElement>;
}

export interface RowSelection<T> {
  has: (row: T) => boolean;
  /** on = chọn, off = bỏ chọn các dòng này. */
  set: (rows: T[], on: boolean) => void;
  label: (row: T) => string;
  /** Dòng nào được chọn; bỏ trống = mọi dòng. */
  can?: (row: T) => boolean;
  allLabel?: string;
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
  /** data-col của cột Thao tác; đổi khi màn đã dùng "#0" cho cột dữ liệu. */
  actionsKey?: string;
  /** Phần mở rộng ngay dưới dòng; trả null thì không hiện. */
  detail?: (row: T) => React.ReactNode;
  /** Dòng tổng, lấy từ total của từng cột: ngay dưới tiêu đề hoặc cuối bảng. */
  totals?: 'top' | 'bottom';
  /** Bảng sửa trực tiếp kiểu Google Sheet: cột chia theo %, chữ nhỏ tự xuống dòng, không theo mức giãn dòng. */
  sheet?: boolean;
  /** Đi cùng sheet: dòng thấp như Google Sheet, chữ dài tự xuống dòng để luôn thấy đủ. */
  dense?: boolean;
  selection?: RowSelection<T>;
  rowProps?: (row: T, index: number) => React.HTMLAttributes<HTMLTableRowElement> & { 'data-tour'?: string };
  /** Có hàm này thì kéo chuột chọn được vùng ô và Ctrl+C để copy (chỉ copy, không dán). Trả về chữ của ô. */
  copyText?: (row: T, key: string) => string;
  /** Dòng kéo thả được (rowProps.draggable): hiện tay nắm cạnh ô tick, vì kéo trên các ô là chọn vùng. Trả về lời nhắc, null là không có. */
  grip?: (row: T) => string | null;
  /** Chiều cao tối đa của khung cuộn; bỏ trống thì bảng dài theo nội dung. */
  maxHeight?: string;
}

const TH = 'sticky top-0 py-2.5 px-2 border-r border-line';
const SHEET = 'w-full min-w-[1100px] table-fixed text-2xs break-words border-separate border-spacing-0 [font-family:Arial,sans-serif] [&_td]:border-r [&_td]:border-b [&_td]:border-slate-300 [&_th]:border-r [&_th]:border-b [&_th]:border-slate-300';
const DENSE = 'w-full min-w-[1180px] table-fixed text-2xs leading-[14px] border-separate border-spacing-0 tabular-nums [&_td]:h-[21px] [&_td]:break-words [&_td]:border-r [&_td]:border-b [&_td]:border-line [&_th]:h-8 [&_th]:border-r [&_th]:border-white/20';
const PIN_LEFT = ['md:left-(--dt-pin)', 'md:left-(--dt-pin1)', 'md:left-(--dt-pin2)'];
const ALIGN = { right: 'text-right', center: 'text-center' } as const;

/** Ô chọn; dòng có một phần được chọn thì hiện gạch ngang. */
const Check: React.FC<{ on: boolean; some?: boolean; disabled?: boolean; label: string; onChange: (on: boolean) => void }> = ({ on, some, disabled, label, onChange }) => {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = Boolean(some) && !on; }, [some, on]);
  return <input ref={ref} type="checkbox" checked={on} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 cursor-pointer rounded-sm accent-brand align-middle" />;
};

export function DataTable<T>({ rows, columns, rowKey, loading, failed, empty, actions, actionsLabel, actionsKey = '#0', totals, sheet, dense, detail, selection, rowProps, copyText, grip, maxHeight, ...tools }: Props<T>) {
  const box = useRef<HTMLDivElement>(null);
  // Vị trí đứng yên của cột Thao tác (--dt-act), cột tên (--dt-pin) và bề ngang khung nhìn (--dt-view): đo thật vì người dùng kéo được độ rộng.
  const pins = columns.filter((c) => c.pinned).map((c) => c.key);
  const pinKeys = pins.join('|');
  const pinLeft = (key: string) => PIN_LEFT[pins.indexOf(key)] ?? '';
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const heads = [...el.querySelectorAll<HTMLElement>('thead th')].filter((th) => th.dataset.col === '_sel' || pinKeys.split('|').includes(th.dataset.col ?? '') || (Boolean(actions) && th.dataset.col === actionsKey));
    const measure = () => {
      const w = (key: string) => heads.find((th) => th.dataset.col === key)?.getBoundingClientRect().width ?? 0;
      // Chồng lên nhau 1px: đường kẻ giữa hai ô trôi theo bảng khi cuộn, không chồng thì lộ một khe hẹp.
      const act = Math.max(0, Math.floor(w('_sel')) - 1);
      el.style.setProperty('--dt-act', `${act}px`);
      let left = Math.max(0, act + (actions ? Math.floor(w(actionsKey)) - 1 : 0));
      pinKeys.split('|').forEach((key, i) => {
        el.style.setProperty(`--dt-pin${i || ''}`, `${left}px`);
        left += Math.max(0, Math.floor(w(key)) - 1); // cột đang ẩn rộng 0
      });
      el.style.setProperty('--dt-view', `${el.clientWidth}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    [el, ...heads].forEach((x) => ro.observe(x));
    return () => ro.disconnect();
  }, [Boolean(selection), Boolean(actions), pinKeys]);
  const first = (selection ? 1 : 0) + (actions ? 1 : 0);
  const sheetSel = useSheetSelection({
    box, rows: copyText ? rows.length : 0, cols: columns.length, isRow: () => true, editable: false, onChange: () => {}, onUndo: () => {},
    text: (r, c) => (rows[r] && columns[c] ? copyText?.(rows[r], columns[c].key) ?? '' : ''),
    first, measured: true, html: true, lead: columns.length, skipped: 0, left: () => 0, width: () => 0, rowH: 0, zoom: 1,
    frozen: (c) => Boolean(columns[c]?.pinned),
    // Mép phải của cột đứng yên cuối cùng; điện thoại không ghim cột tên nhưng cũng không có chọn vùng.
    get frozenW() {
      const el = box.current, pin = [...(el?.querySelectorAll<HTMLElement>('thead th') ?? [])][first + pins.length - 1];
      return el && pin ? pin.getBoundingClientRect().right - el.getBoundingClientRect().left : 0;
    },
    resetKey: copyText ? `${rows.map(rowKey).join(',')}|${columns.map((c) => c.key).join(',')}` : '',
  });
  const span = columns.length + (actions ? 1 : 0) + (selection ? 1 : 0);
  const pickable = selection ? (selection.can ? rows.filter(selection.can) : rows) : [];
  const picked = selection ? pickable.filter(selection.has).length : 0;
  const totalRow = totals && !loading && (
    <tr className="bg-ice font-bold text-ink">
      {selection && <td />}
      {actions && <td className="sticky left-(--dt-act) z-10 border-r border-line bg-ice" />}
      {columns.map((c) => (
        <td key={c.key} className={`whitespace-nowrap border-r border-line px-2 py-2 tabular-nums ${c.align ? ALIGN[c.align] : ''} ${c.pinned ? 'bg-ice md:sticky md:left-(--dt-pin) md:z-10' : ''}`}>{c.total}</td>
      ))}
    </tr>
  );
  const locked = ['_sel', ...(actions ? [actionsKey] : []), ...columns.filter((c) => c.pinned === true).map((c) => c.key)];
  return (
    <div ref={box} {...(copyText ? sheetSel : {})} className={`relative overflow-auto ${copyText ? 'outline-none' : ''}`} style={maxHeight ? { maxHeight } : undefined}>
      <ColumnTools {...tools} locked={locked}>
        <table className={sheet ? (dense ? DENSE : SHEET) : 'tbl w-full'} data-sheet={sheet || undefined} aria-busy={loading || undefined}>
          {sheet && (
            <colgroup>
              {selection && <col style={{ width: '2.2%' }} />}
              {columns.map((c) => <col key={c.key} style={{ width: `${c.width}%` }} />)}
            </colgroup>
          )}
          <thead>
            <tr className={sheet ? 'text-white' : 'border-b border-line bg-slate-100 font-semibold text-slate-700'}>
              {selection && (
                <th data-col="_sel" className={sheet ? 'sticky top-0 left-0 z-30 bg-brand px-1 text-center' : `${TH} left-0 z-30 w-10 min-w-10 bg-slate-100 text-center`}>
                  <Check on={pickable.length > 0 && picked === pickable.length} some={picked > 0} disabled={pickable.length === 0} label={selection.allLabel ?? 'Chọn mọi dòng của trang này'} onChange={(on) => selection.set(pickable, on)} />
                </th>
              )}
              {/* data-col "#0": giữ độ rộng cột Thao tác mà người dùng đã lưu từ trước. */}
              {actions && <th data-col={actionsKey} className={`${TH} left-(--dt-act) z-30 w-[84px] min-w-[84px] bg-slate-100 text-center`}>Thao tác</th>}
              {columns.map((c) => (
                <th key={c.key} data-col={c.key} aria-sort={tools.sort?.by === c.key ? (tools.sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={sheet ? `sticky top-0 ${dense ? 'p-0' : 'px-1 py-2'} text-left font-bold ${c.headClass ?? 'bg-brand'} ${c.pinned ? `z-20 ${pinLeft(c.key)} md:z-30` : 'z-20'}` : `${TH} z-20 whitespace-nowrap bg-slate-100 ${c.align ? ALIGN[c.align] : ''} ${c.pinned ? `w-[180px] min-w-[180px] ${pinLeft(c.key)} md:z-30` : ''}`}>
                  {c.group && <span className="block text-2xs font-normal opacity-80" title={c.groupTitle}>{c.group}</span>}
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={sheet ? undefined : 'divide-y divide-line'}>
            {totals === 'top' && totalRow}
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
              const more = detail?.(row);
              const hold = grip?.(row);
              return (
                <Fragment key={rowKey(row)}>
                <tr {...rest} data-l={copyText ? i : undefined} aria-selected={selection ? on : undefined} className={`group ${dense ? 'hover:bg-slate-50' : sheet ? '' : 'h-11'} transition-colors ${on ? 'bg-tint' : ''} ${className}`}>
                  {selection && (
                    <td className={`sticky left-0 z-10 text-center ${sheet ? (dense ? 'px-1 [&>input]:h-3.5 [&>input]:w-3.5' : 'px-1 py-1') : `whitespace-nowrap border-r border-line py-2 ${hold ? 'px-0.5' : 'px-2'}`} ${bg}`} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
                      {hold && <span title={hold} className="inline-flex cursor-grab align-middle text-slate-400 hover:text-brand active:cursor-grabbing [@media(hover:none)]:hidden"><GripVertical className="h-4 w-3.5" aria-hidden="true" /></span>}
                      {(selection.can?.(row) ?? true) && <Check on={on} label={selection.label(row)} onChange={(v) => selection.set([row], v)} />}
                    </td>
                  )}
                  {actions && (
                    <td className={`sticky left-(--dt-act) z-10 border-r border-line px-1 py-2 ${bg}`} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
                      <RowActionsMenu label={actionsLabel?.(row) ?? 'Thao tác'} actions={actions(row)} />
                    </td>
                  )}
                  {columns.map((c) => {
                    const { className: tdClass = '', ...td } = c.cellProps?.(row) ?? {};
                    return (
                      <td key={c.key} {...td} data-no-i18n={c.raw || undefined}
                        className={sheet ? `${dense ? 'px-1' : 'px-1 py-1'} ${c.pinned ? `md:sticky ${pinLeft(c.key)} md:z-10 ${bg}` : ''} ${tdClass}` : `whitespace-nowrap border-r border-line px-2 py-2 ${c.align ? ALIGN[c.align] : ''} ${c.pinned ? `w-[180px] min-w-[180px] font-semibold text-ink md:sticky ${pinLeft(c.key)} md:z-10 ${bg}` : ''} ${tdClass}`}>
                        {c.cell(row, i)}
                      </td>
                    );
                  })}
                </tr>
                {more && <tr className="bg-slate-50"><td colSpan={span} className="px-6 py-2">{more}</td></tr>}
                </Fragment>
              );
            })}
          </tbody>
          {totals === 'bottom' && rows.length > 0 && <tfoot>{totalRow}</tfoot>}
        </table>
      </ColumnTools>
    </div>
  );
}

/** Cột số: canh phải, chữ số đều nhau. */
export const NUM = { align: 'right', cellProps: () => ({ className: 'tabular-nums' }) } as const;

/** DataTable tự giữ trạng thái sắp xếp; cột nào có sort thì sắp xếp được. */
export function SortedTable<T>(props: Omit<Props<T>, 'sort'>) {
  const table = useSort(props.rows, (r, k: string) => props.columns.find((c) => c.key === k)?.sort?.(r));
  return <DataTable<T> {...props} rows={table.sorted} sort={table.tools(props.columns.filter((c) => c.sort).map((c) => c.key))} />;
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
