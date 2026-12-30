/** Tab CTV (task 18, migration 0058): kiểu dữ liệu và phần tính thuần (hiệu quả CTV, lọc, kiểm tra nhập). Quy tắc tiền ở shared/bonus/freelancer.ts. */
import type { Freelancer } from './bonus/freelancer.ts';

export interface Ctv extends Freelancer {
  pic: string;
  bank_name: string;
  bank_account: string;
  tax_code: string;
}

export type CtvInput = Omit<Ctv, 'id'> & { id: number | null };

export const emptyCtv = (pic = ''): CtvInput => ({
  id: null, name: '', phone: '', region: '', note: '', active: true, pic, bank_name: '', bank_account: '', tax_code: '',
});

/** Hồ sơ ứng viên đã gán CTV (phần đủ để tính hiệu quả). */
export interface CtvRecord {
  record_id: number;
  freelancer_id: number;
  candidate_code: string;
  full_name: string;
  position: string;
  ob_status: string;
  ob_date: string | null;
  attrition_date: string | null;
  flag: '' | 'Passed' | 'Failed' | 'Hold';
}

export interface CtvPerformance {
  referred: number;
  joined: number;
  resigned: number;
  passed: number;
  failed: number;
  hold: number;
  /** joined / referred, 0 khi chưa có hồ sơ. */
  joinRate: number;
}

export function ctvPerformance(records: Pick<CtvRecord, 'ob_status' | 'attrition_date' | 'flag'>[]): CtvPerformance {
  const p: CtvPerformance = { referred: records.length, joined: 0, resigned: 0, passed: 0, failed: 0, hold: 0, joinRate: 0 };
  for (const r of records) {
    if (r.ob_status === 'Joined') {
      p.joined++;
      if (r.attrition_date) p.resigned++;
    }
    if (r.flag === 'Passed') p.passed++;
    else if (r.flag === 'Failed') p.failed++;
    else if (r.flag === 'Hold') p.hold++;
  }
  p.joinRate = p.referred > 0 ? p.joined / p.referred : 0;
  return p;
}

/** Gộp hồ sơ theo CTV. */
export function performanceByCtv(records: CtvRecord[]): Map<number, CtvPerformance> {
  const g = new Map<number, CtvRecord[]>();
  for (const r of records) g.set(r.freelancer_id, [...(g.get(r.freelancer_id) ?? []), r]);
  return new Map([...g.entries()].map(([id, rs]) => [id, ctvPerformance(rs)]));
}

export interface CtvFilter { text: string; pic: string; region: '' | 'North' | 'South'; activeOnly: boolean }

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

export function filterCtv(rows: Ctv[], f: CtvFilter): Ctv[] {
  const q = fold(f.text.trim());
  return rows.filter((r) => {
    if (f.activeOnly && !r.active) return false;
    if (f.pic && r.pic !== f.pic) return false;
    if (f.region && r.region !== f.region) return false;
    return !q || fold(`${r.name} ${r.phone} ${r.pic}`).includes(q);
  });
}

/** null = hợp lệ, ngược lại là lý do. */
export function validateCtv(c: Pick<Ctv, 'name' | 'phone' | 'bank_name' | 'bank_account' | 'tax_code' | 'note'>): string | null {
  if (!c.name.trim()) return 'Nhập tên CTV.';
  if (c.name.trim().length > 200) return 'Tên CTV tối đa 200 ký tự.';
  if (c.phone.trim() && !/^[0-9+()\s.-]{6,30}$/.test(c.phone.trim())) return 'Số điện thoại không hợp lệ.';
  if (c.bank_name.length > 100 || c.bank_account.length > 50 || c.tax_code.length > 30) return 'Thông tin ngân hàng / MST quá dài.';
  if (c.note.length > 500) return 'Ghi chú tối đa 500 ký tự.';
  return null;
}

export interface CtvPayment {
  id: number;
  freelancer_id: number;
  period_key: string;
  amount: number;
  paid: boolean;
  paid_date: string | null;
  note: string;
}

export interface PaymentTotals { paid: number; unpaid: number }

export function paymentTotals(rows: Pick<CtvPayment, 'amount' | 'paid'>[]): PaymentTotals {
  const t: PaymentTotals = { paid: 0, unpaid: 0 };
  for (const r of rows) { if (r.paid) t.paid += r.amount; else t.unpaid += r.amount; }
  return t;
}

/** Ẩn số tài khoản: giữ 4 số cuối. */
export const maskAccount = (s: string): string => (s.length <= 4 ? s : `${'•'.repeat(s.length - 4)}${s.slice(-4)}`);

/** Ứng viên nguồn Freelancer (hoặc đã gán CTV) để map thông tin CTV qua từng hồ sơ. */
export interface CtvCandidate {
  record_id: number;
  candidate_code: string;
  full_name: string;
  position: string;
  site: string;
  pic: string;
  ob_status: string;
  ob_date: string | null;
  freelancer_id: number | null;
}
