// Tab FFM trên trang hub của DC: số của kho đã gắn, cùng cách tính với tab FFM trong app (chỉ xem).
import React, { useState } from 'react';
import { defaultWeek, ffmTone, isoWeek, totalsForWeek, weeksWithActuals, withoutPrevYearWeek, type FfmWeekField } from '../../../shared/ffm.ts';
import { applyTransfers } from '../../../shared/ffmTransfer.ts';
import type { DcHubViewData } from '../../../shared/dcHub.ts';
import { FfmChart } from './HubFfmChart.tsx';
import { Boxes, card, num, Table, td } from './HubTable.tsx';
import { FIELD, FilterField } from './ui.tsx';

const TONE = { bad: 'text-red-700 font-semibold', warn: 'text-amber-600 font-semibold', good: 'text-emerald-700 font-semibold', none: '' };
const pct = (v: unknown) => (typeof v === 'number' ? `${Math.round(v * 1000) / 10}%` : '—');
const cell = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v));
const note = `${card} p-4 text-xs text-slate-600`;

export const HubFfm: React.FC<{ data: DcHubViewData }> = ({ data }) => {
  const [picked, setPicked] = useState('');
  const ffm = data.ffm!;
  if (!ffm.positions.length) return <div className={note}>Chưa có số FFM cho kho này. TA cần gắn đúng tên kho FFM trong phần cấu hình DC.</div>;
  const positions = applyTransfers(withoutPrevYearWeek(ffm.positions), ffm.transfers);
  const current = isoWeek(new Date());
  const weeks = weeksWithActuals(positions).filter((w) => Number(w) <= current).reverse();
  const week = picked || defaultWeek(positions) || '';
  if (!week) return <div className={note}>Chưa có tuần nào có số thực tế.</div>;
  const total = totalsForWeek(positions, week);
  return (
    <>
      <FilterField label="Tuần" className="w-56">
        <select className={FIELD} value={week} onChange={(e) => setPicked(e.target.value)}>
          {weeks.map((w) => <option key={w} value={w}>{`W${w} · ${ffm.year}`}</option>)}
        </select>
      </FilterField>
      <Boxes items={[['Định biên', total.ap], ['Request', total.request], ['Actual End', total.actual], ['GAP', total.gap], ['FFM/AP', pct(total.ffmAp)]]} />
      <FfmChart positions={positions} />
      <Table head={['Vị trí', 'Rank', 'AP', 'Request', 'Actual Begin', 'Actual End', 'FFM/AP', 'FFM/RQ', 'GAP', 'Attrition', 'Chuyển đến', 'Chuyển đi', 'Status', 'Needs', 'OB', 'Incoming', 'GAP/Needs']}
        empty="Chưa có vị trí nào.">
        {positions.map((p, i) => {
          const v = p.weeks[week] ?? {};
          const plain = (f: FfmWeekField | 'transfer_in' | 'transfer_out') => <td key={f} className={num}>{cell(v[f])}</td>;
          return (
            <tr key={p.id ?? i}>
              <td className={`${td} font-semibold whitespace-nowrap`} data-no-i18n>{p.position}</td>
              <td className={td} data-no-i18n>{p.rank || '—'}</td>
              <td className={num}>{p.ap}</td>
              {(['request', 'actual_begin', 'actual_end'] as const).map(plain)}
              {(['ffm_ap', 'ffm_rq'] as const).map((f) => {
                const r = v[f];
                return <td key={f} className={`${num} ${TONE[ffmTone(typeof r === 'number' ? r : null)]}`}>{pct(r)}</td>;
              })}
              {(['gap', 'attrition', 'transfer_in', 'transfer_out'] as const).map(plain)}
              <td className={td} data-no-i18n>{cell(v.status)}</td>
              {(['needs', 'ob', 'incoming', 'gap_needs'] as const).map(plain)}
            </tr>
          );
        })}
      </Table>
    </>
  );
};
