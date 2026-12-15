// Ba tab biến động trên trang hub của DC: Ra / Vào, Thuyên chuyển, Thăng tiến.
import React, { useState } from 'react';
import { DC_MOVE_LABELS, movementsOfHub, type DcHubViewData } from '../../../shared/dcHub.ts';
import { periodRows, type DcPeriodMode } from '../../../shared/dcHubReport.ts';
import { Boxes, num, Table, td, todayVn, viDate } from './HubTable.tsx';
import { FIELD, FilterField } from './ui.tsx';

const hubName = (data: DcHubViewData, id: number) => data.hubs.find((h) => h.id === id)?.name ?? '';

export const HubInOut: React.FC<{ data: DcHubViewData }> = ({ data }) => {
  const [mode, setMode] = useState<DcPeriodMode>('month');
  const periods = periodRows(data.staff, data.hub.id, mode, todayVn());
  const moves = movementsOfHub(data.staff, data.hub.id).filter((m) => m.kind !== 'promotion');
  return (
    <>
      <FilterField label="Kỳ" className="w-56">
        <select className={FIELD} value={mode} onChange={(e) => setMode(e.target.value as DcPeriodMode)}>
          <option value="month">Theo tháng</option>
          <option value="week">Theo tuần</option>
        </select>
      </FilterField>
      <Table head={['Kỳ', 'Đầu kỳ', 'Tuyển mới', 'Chuyển đến', 'Nghỉ việc', 'Chuyển đi', 'Cuối kỳ', 'Tỷ lệ nghỉ']} empty="Chưa có dữ liệu nhân sự.">
        {periods.map((p) => (
          <tr key={p.from}>
            <td className={`${td} font-semibold whitespace-nowrap`} data-no-i18n>{p.label}</td>
            {[p.begin, p.hire, p.transferIn, p.quit, p.transferOut, p.end].map((n, i) => <td key={i} className={num}>{n}</td>)}
            <td className={num}>{p.quitRate === null ? '—' : `${(p.quitRate * 100).toFixed(1)}%`}</td>
          </tr>
        ))}
      </Table>
      <Table head={['Ngày', 'Biến động', 'Mã NV', 'Họ tên', 'Chi tiết']} empty="Chưa có biến động nào.">
        {moves.map((m) => (
          <tr key={`${m.kind}-${m.staff.id}`}>
            <td className={td}>{viDate(m.date)}</td>
            <td className={td}>{DC_MOVE_LABELS[m.kind]}</td>
            <td className={td} data-no-i18n>{m.staff.emp_code}</td>
            <td className={`${td} font-semibold`} data-no-i18n>{m.staff.full_name}</td>
            <td className={td} data-no-i18n>
              {m.kind === 'resign' ? m.staff.end_reason
                : m.kind === 'transfer_in' && m.other ? hubName(data, m.other.hub_id)
                : m.kind === 'transfer_out' ? hubName(data, m.staff.hub_id)
                : m.staff.position}
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
};

export const HubTransfers: React.FC<{ data: DcHubViewData }> = ({ data }) => {
  const [direction, setDirection] = useState<'' | 'transfer_in' | 'transfer_out'>('');
  const all = movementsOfHub(data.staff, data.hub.id)
    .filter((m) => m.kind === 'transfer_in' || m.kind === 'transfer_out')
    .map((m) => {
      const inbound = m.kind === 'transfer_in';
      const other = hubName(data, inbound ? m.other?.hub_id ?? 0 : m.staff.hub_id);
      return { m, inbound, from: inbound ? other : data.hub.name, to: inbound ? data.hub.name : other };
    });
  const list = all.filter((x) => !direction || x.m.kind === direction);
  const inCount = all.filter((x) => x.inbound).length, outCount = all.length - inCount;
  return (
    <>
      <Boxes items={[['Chuyển đến', inCount], ['Chuyển đi', outCount], ['Đến trừ đi', inCount - outCount]]} />
      <FilterField label="Chiều" className="w-56">
        <select className={FIELD} value={direction} onChange={(e) => setDirection(e.target.value as typeof direction)}>
          <option value="">Đến và đi</option>
          <option value="transfer_in">Chuyển đến</option>
          <option value="transfer_out">Chuyển đi</option>
        </select>
      </FilterField>
      <Table head={['Ngày', 'Chiều', 'Mã NV', 'Họ tên', 'Vị trí', 'Từ DC', 'Sang DC']} empty="Chưa có ca thuyên chuyển nào.">
        {list.map(({ m, inbound, from, to }) => (
          <tr key={`${m.kind}-${m.staff.id}`}>
            <td className={td}>{viDate(m.date)}</td>
            <td className={td}>{inbound ? 'Chuyển đến' : 'Chuyển đi'}</td>
            <td className={td} data-no-i18n>{m.staff.emp_code}</td>
            <td className={`${td} font-semibold`} data-no-i18n>{m.staff.full_name}</td>
            <td className={td} data-no-i18n>{m.staff.position}</td>
            <td className={td} data-no-i18n>{from}</td>
            <td className={td} data-no-i18n>{to}</td>
          </tr>
        ))}
      </Table>
    </>
  );
};

export const HubPromotions: React.FC<{ data: DcHubViewData }> = ({ data }) => {
  const list = movementsOfHub(data.staff, data.hub.id).filter((m) => m.kind === 'promotion');
  const month = todayVn().slice(0, 7);
  return (
    <>
      <Boxes items={[['Thăng tiến', list.length], ['Trong tháng này', list.filter((m) => m.date.startsWith(month)).length]]} />
      <Table head={['Ngày hiệu lực', 'Mã NV', 'Họ tên', 'Vị trí cũ', 'Rank cũ', 'Vị trí mới', 'Rank mới']} empty="Chưa có ai được thăng tiến.">
        {list.map((m) => (
          <tr key={m.staff.id}>
            <td className={td}>{viDate(m.date)}</td>
            <td className={td} data-no-i18n>{m.staff.emp_code}</td>
            <td className={`${td} font-semibold`} data-no-i18n>{m.staff.full_name}</td>
            <td className={td} data-no-i18n>{m.other?.position ?? '—'}</td>
            <td className={td} data-no-i18n>{m.other?.rank || '—'}</td>
            <td className={td} data-no-i18n>{m.staff.position}</td>
            <td className={td} data-no-i18n>{m.staff.rank || '—'}</td>
          </tr>
        ))}
      </Table>
    </>
  );
};
