import { describe, expect, it } from 'vitest';
import { buildTree, findNode, visibleNodes, type TreeKind } from '../../shared/ffmTree.ts';

const r = (kind: TreeKind, dept: string, region: string, name = '', from = 'top') => ({ kind, dept, region, key: [kind, dept, region, name].join('|'), from });
const top = [r('region', 'A', 'Bắc'), r('region', 'A', 'Nam'), r('dept', 'A', ''), r('grand', '', '')];
const low = [r('site', 'A', 'Bắc', 'k1', 'low'), r('region', 'A', 'Bắc', '', 'low'), r('dept', 'A', '', '', 'low'), r('site', 'B', 'Nam', 'k2', 'low'), r('region', 'B', 'Nam', '', 'low'), r('dept', 'B', '', '', 'low')];

describe('buildTree', () => {
  const tree = buildTree(top, low);
  it('số khối và vùng lấy ở top, thiếu mới lấy ở low', () => {
    expect(tree.map((n) => [n.row.kind, n.row.dept, n.row.from])).toEqual([['dept', 'A', 'top'], ['dept', 'B', 'low'], ['grand', '', 'top']]);
    expect(tree[0].kids.map((n) => n.row.from)).toEqual(['top', 'top']);
    expect(tree[0].kids[0].kids.map((n) => n.id)).toEqual(['site|A|Bắc|k1']);
  });
  it('mỗi dòng chỉ hiện một lần, đóng thì ẩn dòng con', () => {
    expect(visibleNodes(tree, () => true)).toHaveLength(8);
    expect(visibleNodes(tree, (n) => n.row.kind === 'dept')).toHaveLength(6);
    expect(visibleNodes(tree, () => false)).toHaveLength(3);
  });
  it('tìm dòng theo id, kể cả kho', () => {
    expect(findNode(tree, 'site|B|Nam|k2')?.row.dept).toBe('B');
    expect(findNode(tree, null)).toBeUndefined();
  });
});
