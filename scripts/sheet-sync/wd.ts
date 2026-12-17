// Tab "Follow WD": cột A-H do QUERY kéo về, cột I-P do TA gõ tay bên cạnh. Khớp người theo Emp ID.
import { WD_STEPS } from '../../shared/wdFlow.ts';

export const WD_TAB = 'Follow WD';
const HEADERS: Record<number, string> = {
  0: 'Emp ID', 1: 'Name', 8: 'Tình trạng ký HĐTV', 9: 'Tình trạng chi lương', 10: 'Quy trình', 11: 'Bước',
  12: 'WD Status', 13: 'Pending Ai?', 14: 'Deadline', 15: 'Note',
};
const CONTRACT = ['Hoàn thành ký', 'Chưa ký', 'Đang xử lý'];
const PAY = ['Chi lương', 'Không chi lương'];
const STATUS = ['In-Progress', 'Done', 'Cut-off'];
// Tên bước TA gõ bên Sheet mà không trùng chữ với checklist.
const STEP_ALIAS: Record<string, string> = {
  'Hợp đồng của nhân viên': 'contract',
  'Sửa dữ liệu bổ sung: Employee Contract Data': 'contract',
};

export interface WdItem {
  emp: string; name: string; row: number;
  fields: Record<string, string>;
  steps: { key: string; status: string; pending: string; note: string }[];
}

const txt = (v: unknown) => String(v ?? '').normalize('NFC').trim();

function stepKey(process: string, step: string): string | null {
  if (!step) return null;
  const same = WD_STEPS.filter((s) => s.step === step);
  return (same.find((s) => s.process === process) ?? same[0])?.key ?? STEP_ALIAS[step] ?? null;
}

function isoDate(v: unknown): string {
  if (typeof v !== 'number' || v < 40000 || v > 60000) return '';
  return new Date(Math.round(v - 25569) * 864e5).toISOString().slice(0, 10);
}

export function parseWd(values: unknown[][]) {
  const head = values[0] ?? [];
  for (const [i, h] of Object.entries(HEADERS)) {
    if (txt(head[+i]) !== h) throw new Error(`Tab Follow WD đổi cột: chờ "${h}", thấy "${txt(head[+i])}"`);
  }
  const seen = new Map<string, number>();
  const items: WdItem[] = [];
  const unknownSteps = new Set<string>();
  values.slice(1).forEach((r, i) => {
    const emp = txt(r[0]);
    if (!/^\d+$/.test(emp)) return;
    seen.set(emp, (seen.get(emp) ?? 0) + 1);
    const status = txt(r[12]);
    const [process, step, pending, note] = [txt(r[10]), txt(r[11]), txt(r[13]), txt(r[15])];
    const fields: Record<string, string> = {};
    const put = (k: string, v: string) => { if (v) fields[k] = v; };
    if (CONTRACT.includes(txt(r[8]))) put('contract_sign_status', txt(r[8]));
    if (PAY.includes(txt(r[9]))) put('salary_pay_status', txt(r[9]));
    put('wd_deadline', isoDate(r[14]));
    put('wd_note', note);

    const key = stepKey(process, step);
    if (step && !key) unknownSteps.add(step);
    const steps: WdItem['steps'] = [];
    if (STATUS.includes(status)) {
      // Quy trình đi từ trên xuống: Sheet ghi tới bước nào thì mọi bước phía trên coi như Done.
      const at = WD_STEPS.find((s) => s.key === key);
      for (const s of WD_STEPS) {
        const before = !!at && s.ord < at.ord;
        if (!before && s.key !== key && (status === 'In-Progress' || !s.core)) continue;
        steps.push({ key: s.key, status: before ? 'Done' : status, pending: status === 'In-Progress' && s.key === key ? pending : '', note: '' });
      }
      // Done mà Sheet không ghi rõ bước: các bước nằm giữa, phía trên bước Done cuối cùng cũng là Done.
      if (status === 'Done' && steps.length) {
        const last = Math.max(...steps.map((x) => WD_STEPS.find((s) => s.key === x.key)!.ord));
        const have = new Map(steps.map((x) => [x.key, x]));
        steps.splice(0, steps.length, ...WD_STEPS.filter((s) => s.ord <= last).map((s) => have.get(s.key) ?? { key: s.key, status: 'Done', pending: '', note: '' }));
      }
      // Đang làm mà không biết bước nào: chỉ điền ô tổng, không tick.
      if (!steps.length) { put('wd_status', status); put('pending_at', pending); }
    }
    items.push({ emp, name: txt(r[1]), row: i + 2, fields, steps });
  });
  return { items: items.filter((x) => seen.get(x.emp) === 1), unknownSteps: [...unknownSteps] };
}

export async function readWd(sheetId: string, token: string): Promise<unknown[][]> {
  const range = encodeURIComponent(`'${WD_TAB}'!A:P`);
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`,
    { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Không đọc được Follow WD: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
  return ((await r.json()) as { values?: unknown[][] }).values ?? [];
}
