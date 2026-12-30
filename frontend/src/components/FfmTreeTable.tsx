// Bảng cây Dept > Region > DC dùng chung cho FFM Week và FFM Month: mở, thu gọn tại chỗ và bấm tên để xem chi tiết.
import React, { useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { visibleNodes, type TreeKind, type TreeNode } from '../../../shared/ffmTree.ts';
import { useFillHeight } from '../lib/useFillHeight.ts';
import { SEG, segBtn } from './ui.tsx';
import { ROW_BG, TD, TH } from './FfmBoardParts.tsx';

/** Mặc định khối mở, vùng đóng (hoặc mở khi xem Chi tiết DC); flip là các dòng người dùng tự bấm khác mặc định. */
export function useFolds() {
  const [byDc, setByDc] = useState(false);
  const [flip, setFlip] = useState<Set<string>>(new Set());
  return {
    byDc,
    setByDc: (v: boolean) => { setByDc(v); setFlip(new Set()); },
    isOpen: (n: TreeNode<{ kind: TreeKind }>) => (n.row.kind === 'dept' || byDc) !== flip.has(n.id),
    toggle: (id: string) => setFlip((s) => { const next = new Set(s); if (!next.delete(id)) next.add(id); return next; }),
  };
}
type Folds = ReturnType<typeof useFolds>;
export const FoldSwitch: React.FC<{ folds: Folds }> = ({ folds }) => (
  <div className={SEG}>
    <button type="button" aria-pressed={!folds.byDc} className={segBtn(!folds.byDc)} onClick={() => folds.setByDc(false)}>Tổng hợp Dept / Region</button>
    <button type="button" aria-pressed={folds.byDc} className={segBtn(folds.byDc)} onClick={() => folds.setByDc(true)}>Chi tiết DC</button>
  </div>
);

const PAD: Record<TreeKind, string> = { dept: '!pl-1', region: '!pl-3', site: '!pl-10', grand: '!pl-2' };
const NAME_W = 'w-40 min-w-40 sm:w-48 sm:min-w-48';
interface Props<T> {
  nodes: TreeNode<T>[]; folds: Folds; nameOf: (r: T) => string; onOpen: (id: string) => void;
  /** Các ô tiêu đề sau cột tên; groups là hàng trên khi có nhiều kỳ. */
  heads: React.ReactNode; groups?: React.ReactNode; cells: (r: T) => React.ReactNode;
  box?: React.RefObject<HTMLDivElement | null>;
}
export function FfmTreeTable<T extends { kind: TreeKind }>({ nodes, folds, nameOf, onOpen, heads, groups, cells, box }: Props<T>) {
  // Khung vừa phần màn hình còn lại: cuộn trong bảng nên hàng tiêu đề và cột tên luôn đứng yên.
  const own = useRef<HTMLDivElement>(null), ref = box ?? own;
  useFillHeight(ref);
  const corner = <th rowSpan={groups ? 2 : 1} className={`${TH} ${NAME_W} sticky left-0 z-[1] border-r text-left align-bottom`} data-no-i18n>Dept / Region / DC</th>;
  return (
    <div ref={ref} className="min-w-0 self-start overflow-auto rounded-xl border border-line bg-white [scrollbar-gutter:stable]">
      <table className="head-light w-full border-separate border-spacing-0">
        <thead className="sticky top-0 z-[3]">
          {groups && <tr>{corner}{groups}</tr>}
          <tr>{!groups && corner}{heads}</tr>
        </thead>
        <tbody>
          {visibleNodes(nodes, folds.isOpen).map((n) => {
            const kind = n.row.kind, name = nameOf(n.row), open = folds.isOpen(n);
            return (
              <tr key={n.id} className={`group/row ${ROW_BG[kind]}`}>
                <td className={`${TD} ${NAME_W} ${PAD[kind]} sticky left-0 z-[1] border-r border-r-line-strong bg-inherit !py-0`}>
                  <div className="flex items-center gap-1">
                    {kind !== 'grand' && n.kids.length > 0 ? (
                      <button type="button" aria-expanded={open} aria-label={open ? 'Thu gọn' : 'Mở'} className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-brand hover:bg-brand/10" onClick={() => folds.toggle(n.id)}>
                        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </button>
                    ) : kind === 'region' || kind === 'dept' ? <span className="w-6 shrink-0" /> : null}
                    <button type="button" className="group/name relative min-h-[26px] min-w-0 flex-1 whitespace-normal text-left leading-4" onClick={() => onOpen(n.id)}>
                      <span className="underline-offset-2 group-hover/name:underline" data-no-i18n>{name}</span>
                      <span className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-white px-1 text-xs font-semibold text-brand opacity-0 group-hover/row:opacity-100 group-focus-visible/name:opacity-100">Chi tiết</span>
                    </button>
                  </div>
                </td>
                {cells(n.row)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
