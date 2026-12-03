// Tab FFM: kiểm tra site mới do admin thêm (migration 0061). Hàm thuần, dùng chung frontend và test.

/** Ba vùng đúng như dữ liệu trên sheet FFM. */
export const FFM_REGIONS = ['Miền Bắc', 'Miền Trung', 'Miền Nam'] as const;
export type FfmRegion = (typeof FFM_REGIONS)[number];

export interface NewFfmSite {
  dept: string;
  region: string;
  name: string;
}

/** Site đã có: từ sheet (ffm_positions) hoặc đã thêm trong app (ffm_sites). */
export interface ExistingFfmSite {
  dept: string;
  region: string;
  name: string;
}

/**
 * Trả về thông báo lỗi tiếng Việt nếu site không hợp lệ hoặc đã tồn tại; null nếu được thêm.
 * So khớp không phân biệt hoa thường và khoảng trắng thừa.
 */
export function validateNewSite(input: NewFfmSite, existing: ExistingFfmSite[]): string | null {
  const dept = input.dept.trim();
  const name = input.name.trim();
  if (!dept) return 'Chọn hoặc nhập Dept.';
  if (!(FFM_REGIONS as readonly string[]).includes(input.region)) return 'Chọn vùng: Miền Bắc, Miền Trung hoặc Miền Nam.';
  if (!name) return 'Nhập tên site.';
  const key = (d: string, r: string, n: string) => `${d.trim().toLowerCase()}|${r.trim()}|${n.trim().replace(/\s+/g, ' ').toLowerCase()}`;
  const target = key(dept, input.region, name);
  if (existing.some((s) => key(s.dept, s.region, s.name) === target)) {
    return 'Site này đã có trong danh sách (cùng Dept và vùng).';
  }
  return null;
}
