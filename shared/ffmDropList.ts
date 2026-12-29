// Danh sách chọn của bảng FFM 2027, chép từ file "Dept droplist.xlsx" (29/12/2026), giữ đúng thứ tự trong file.
import type { FfmPosition } from './ffm.ts';

export const DROP_REGIONS: readonly string[] = ['Miền Bắc', 'Miền Trung', 'Miền Nam'];

export const DROP_LOCATIONS: readonly string[] = [
  'Bắc Ninh', 'Phú Thọ', 'Hưng Yên', 'Hải Phòng', 'Hải Dương', 'Nghệ An', 'Bình Dương', 'Đồng Nai', 'Cần Thơ', 'HCM', 'Hà Nam', 'Hà Nội', 'Đà Nẵng',
  'Khánh Hòa', 'Quảng Ninh',
];

/** Unit → các Dept của Unit đó. */
export const DROP_UNITS: Readonly<Record<string, readonly string[]>> = {
  'Ambient Retail': ['Retail-Logistics', 'Retail-Central Ops', 'Retail-Ops'],
  'Ambient FMCG': ['FMCG-Logistics', 'FMCG-Ops', 'FMCG-DRP'],
  'Coolchain': ['Coolchain-Logistics', 'Coolchain-Ops'],
  'Transportation': ['Transportation', 'Transportation-Fresh Logistics', 'Transportation-PL Logistics', 'Transportation-Retail Logistics'],
  'Security': ['Security', 'Security-Facility', 'Security-Internal'],
  'Transformation': ['Transformation', 'Transformation-Product', 'Transformation-HSE', 'Transformation-Opex'],
  'IT': ['IT', 'IT-Product'],
  'Administration': ['Administration'],
  'MPO': ['MPO'],
  'Legal': ['Legal'],
  'Finance': ['Finance', 'Finance-Accounting', 'Finance-FMCG', 'Finance-MML', 'Finance-PL,WEC', 'Finance-Retail'],
  'CEO Office': ['CEO Office'],
  'HR': ['HR', 'HR-WFM', 'HR-C&B', 'HR-HRBP', 'HR-TA', 'HR-L&D & Engagement'],
};

export const DROP_SITES: readonly string[] = [
  'Retail Hưng Yên', 'Retail Hải Phòng', 'Retail Nghệ An', 'Retail Bắc Ninh', 'Retail Phú Thọ', 'Retail Bình Dương 1', 'Retail Bình Dương 2',
  'Retail Bình Dương PL', 'Retail Cần Thơ', 'Retail Đà Nẵng', 'Retail Khánh Hòa', 'Retail Hà Nam', 'FMCG Hưng Yên', 'FMCG Hải Phòng', 'FMCG Hải Dương',
  'FMCG Nghệ An', 'FMCG Sóng Thần-Kerry', 'FMCG Sóng Thần-TBS', 'FMCG Đồng Nai-Net', 'FMCG Đồng Nai-VNCF', 'FMCG Đồng Nai 2', 'FMCG Tân Bình',
  'FMCG Hậu Giang', 'FMCG Quang Hanh', 'FMCG Suối Mơ', 'FMCG Đà Nẵng', 'Coolchain Hà Nam', 'Coolchain Hà Nội', 'Coolchain 3FF', 'Coolchain HCM',
  'Coolchain Long An', 'HO-HCM', 'HO-HN',
];

export type DropKey = 'region' | 'location' | 'dept' | 'sub_dept' | 'site';
export const isDropKey = (k: string): k is DropKey => ['region', 'location', 'dept', 'sub_dept', 'site'].includes(k);

/**
 * Lựa chọn của một ô: danh sách trong file trước, rồi các giá trị bảng đang dùng mà file chưa có (kho mới mở chẳng hạn) để không mất lựa chọn.
 * Dept chỉ gồm các Dept của Unit đang chọn; chưa chọn Unit thì hiện hết.
 */
export function dropOptions(key: DropKey, rows: readonly FfmPosition[], unit = ''): string[] {
  if (key === 'region') return [...DROP_REGIONS];
  const inUnit = key === 'sub_dept' && unit ? rows.filter((p) => p.dept === unit) : rows;
  const used = [...new Set(inUnit.map((p) => (p[key] ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
  const file = key === 'location' ? DROP_LOCATIONS : key === 'site' ? DROP_SITES : key === 'dept' ? Object.keys(DROP_UNITS)
    : unit ? DROP_UNITS[unit] ?? [] : Object.values(DROP_UNITS).flat();
  return [...new Set([...file, ...used])];
}
