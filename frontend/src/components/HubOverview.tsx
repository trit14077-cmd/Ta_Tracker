// Tab Tổng quan trên trang hub của DC: tóm tắt từ dữ liệu dc_hub_view đã trả, chỉ hiện phần của những mục DC được xem.
import React from 'react';
import { defaultWeek, totalsForWeek } from '../../../shared/ffm.ts';
import { applyTransfers } from '../../../shared/ffmTransfer.ts';
import { DC_MOVE_LABELS, movementsOfHub, type DcHubTab, type DcHubViewData } from '../../../shared/dcHub.ts';
import { FfmChart } from './HubFfmChart.tsx';
import { Boxes, card, num, Table, td, todayVn, viDate } from './HubTable.tsx';
import { H } from './ui.tsx';

const pct = (v: unknown) => (typeof v === 'number' ? `${Math.round(v * 1000) / 10}%` : '—');
const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-2 min-w-0">
    <h2 className={H.card}>{title}</h2>
    {children}
  </section>
);

export const HubOverview: React.FC<{ data: DcHubViewData; can: (t: DcHubTab) => boolean }> = ({ data, can }) => {
  const positions = can('ffm') && data.ffm ? applyTransfers(data.ffm.positions, data.ffm.transfers) : [];
  const week = positions.length ? defaultWeek(positions, new Date(), data.ffm?.year ?? undefined) || '' : '';
  const total = week ? totalsForWeek(positions, week) : null;
  const short = week
    ? positions.map((p) => ({ name: p.position, rank: p.rank, gap: p.weeks[week]?.gap }))
      .filter((p): p is { name: string; rank: string; gap: number } => typeof p.gap === 'number' && p.gap > 0)
      .sort((a, b) => b.gap - a.gap).slice(0, 8)
    : [];
  const moves = can('inout')
    ? movementsOfHub(data.staff, data.hub.id).filter((m) => m.kind !== 'promotion').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6)
    : [];
  const today = todayVn();
  const interviews = can('interviews')
    ? (data.candidates ?? []).flatMap((c) => [
      { name: c.name, round: 'R1', date: c.r1_date, time: c.r1_time },
      { name: c.name, round: 'R2', date: c.r2_date, time: c.r2_time },
    ]).filter((i): i is { name: string; round: string; date: string; time: string } => !!i.date && i.date >= today)
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 6)
    : [];
  const sections = [can('ffm'), can('inout'), can('interviews')].some(Boolean);
  if (!sections) return <div className={`${card} p-4 text-xs text-slate-600`}>Chọn một mục ở trên để xem.</div>;
  return (
    <div className="space-y-5">
      {can('ffm') && (
        <Section title="FFM toàn DC">
          {total ? (
            <>
              <Boxes items={[['Định biên', total.ap], ['Request', total.request], ['Actual End', total.actual], ['GAP', total.gap], ['FFM/AP', pct(total.ffmAp)]]} />
              <FfmChart positions={positions} year={data.ffm?.year ?? null} />
            </>
          ) : <div className={`${card} p-4 text-xs text-slate-600`}>Chưa có số FFM cho kho này.</div>}
        </Section>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        {can('ffm') && total && (
          <Section title="Vị trí đang thiếu">
            <Table head={['Vị trí', 'Rank', 'GAP']} empty="Không có vị trí nào đang thiếu.">
              {short.map((p, i) => (
                <tr key={i}><td className={td} data-no-i18n>{p.name}</td><td className={td} data-no-i18n>{p.rank || '—'}</td><td className={num}>{p.gap}</td></tr>
              ))}
            </Table>
          </Section>
        )}
        {can('inout') && (
          <Section title="Nhân sự vào / ra gần đây">
            <Table head={['Ngày', 'Họ tên', 'Biến động']} empty="Chưa có biến động nào.">
              {moves.map((m, i) => (
                <tr key={i}><td className={td}>{viDate(m.date)}</td><td className={td} data-no-i18n>{m.staff.full_name}</td><td className={td}>{DC_MOVE_LABELS[m.kind]}</td></tr>
              ))}
            </Table>
          </Section>
        )}
        {can('interviews') && (
          <Section title="Phỏng vấn sắp tới">
            <Table head={['Ngày', 'Giờ', 'Vòng', 'Ứng viên']} empty="Chưa có lịch phỏng vấn nào sắp tới.">
              {interviews.map((v, i) => (
                <tr key={i}><td className={td}>{viDate(v.date)}</td><td className={td}>{v.time || '—'}</td><td className={td}>{v.round}</td><td className={td} data-no-i18n>{v.name}</td></tr>
              ))}
            </Table>
          </Section>
        )}
      </div>
    </div>
  );
};
