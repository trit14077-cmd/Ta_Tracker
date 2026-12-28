// Tính toán cho bảng FFM theo sheet 2027: cột đang hiện, vị trí cột cố định, các dòng cần vẽ. Hàm thuần.

export const visibleColumns = <T>(list: readonly T[], hidden: readonly string[], keyOf: (t: T) => string): T[] => list.filter((c) => !hidden.includes(keyOf(c)));

/**
 * left của từng cột cố định, null = cuộn theo bảng. Các cột cố định chiếm quá 60% bề ngang (màn nhỏ) thì chỉ giữ cột Position,
 * không có Position thì giữ cột cố định cuối cùng.
 */
export function frozenOffsets(cols: readonly { key: string; w: number }[], frozen: ReadonlySet<string>, boxWidth: number): (number | null)[] {
  const list = cols.filter((c) => frozen.has(c.key));
  const total = list.reduce((s, c) => s + c.w, 0);
  const only = total > boxWidth * 0.6 ? list[list.length - 1]?.key : null;
  let left = 0;
  return cols.map((c) => {
    if (!frozen.has(c.key) || (only && c.key !== only)) return null;
    const at = left;
    left += c.w;
    return at;
  });
}

/** Các dòng cần vẽ (kèm vài dòng đệm trên dưới) và khoảng trống thay cho phần không vẽ. */
export function windowRange(top: number, height: number, rowH: number, count: number, pad = 10): { from: number; to: number; before: number; after: number } {
  const from = Math.min(Math.max(0, Math.floor(top / rowH) - pad), Math.max(0, count - 1));
  const to = Math.min(count, Math.ceil((top + height) / rowH) + pad);
  return { from, to, before: from * rowH, after: (count - to) * rowH };
}
