// Task 37 (phần 3): Thêm ứng viên nhanh + Lịch phỏng vấn trên điện thoại – phần tính toán thuần (test được).
import { normalizeBirth, type DropdownConfigBundle } from '../../../shared/validation.ts';

// ---- Thêm nhanh
export interface SiteOption {
  site: string;
  location: string;
  region: string;
}

/**
 * Danh sách Site gộp (một ô chọn thay cho Vùng → Tỉnh → Site): mỗi Site kèm Tỉnh và Vùng của nó, để điền 3 trường
 * đúng như form bản máy tính (records-save kiểm Site thuộc Tỉnh, Tỉnh thuộc Vùng). Chỉ Site đang dùng.
 */
export function siteOptions(cfg: DropdownConfigBundle): SiteOption[] {
  const active = (key: string) => new Set((cfg.lists[key] || []).filter((x) => x.active).map((x) => x.value));
  const sites = active('site');
  const out: SiteOption[] = [];
  const seen = new Set<string>();
  for (const [region, locations] of Object.entries(cfg.regionToLocations)) {
    for (const location of locations) {
      for (const site of cfg.locationToSites[location] || []) {
        if (seen.has(site) || (sites.size > 0 && !sites.has(site))) continue;
        seen.add(site);
        out.push({ site, location, region });
      }
    }
  }
  return out.sort((a, b) => a.site.localeCompare(b.site, 'vi'));
}

export function activeValues(cfg: DropdownConfigBundle, key: string): string[] {
  return (cfg.lists[key] || []).filter((x) => x.active).map((x) => x.value);
}

export interface QuickAddValues {
  full_name: string;
  phone: string;
  gender: string;
  birth: string;
  position: string;
  site: string;
  sub_source: string;
  r1_date: string;
}

export const EMPTY_QUICK_ADD: QuickAddValues = { full_name: '', phone: '', gender: '', birth: '', position: '', site: '', sub_source: '', r1_date: '' };

/** Lỗi theo ô (giống các trường bắt buộc khi tạo mới ở records-save), {} nếu lưu được. */
export function quickAddErrors(v: QuickAddValues, today: Date = new Date()): Partial<Record<keyof QuickAddValues, string>> {
  const e: Partial<Record<keyof QuickAddValues, string>> = {};
  if (!v.full_name.trim()) e.full_name = 'Nhập họ và tên.';
  if (!v.phone.trim()) e.phone = 'Nhập số điện thoại.';
  if (!v.gender) e.gender = 'Chọn giới tính.';
  if (!v.birth.trim()) e.birth = 'Nhập năm sinh.';
  else {
    const b = normalizeBirth(v.birth, today);
    if (b.error) e.birth = b.error;
  }
  if (!v.position) e.position = 'Chọn vị trí.';
  if (!v.site) e.site = 'Chọn site.';
  if (!v.sub_source) e.sub_source = 'Chọn nguồn.';
  return e;
}

/** Hồ sơ gửi records-save (op create). Có ngày hẹn R1 thì R1 = Pending (records-save bắt có trạng thái khi có ngày). */
export function quickAddPayload(v: QuickAddValues, pic: string, code: string, sites: SiteOption[]): Record<string, string> {
  const s = sites.find((x) => x.site === v.site);
  const out: Record<string, string> = {
    candidate_code: code,
    pic,
    full_name: v.full_name.trim().replace(/\s+/g, ' '),
    phone: v.phone.trim(),
    gender: v.gender,
    birth: v.birth.trim(),
    position: v.position,
    region: s?.region || '',
    location: s?.location || '',
    site: v.site,
    sub_source: v.sub_source,
  };
  if (v.r1_date) {
    out.r1_date = v.r1_date;
    out.r1_status = 'Pending';
  }
  return out;
}

// ---- Lịch
const iso = (d: Date) => d.toISOString().slice(0, 10);
const at = (s: string) => new Date(`${s}T00:00:00Z`);

export function addDaysIso(s: string, n: number): string {
  const d = at(s);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}

export function mondayIso(s: string): string {
  return addDaysIso(s, -((at(s).getUTCDay() + 6) % 7));
}

const WD_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
/** 7 ngày từ thứ Hai của tuần chứa ngày s. */
export function weekDays(s: string): { date: string; wd: string; day: number }[] {
  const mon = mondayIso(s);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDaysIso(mon, i);
    return { date, wd: WD_SHORT[at(date).getUTCDay()], day: at(date).getUTCDate() };
  });
}

/** "Tháng 12/2026"; tuần nằm 2 tháng thì "Tháng 11–12/2026", 2 năm thì "12/2026 – 01/2027". */
export function weekTitle(s: string): string {
  const days = weekDays(s);
  const a = days[0].date;
  const b = days[6].date;
  if (a.slice(0, 7) === b.slice(0, 7)) return `Tháng ${Number(a.slice(5, 7))}/${a.slice(0, 4)}`;
  if (a.slice(0, 4) === b.slice(0, 4)) return `Tháng ${Number(a.slice(5, 7))}–${Number(b.slice(5, 7))}/${a.slice(0, 4)}`;
  return `${a.slice(5, 7)}/${a.slice(0, 4)} – ${b.slice(5, 7)}/${b.slice(0, 4)}`;
}

export interface CalEventIn {
  id: string;
  kind: string;
  date: string;
  time: string;
  done: boolean;
}

/** Lịch của 1 ngày theo giờ (không giờ xếp cuối). */
export function dayEvents<T extends CalEventIn>(events: T[], date: string): T[] {
  return events.filter((e) => e.date === date).sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
}

/** Số lịch từng ngày (cho chấm dưới ngày). */
export function countByDay(events: CalEventIn[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of events) out[e.date] = (out[e.date] || 0) + 1;
  return out;
}

export const KIND_SHORT: Record<string, string> = { r1: 'R1', r2: 'R2', interview: 'PV', ob: 'OB', task: 'Việc', event: 'SK' };
