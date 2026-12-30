const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();

/** Tìm theo từ khóa: không phân biệt dấu và hoa thường, mọi từ đều phải có trong chuỗi, thứ tự nào cũng được. */
export function matchesKeywords(text: string, query: string): boolean {
  const t = fold(text);
  return fold(query).split(/\s+/).every((w) => t.includes(w));
}
