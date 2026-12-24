// "Ứng tuyển online" → hồ sơ mới: những gì ứng viên đã điền trên form công khai được điền sẵn vào form hồ sơ.
import { normalizePosition } from './positionCatalog.ts';
import { lookupPositionInfo } from './positionMap.ts';

export interface ApplicationAnswers {
  full_name: string;
  phone: string;
  email: string;
  area: string;
  position: string;
  note: string;
  pic: string;
}

const norm = (v: string) => (v || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
const same = (a: string, b: string) => norm(a) === norm(b);

/**
 * Vị trí và khu vực chỉ điền khi khớp danh mục (tên cũ tự đổi sang tên mới); không khớp thì để trống cho TA chọn (form vẫn hiện
 * chữ ứng viên ghi). Khu vực chỉ có một kho thì điền luôn kho. Phòng/Ban, Khối, Rank suy ra từ vị trí và kho như khi chọn tay.
 */
export function applicationPrefill(
  a: ApplicationAnswers,
  opts: { positions: string[]; regionToLocations: Record<string, string[]>; locationToSites: Record<string, string[]>; userPic?: string | null },
): Record<string, string> {
  const values: Record<string, string> = { full_name: a.full_name, phone: a.phone, email: a.email, experience_summary: a.note };
  const pic = a.pic || opts.userPic;
  if (pic) values.pic = pic;
  const position = opts.positions.find((p) => same(p, a.position)) ?? opts.positions.find((p) => same(p, normalizePosition(a.position)));
  if (position) values.position = position;
  if ((a.area || '').trim()) {
    for (const [region, locs] of Object.entries(opts.regionToLocations)) {
      const hit = locs.find((l) => same(l, a.area));
      if (hit) {
        values.region = region;
        values.location = hit;
        const sites = opts.locationToSites[hit] || [];
        if (sites.length === 1) values.site = sites[0];
        break;
      }
    }
  }
  const info = position ? lookupPositionInfo(values.site || '', position) : null;
  if (values.site && info?.dept) values.dept = info.dept;
  if (values.site && info?.unit) values.unit = info.unit;
  if (info?.ranks[0]) values.rank = info.ranks[0];
  return values;
}
