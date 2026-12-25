// Lịch tuyển dụng → "Báo kho": bảng gọn để chụp màn hình gửi kho (tên, SĐT, vị trí, kho, ngày, giờ).
import React, { useMemo } from 'react';
import type { CalendarEvent } from '../services/opsService.ts';
import { showPhone, siteReport } from '../../../shared/calendarReport.ts';
import { CalendarDays } from 'lucide-react';
import { EmptyState } from './EmptyState.tsx';
import { SEG, segBtn, Loading, CARD_PAD, H } from './ui.tsx';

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

export const CalendarSiteReport: React.FC<Props> = ({ events, site, from, to, span, onSpan, loading, failed }) => {
  const r = useMemo(() => siteReport(events, site), [events, site]);
  const cell = 'border border-line-strong px-2.5 py-1.5';
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
        <div className={SEG}>
          <button type="button" onClick={() => onSpan('day')} className={segBtn(span === 'day')}>Một ngày</button>
          <button type="button" onClick={() => onSpan('week')} className={segBtn(span === 'week')}>Cả tuần</button>
        </div>
        {!site && <span>Chọn kho ở trên để báo riêng từng kho.</span>}
        {r.canceled > 0 && <span>Đã bỏ các buổi phỏng vấn bị hủy: <b data-no-i18n>{r.canceled}</b></span>}
      </div>
      {loading ? (
        <Loading />
      ) : failed && !r.rows.length ? null : (
        <div className={`${CARD_PAD} overflow-x-auto`}>
          <h3 className={H.section}>
            <span>Lịch phỏng vấn</span> <span data-no-i18n>· {site ? `${site} · ` : ''}{from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`}</span>
          </h3>
          {r.rows.length === 0 ? (
            <EmptyState icon={CalendarDays} title="Không có lịch phỏng vấn." hint={site ? 'Thử chọn ngày khác hoặc "Cả tuần".' : undefined} />
          ) : (
            <>
              <p className="mt-1 text-sm text-ink"><span>Tổng số người phỏng vấn:</span> <b data-no-i18n>{r.people}</b></p>
              <div className="mt-1.5 mb-3 flex flex-wrap gap-1.5 text-sm">
                {r.positions.map((p) => (
                  <span key={p.position} className="rounded-sm border border-polo bg-tint px-2 py-0.5 text-brand" data-no-i18n>{p.position || '—'}: <b>{p.people}</b></span>
                ))}
              </div>
              <table className="w-full border-collapse text-sm text-center text-ink">
                <thead>
                  <tr className="bg-brand text-white">
                    <th className={cell}>Họ tên</th>
                    <th className={cell}>SĐT</th>
                    <th className={cell}>Vị trí</th>
                    <th className={cell}>Kho</th>
                    <th className={cell}>Ngày</th>
                    <th className={cell}>Giờ</th>
                  </tr>
                </thead>
                <tbody data-no-i18n>
                  {r.rows.map((e) => (
                    <tr key={e.id}>
                      <td className={`${cell} font-semibold`}>{e.full_name || '—'}</td>
                      <td className={`${cell} whitespace-nowrap`}>{showPhone(e.phone) || '—'}</td>
                      <td className={cell}>{e.position || '—'}</td>
                      <td className={cell}>{e.site || '—'}</td>
                      <td className={`${cell} whitespace-nowrap`}>{fmt(e.date)}</td>
                      <td className={`${cell} whitespace-nowrap font-semibold`}>{e.time || '—'}</td>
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
