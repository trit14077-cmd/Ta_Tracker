// Sub của vị trí và mã site (số) của kho, theo hai bảng user gửi 29/12/2026.
// Danh sách chọn nằm ở Drop-list (sub_position, site_code – migration 0127); file này chỉ giữ quan hệ vị trí -> Sub, kho -> mã site.

export const SUBS_BY_POSITION: Record<string, string[]> = {
  'Nhân viên Kho': ['Pick Pack', 'Inbound', 'Outbound', 'Inventory'],
  'Nhân viên Lái xe nâng': ['Forklift', 'Reachtruck'],
};

/** [mã site, kho vật lý, kho trên app]. 1344 (Cần Thơ) đã khóa nên không có. IB, OB dùng chung cho Bình Dương 1 và 3. */
export const SITE_CODE_ROWS: [string, string, string[]][] = [
  ['1291', 'Kho Hưng Yên 1', ['Retail Hưng Yên']],
  ['1330', 'Kho Hưng Yên 1', ['Retail Hưng Yên']],
  ['1399', 'Kho Hưng Yên 1', ['Retail Hưng Yên']],
  ['1331', 'Kho Hưng Yên 2', ['Retail Hưng Yên']],
  ['1332', 'Kho Hưng Yên 2', ['Retail Hưng Yên']],
  ['1368', 'Kho Hưng Yên 2', ['Retail Hưng Yên']],
  ['1386', 'Kho Hưng Yên 2', ['Retail Hưng Yên']],
  ['1360', 'Kho Nghệ An', ['Retail Nghệ An']],
  ['1361', 'Kho Nghệ An', ['Retail Nghệ An']],
  ['1362', 'Kho Nghệ An', ['Retail Nghệ An']],
  ['1363', 'Kho Nghệ An', ['Retail Nghệ An']],
  ['1324', 'Kho Đà Nẵng', ['Retail Đà Nẵng']],
  ['1325', 'Kho Đà Nẵng', ['Retail Đà Nẵng']],
  ['1326', 'Kho Đà Nẵng', ['Retail Đà Nẵng']],
  ['1312', 'Kho Bình Dương 1', ['Retail Bình Dương 1']],
  ['1379', 'Kho Bình Dương 1', ['Retail Bình Dương 1']],
  ['1355', 'Kho Bình Dương 3', ['Retail Bình Dương 3']],
  ['IB', 'Kho Bình Dương', ['Retail Bình Dương 1', 'Retail Bình Dương 3']],
  ['OB', 'Kho Bình Dương', ['Retail Bình Dương 1', 'Retail Bình Dương 3']],
  ['1336', 'Kho Hải Phòng', ['Retail Hải Phòng']],
  ['1337', 'Kho Hải Phòng', ['Retail Hải Phòng']],
  ['1338', 'Kho Hải Phòng', ['Retail Hải Phòng']],
  ['1339', 'Kho Hải Phòng', ['Retail Hải Phòng']],
  ['1357', 'Kho Hải Phòng', ['Retail Hải Phòng']],
  ['1358', 'Kho Hải Phòng', ['Retail Hải Phòng']],
  ['1359', 'Kho Hải Phòng', ['Retail Hải Phòng']],
  ['1352', 'Kho Cần Thơ', ['Retail Cần Thơ']],
  ['1354', 'Kho Cần Thơ', ['Retail Cần Thơ']],
  ['1388', 'Kho Bắc Ninh', ['Retail Bắc Ninh']],
  ['1389', 'Kho Bắc Ninh', ['Retail Bắc Ninh']],
  ['1391', 'Kho Phú Thọ', ['Retail Phú Thọ']],
  ['1392', 'Kho Phú Thọ', ['Retail Phú Thọ']],
  ['1393', 'Kho Phú Thọ', ['Retail Phú Thọ']],
];

export const SUB_POSITIONS: string[] = Object.values(SUBS_BY_POSITION).flat();
export const SITE_CODES: string[] = SITE_CODE_ROWS.map((r) => r[0]);

const known = (key: string): string[] => (key === 'sub_position' ? SUB_POSITIONS : SITE_CODES);

/** Các giá trị ứng với vị trí / kho đang chọn; rỗng = vị trí, kho này không có Sub / mã site. */
export function linkedValues(key: 'sub_position' | 'site_code', values: Record<string, unknown>): string[] {
  if (key === 'sub_position') return SUBS_BY_POSITION[String(values.position ?? '')] ?? [];
  const site = String(values.site ?? '');
  return SITE_CODE_ROWS.filter((r) => r[2].includes(site)).map((r) => r[0]);
}

/** Lọc Drop-list theo vị trí / kho. Giá trị Admin thêm sau (chưa có trong bảng) thì luôn cho chọn. Giữ thứ tự của bảng để nhóm theo kho. */
export function linkedOptions(key: 'sub_position' | 'site_code', values: Record<string, unknown>, active: string[]): string[] {
  return [...linkedValues(key, values).filter((v) => active.includes(v)), ...active.filter((v) => !known(key).includes(v))];
}

/** Đổi vị trí / kho: giá trị cũ thuộc vị trí, kho khác thì xóa. */
export function keepLinked(key: 'sub_position' | 'site_code', values: Record<string, unknown>): string {
  const v = String(values[key] ?? '');
  return !v || !known(key).includes(v) || linkedValues(key, values).includes(v) ? v : '';
}

export const siteCodeWarehouse = (code: string): string => SITE_CODE_ROWS.find((r) => r[0] === code)?.[1] ?? 'Khác';
