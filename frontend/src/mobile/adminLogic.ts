// Task 37 (phần 5): Số tổng + Chờ duyệt của Admin trên điện thoại – phần tính toán thuần (test được).
import { presetRange } from '../../../shared/dashboardCalc.ts';

// ---- Số tổng
export type FunnelPeriod = 'now' | 'month' | 'quarter';
export const FUNNEL_PERIODS: { key: FunnelPeriod; label: string }[] = [
  { key: 'now', label: 'Hiện tại' },
  { key: 'month', label: 'Tháng này' },
  { key: 'quarter', label: 'Quý' },
];

export interface FunnelCell {
  key: 'lead' | 'r1' | 'su' | 'lu' | 'r2' | 'ob';
  label: string;
  value: number;
}
const LABELS: [FunnelCell['key'], string][] = [['lead', 'Lead'], ['r1', 'R1'], ['su', 'Đạt R1'], ['lu', 'LU'], ['r2', 'R2'], ['ob', 'OB']];

/** "Hiện tại": hồ sơ đang nằm ở từng bước (cùng số với 6 thẻ trên bảng ứng viên / Kanban bản máy tính). */
export function funnelFromBoard(counts: Record<string, { total: number }>, subs: Record<string, number>): FunnelCell[] {
  const v: Record<FunnelCell['key'], number> = {
    lead: counts.lead?.total ?? 0,
    r1: counts.r1?.total ?? 0,
    su: subs.su ?? 0,
    lu: subs.lu ?? 0,
    r2: (subs.r2_passed ?? 0) + (subs.r2_failed ?? 0) + (subs.r2_canceled ?? 0),
    ob: counts.ob?.total ?? 0,
  };
  return LABELS.map(([key, label]) => ({ key, label, value: v[key] }));
}

/** "Tháng này" / "Quý": số phát sinh trong kỳ (cùng cách tính với Tổng quan bản máy tính). */
export function funnelFromTotals(t: { leads: number; r1Total: number; su: number; lu: number; r2: number; ob: number }): FunnelCell[] {
  const v: Record<FunnelCell['key'], number> = { lead: t.leads, r1: t.r1Total, su: t.su, lu: t.lu, r2: t.r2, ob: t.ob };
  return LABELS.map(([key, label]) => ({ key, label, value: v[key] }));
}

export function periodRange(p: Exclude<FunnelPeriod, 'now'>, today: string): [string, string] {
  return presetRange(p, today, '');
}

/** Kẹt theo bước: theo thứ tự các bước, bỏ bước 0 hồ sơ. */
export function stuckByState(byState: Partial<Record<string, number>>, labels: Record<string, string>): { state: string; label: string; n: number }[] {
  return Object.keys(labels)
    .map((state) => ({ state, label: labels[state], n: byState[state] ?? 0 }))
    .filter((x) => x.n > 0);
}

// ---- Chờ duyệt
const LIST_LABEL: Record<string, string> = {
  source: 'Nguồn',
  sub_source: 'Nguồn phụ',
  position: 'Vị trí',
  site: 'Site',
  location: 'Tỉnh',
  region: 'Vùng',
  dept: 'Phòng ban',
};
export const listLabel = (key: string): string => LIST_LABEL[key] || key;

/** Dòng giải thích đề xuất Drop-list sẽ thêm vào đâu. */
export function requestTarget(r: { list_key: string; parent_value: string; mapped_source: string }): string {
  if (r.list_key === 'sub_source' && r.mapped_source) return `Thêm vào: Nguồn phụ → ${r.mapped_source}`;
  if (r.parent_value) return `Thêm vào danh sách ${listLabel(r.list_key)}, thuộc ${r.parent_value}`;
  return `Thêm vào danh sách ${listLabel(r.list_key)}`;
}

/** "03/12" từ ngày giờ ISO (theo giờ máy). */
export function shortDay(iso: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// ---- Mục chỉ có trên máy tính
export const DESKTOP_ONLY: string[] = [
  'Kanban kéo-thả',
  'Nhập Excel',
  'Báo cáo chi tiết',
  'Bonus, CTV',
  'Hiring Operation, Interview Flow',
  'Mã ghế',
  'Cài đặt, tài khoản',
];
