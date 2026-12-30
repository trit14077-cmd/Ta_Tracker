// Gộp bảng Dept / Region và bảng từng DC thành một cây để FFM Week, FFM Month mở dần từ khối tới kho.
import { regionEn } from './ffmSummary.ts';

export type TreeKind = 'dept' | 'region' | 'site' | 'grand';
export interface TreeNode<T> { id: string; row: T; kids: TreeNode<T>[] }

/**
 * top: dòng vùng, tổng khối, toàn quốc. low: dòng kho kèm tổng vùng, tổng khối tính từ kho.
 * Số của khối và vùng luôn lấy ở top; chỉ dùng low khi top không có dòng đó.
 */
export function buildTree<T extends { kind: TreeKind; dept: string; region: string; key: string }>(top: T[], low: T[]): TreeNode<T>[] {
  const all = [...top, ...low];
  const node = (row: T, id: string, kids: TreeNode<T>[] = []): TreeNode<T> => ({ id, row, kids });
  const out: TreeNode<T>[] = [];
  for (const dept of new Set(all.filter((r) => r.kind !== 'grand').map((r) => r.dept))) {
    const own = all.filter((r) => r.kind !== 'grand' && r.dept === dept);
    const kids: TreeNode<T>[] = [];
    for (const region of new Set(own.filter((r) => r.kind !== 'dept').map((r) => regionEn(r.region)))) {
      const here = own.filter((r) => regionEn(r.region) === region);
      const sites = here.filter((r) => r.kind === 'site').map((r) => node(r, r.key));
      const total = here.find((r) => r.kind === 'region');
      if (total) kids.push(node(total, `${dept}|${region}`, sites));
      else kids.push(...sites);
    }
    const total = own.find((r) => r.kind === 'dept');
    if (total) out.push(node(total, dept, kids));
    else out.push(...kids);
  }
  const grand = all.find((r) => r.kind === 'grand');
  if (grand) out.push(node(grand, 'grand', out.filter((n) => n.row.kind === 'dept')));
  return out;
}

/** Các dòng đang hiện, theo thứ tự trên màn hình. Dòng toàn quốc không mở ra trong bảng. */
export const visibleNodes = <T extends { kind: TreeKind }>(nodes: TreeNode<T>[], isOpen: (n: TreeNode<T>) => boolean): TreeNode<T>[] =>
  nodes.flatMap((n) => [n, ...(n.row.kind !== 'grand' && isOpen(n) ? visibleNodes(n.kids, isOpen) : [])]);

export function findNode<T>(nodes: TreeNode<T>[], id: string | null): TreeNode<T> | undefined {
  for (const n of nodes) {
    const hit = n.id === id ? n : findNode(n.kids, id);
    if (hit) return hit;
  }
  return undefined;
}
