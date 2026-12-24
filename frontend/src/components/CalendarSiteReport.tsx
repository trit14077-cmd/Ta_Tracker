// Lịch tuyển dụng → "Báo kho": bảng gọn để chụp màn hình gửi kho (tên, SĐT, vị trí, kho, ngày, giờ).
import React, { useMemo } from 'react';
import type { CalendarEvent } from '../services/opsService.ts';
import { showPhone, siteReport } from '../../../shared/calendarReport.ts';
import { SEG, segBtn } from './ui.tsx';

interface Props {
  events: CalendarEvent[];
  site: string;
  from: string;
  to: string;
  span: 'day' | 'week';
  onSpan: (s: 'day' | 'week') => void;
  loading: boolean;
  failed: boolean;
}

const fmt = (iso: string) => iso.split('-').reverse().join('/');
const ROUND: Partial<Record<CalendarEvent['kind'], string>> = { r1: 'R1', r2: 'R2' };
const round = (e: CalendarEvent) => ROUND[e.kind] || e.title.replace(/^Phỏng vấn /, '');

export const CalendarSiteReport: React.FC<Props> = ({ events, site, from, to, span, onSpan, loading, failed }) => {
  const r = useMemo(() => siteReport(events, site), [events, site]);
  const cell = 'border border-slate-300 px-2.5 py-1.5';
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
        <div className={SEG}>
          <button type="button" onClick={() => onSpan('day')} className={segBtn(span === 'day')}>Một ngày</button>
          <button type="button" onClick={() => onSpan('week')} className={segBtn(span === 'week')}>Cả tuần</button>
        </div>
        {!site && <span>Chọn kho ở trên để báo riêng từng kho.</span>}
        {r.canceled > 0 && <span>Đã bỏ các buổi phỏng vấn bị hủy: <b data-no-i18n>{r.canceled}</b></span>}
      </div>
      {loading ? (
        <p className="text-sm text-slate-500">Đang tải...</p>
      ) : failed && !r.rows.length ? null : (
        <div className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm p-4 overflow-x-auto">
          <h3 className="text-lg font-bold text-[#10205E]">
            <span>Lịch phỏng vấn</span> <span data-no-i18n>· {site ? `${site} · ` : ''}{from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`}</span>
          </h3>
          {r.rows.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">Không có lịch phỏng vấn.</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-slate-800"><span>Tổng số người phỏng vấn:</span> <b data-no-i18n>{r.people}</b></p>
              <div className="mt-1.5 mb-3 flex flex-wrap gap-1.5 text-sm">
                {r.positions.map((p) => (
                  <span key={p.position} className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-900" data-no-i18n>{p.position || '—'}: <b>{p.people}</b></span>
                ))}
              </div>
              <table className="w-full border-collapse text-sm text-slate-900">
                <thead>
                  <tr className="bg-[#10205E] text-white text-left">
                    <th className={cell}>STT</th>
                    <th className={cell}>Họ tên</th>
                    <th className={cell}>SĐT</th>
                    <th className={cell}>Vị trí</th>
                    <th className={cell}>Kho</th>
                    <th className={cell}>Ngày</th>
                    <th className={cell}>Giờ</th>
                    <th className={cell}>Vòng</th>
                  </tr>
                </thead>
                <tbody data-no-i18n>
                  {r.rows.map((e, i) => (
                    <tr key={e.id}>
                      <td className={cell}>{i + 1}</td>
                      <td className={`${cell} font-semibold`}>{e.full_name || '—'}</td>
                      <td className={`${cell} whitespace-nowrap`}>{showPhone(e.phone) || '—'}</td>
                      <td className={cell}>{e.position || '—'}</td>
                      <td className={cell}>{e.site || '—'}</td>
                      <td className={`${cell} whitespace-nowrap`}>{fmt(e.date)}</td>
                      <td className={`${cell} whitespace-nowrap font-semibold`}>{e.time || '—'}</td>
                      <td className={cell}>{round(e)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}
    </div>
  );
};
