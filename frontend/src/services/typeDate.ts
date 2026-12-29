/**
 * Gõ số tới đâu tự thêm dấu / tới đó: 20102021 -> 20/10/2021. Đang xóa hoặc gõ dấu khác thì để nguyên.
 * yearOk: ô nhận cả năm (ngày sinh), nên đúng 4 số 19xx/20xx giữ nguyên là năm; gõ tiếp số thứ 5 thì về lại dạng ngày.
 */
export function typeDate(v: string, prev: string, yearOk = false): string {
  if (v.length <= prev.length || /[^\d/]/.test(v)) return v;
  const d = v.replace(/\D/g, '').slice(0, 8);
  if (yearOk && /^(19|20)\d{2}$/.test(d) && !v.endsWith('/')) return d;
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}
