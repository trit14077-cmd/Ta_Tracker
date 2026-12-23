// Tab CTV: "Sheet quản lý" (mỗi CTV một dòng, đủ thông tin + số liệu) và "Ứng viên của CTV" (thông tin CTV map qua từng ứng viên).
import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { BTN } from './ui.tsx';
import { ColumnTools } from './ColumnTools.tsx';
import { StatusChip, ToneChip } from './StatusChip.tsx';
import { downloadXlsx } from '../services/xlsxDownload.ts';
import { assertDownloadAllowed } from '../lib/downloadGuard.ts';
import { maskAccount, type Ctv, type CtvCandidate, type CtvPerformance } from '../../../shared/ctv.ts';

const th = 'text-left px-3 py-2 whitespace-nowrap font-semibold';
const td = 'px-3 py-1.5 whitespace-nowrap';
const box = 'bg-white border border-[#E6EAF1] rounded-xl shadow-sm';
const dmy = (d: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');

async function exportRows(name: string, head: string[], body: (string | number)[][], fail: (m: string) => void) {
  try {
    assertDownloadAllowed();
    await downloadXlsx(name, [head, ...body], 'CTV', head.map(() => 18));
  } catch (e) {
    fail((e as Error).message);
  }
}

const SHEET_HEAD = ['Tên CTV', 'SĐT', 'Trạng thái', 'Vùng', 'TA phụ trách', 'Ngân hàng', 'Số tài khoản', 'Mã số thuế', 'Giới thiệu', 'Joined', 'Đã nghỉ', 'Passed', 'Failed', 'Ghi chú'];

export const CtvSheet: React.FC<{ rows: Ctv[]; perf: Map<number, CtvPerformance>; onOpen: (id: number) => void; onError: (m: string) => void }> = ({ rows, perf, onOpen, onError }) => {
  const nums = (id: number) => { const p = perf.get(id); return [p?.referred ?? 0, p?.joined ?? 0, p?.resigned ?? 0, p?.passed ?? 0, p?.failed ?? 0]; };
  const status = (c: Ctv) => (c.active ? 'Đang hoạt động' : 'Ngừng hoạt động');
  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <button type="button" className={BTN.excel} disabled={!rows.length}
          onClick={() => void exportRows('CTV_quan_ly.xlsx', SHEET_HEAD, rows.map((c) => [c.name, c.phone, status(c), c.region, c.pic, c.bank_name, c.bank_account, c.tax_code, ...nums(c.id), c.note]), onError)}>
          <Download className="w-4 h-4" /> Xuất Excel
        </button>
      </div>
      <div className={`${box} overflow-x-auto`}>
        <ColumnTools id="ctv_sheet">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 text-slate-600"><tr>{SHEET_HEAD.map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {!rows.length && <tr><td colSpan={SHEET_HEAD.length} className="px-3 py-4 text-center text-slate-500">Không có CTV phù hợp.</td></tr>}
              {rows.map((c) => (
                <tr key={c.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className={td}><button type="button" className="text-blue-700 hover:underline" onClick={() => onOpen(c.id)} data-no-i18n>{c.name}</button></td>
                  <td className={`${td} tabular-nums`}>{c.phone}</td>
                  <td className={td}><ToneChip tone={c.active ? 'ok' : 'other'}>{status(c)}</ToneChip></td>
                  <td className={td}>{c.region}</td>
                  <td className={td} data-no-i18n>{c.pic}</td>
                  <td className={td} data-no-i18n>{c.bank_name}</td>
                  <td className={`${td} tabular-nums`}>{maskAccount(c.bank_account)}</td>
                  <td className={`${td} tabular-nums`}>{c.tax_code}</td>
                  {nums(c.id).map((n, i) => <td key={i} className={`${td} tabular-nums`}>{n}</td>)}
                  <td className={td} data-no-i18n>{c.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ColumnTools>
      </div>
    </div>
  );
};

const CAND_HEAD = ['Mã UV', 'Ứng viên', 'Vị trí', 'Site', 'TA', 'Trạng thái OB', 'OBD', 'CTV giới thiệu', 'SĐT CTV', 'Ngân hàng CTV', 'Số tài khoản CTV'];

export const CtvCandidates: React.FC<{
  rows: CtvCandidate[]; ctvs: Ctv[]; busy: boolean;
  canLink: (r: CtvCandidate) => boolean;
  onLink: (r: CtvCandidate, id: number | null) => void;
  onError: (m: string) => void;
}> = ({ rows, ctvs, busy, canLink, onLink, onError }) => {
  const [only, setOnly] = useState<'all' | 'none' | 'has'>('all');
  const byId = useMemo(() => new Map(ctvs.map((c) => [c.id, c])), [ctvs]);
  const shown = rows.filter((r) => only === 'all' || (only === 'has') === (r.freelancer_id != null));
  const missing = rows.filter((r) => r.freelancer_id == null).length;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Lọc gán CTV" className="px-3 h-10 text-sm border border-slate-300 rounded-lg bg-white" value={only} onChange={(e) => setOnly(e.target.value as typeof only)}>
          <option value="all">Tất cả ứng viên nguồn CTV</option>
          <option value="none">Chưa gán CTV</option>
          <option value="has">Đã gán CTV</option>
        </select>
        <span className={`text-xs ${missing ? 'text-amber-700' : 'text-slate-600'}`}>{`${missing} / ${rows.length} ứng viên chưa gán CTV`}</span>
        <button type="button" className={`${BTN.excel} ml-auto`} disabled={!shown.length}
          onClick={() => void exportRows('CTV_ung_vien.xlsx', CAND_HEAD, shown.map((r) => {
            const c = r.freelancer_id == null ? undefined : byId.get(r.freelancer_id);
            return [r.candidate_code, r.full_name, r.position, r.site, r.pic, r.ob_status, dmy(r.ob_date), c?.name ?? '', c?.phone ?? '', c?.bank_name ?? '', c?.bank_account ?? ''];
          }), onError)}>
          <Download className="w-4 h-4" /> Xuất Excel
        </button>
      </div>
      <div className={`${box} overflow-x-auto`}>
        <ColumnTools id="ctv_candidates">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 text-slate-600"><tr>{CAND_HEAD.map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {!shown.length && <tr><td colSpan={CAND_HEAD.length} className="px-3 py-4 text-center text-slate-500">Không có ứng viên phù hợp.</td></tr>}
              {shown.map((r) => {
                const c = r.freelancer_id == null ? undefined : byId.get(r.freelancer_id);
                return (
                  <tr key={r.record_id} className="border-t border-slate-100 hover:bg-slate-50" data-no-i18n>
                    <td className={`${td} font-mono-tabular`}>{r.candidate_code}</td>
                    <td className={`${td} font-medium`}>{r.full_name}</td>
                    <td className={td}>{r.position}</td>
                    <td className={td}>{r.site}</td>
                    <td className={td}>{r.pic}</td>
                    <td className={td}><StatusChip value={r.ob_status} /></td>
                    <td className={`${td} tabular-nums`}>{dmy(r.ob_date)}</td>
                    <td className={td}>
                      <select aria-label={`CTV của ${r.full_name}`} disabled={busy || !canLink(r)} value={r.freelancer_id ?? ''}
                        className={`w-44 px-2 py-1 border rounded bg-white disabled:bg-slate-50 ${c ? 'border-slate-200' : 'border-amber-300'}`}
                        onChange={(e) => onLink(r, e.target.value ? Number(e.target.value) : null)}>
                        <option value="">Chưa gán</option>
                        {r.freelancer_id != null && !c && <option value={r.freelancer_id}>CTV của TA khác</option>}
                        {ctvs.filter((x) => x.active || x.id === r.freelancer_id).map((x) => <option key={x.id} value={x.id}>{x.phone ? `${x.name} (${x.phone})` : x.name}</option>)}
                      </select>
                    </td>
                    <td className={`${td} tabular-nums`}>{c?.phone}</td>
                    <td className={td}>{c?.bank_name}</td>
                    <td className={`${td} tabular-nums`}>{c ? maskAccount(c.bank_account) : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ColumnTools>
      </div>
    </div>
  );
};
