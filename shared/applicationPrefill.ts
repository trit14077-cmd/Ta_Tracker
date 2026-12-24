// "Ứng tuyển online" → hồ sơ mới: những gì ứng viên đã điền trên form công khai được điền sẵn vào form hồ sơ.
export interface ApplicationAnswers {
  full_name: string;
  phone: string;
  email: string;
  area: string;
  position: string;
  note: string;
  pic: string;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Vị trí và khu vực chỉ điền khi khớp danh mục; không khớp thì để trống cho TA chọn (form vẫn hiện chữ ứng viên ghi). */
export function applicationPrefill(
  a: ApplicationAnswers,
  opts: { positions: string[]; regionToLocations: Record<string, string[]>; userPic?: string | null },
): Record<string, string> {
  const values: Record<string, string> = { full_name: a.full_name, phone: a.phone, email: a.email, experience_summary: a.note };
  const pic = a.pic || opts.userPic;
  if (pic) values.pic = pic;
  const position = opts.positions.find((p) => same(p, a.position || ''));
  if (position) values.position = position;
  if ((a.area || '').trim()) {
    for (const [region, locs] of Object.entries(opts.regionToLocations)) {
      const hit = locs.find((l) => same(l, a.area));
      if (hit) {
        values.region = region;
        values.location = hit;
        break;
      }
    }
  }
  return values;
}
