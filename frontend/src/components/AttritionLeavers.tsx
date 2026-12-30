// Tab Attrition > Chart khi năm đang xem đã có Data raw nhưng chưa có headcount (Rpv2(1)): vẽ số người nghỉ, chưa có %TOR.
import React from 'react';
import type { leaverTable } from '../../../shared/attrition.ts';
import { Banner, CARD, H, TH, TH_R } from './ui.tsx';

const num = (v: number) => v.toLocaleString('vi-VN');
const share = (v: number, all: number) => (all ? `${((v / all) * 100).toFixed(1).replace('.', ',')}%` : '–');
const VOL = 'var(--color-steel)', INV = 'var(--color-chart-orange)';

export function AttritionLeavers({ data, isAdmin, running }: { data: ReturnType<typeof leaverTable>; isAdmin: boolean; running: number }) {
  const { months, sites, noTitle } = data;
  const month = months.map((m, i) => ({
    label: `T${m}${m === running ? '*' : ''}`, done: m !== running,
    all: sites.reduce((t, s) => t + s.m[i][0], 0), vol: sites.reduce((t, s) => t + s.m[i][1], 0),
  }));
  const all = month.reduce((t, m) => t + m.all, 0), vol = month.reduce((t, m) => t + m.vol, 0);
  const done = month.filter((m) => m.done);
  const kpis = [
    ['Số người nghỉ việc (Churn)', num(all), 'không tính thực tập sinh'],
    ['Nghỉ tự nguyện (Voluntary)', num(vol), share(vol, all)],
    ['Nghỉ không tự nguyện (Involuntary)', num(all - vol), share(all - vol, all)],
    ['Trung bình mỗi tháng', done.length ? num(Math.round(done.reduce((t, m) => t + m.all, 0) / done.length)) : '–', 'chỉ tính các tháng đã qua'],
  ];

  const W = 1000, H0 = 280, L = 44, B = 26, T = 22;
  const max = Math.max(1, ...month.map((m) => m.all));
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => max / s <= 5) ?? 1000;
  const top = Math.ceil(max / step) * step;
  const gw = (W - L) / month.length, bw = Math.min(56, gw * 0.6);
  const y = (v: number) => T + (H0 - T - B) * (1 - v / top);
  const td = 'px-2 py-1.5 text-right text-xs tabular-nums border-b border-line whitespace-nowrap';
  const name = 'border-b border-line px-2 py-1.5 text-left text-xs';

  return (
    <div className="space-y-3">
      <Banner tone="info"><span>Chưa có headcount của năm này nên chưa tính được %TOR.</span>{' '}
        <span>{isAdmin ? 'Để có %TOR: mở tab Rpv2(1) trên Google Sheet, chép cả tab, bấm "Dán từ Sheets" rồi dán vào.' : 'Liên hệ admin để nạp headcount.'}</span></Banner>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {kpis.map(([title, value, sub]) => (
          <div key={title} className={`${CARD} p-3`}>
            <div className="text-xs text-muted">{title}</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-brand">{value}</div>
            <div className="mt-0.5 text-xs text-ink-soft">{sub}</div>
          </div>
        ))}
      </div>
      <div className={`${CARD} space-y-2 p-3`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-soft">
          <h3 className={H.card}>Số người nghỉ theo tháng</h3>
          {[['Tự nguyện', VOL], ['Không tự nguyện', INV]].map(([label, color]) => (
            <span key={label} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} /><span>{label}</span></span>
          ))}
        </div>
        <svg viewBox={`0 0 ${W} ${H0}`} className="h-auto w-full" role="img" aria-label="Biểu đồ số người nghỉ theo tháng">
          {Array.from({ length: top / step + 1 }, (_, i) => i * step).map((v) => (
            <g key={v}>
              <line x1={L} x2={W} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
              <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">{v}</text>
            </g>
          ))}
          {month.map((m, i) => {
            const cx = L + gw * (i + 0.5);
            return (
              <g key={m.label}>
                <title>{`${m.label}: ${m.all} (${m.vol} + ${m.all - m.vol})`}</title>
                <rect x={cx - bw / 2} y={y(m.vol)} width={bw} height={y(0) - y(m.vol)} fill={VOL} />
                <rect x={cx - bw / 2} y={y(m.all)} width={bw} height={y(m.vol) - y(m.all)} fill={INV} />
                <text x={cx} y={y(m.all) - 6} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--color-brand)">{m.all}</text>
                <text x={cx} y={H0 - 8} textAnchor="middle" fontSize="12" fill="var(--color-muted)">{m.label}</text>
              </g>
            );
          })}
        </svg>
        {month.some((m) => !m.done) && <p className="text-xs text-muted">* Có tháng đang chạy, chưa đủ số liệu</p>}
      </div>
      <div className={`${CARD} space-y-2 p-3`}>
        <h3 className={H.card}>Số người nghỉ theo kho</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr>
              <th className={TH}>Kho</th>
              {month.map((m) => <th key={m.label} className={TH_R}>{m.label}</th>)}
              <th className={TH_R}>Tổng</th><th className={TH_R}>Tự nguyện</th><th className={TH_R}>Không tự nguyện</th>
            </tr></thead>
            <tbody>
              {sites.map((s) => {
                const n = s.m.reduce((t, v) => t + v[0], 0), v = s.m.reduce((t, x) => t + x[1], 0);
                return (
                  <tr key={s.name}>
                    <td className={name} data-no-i18n>{s.name}</td>
                    {s.m.map((x, i) => <td key={i} className={td}>{x[0] || '–'}</td>)}
                    <td className={`${td} font-semibold`}>{num(n)}</td><td className={td}>{num(v)}</td><td className={td}>{num(n - v)}</td>
                  </tr>
                );
              })}
              <tr className="bg-tint font-bold text-brand">
                <td className={name}>Toàn công ty</td>
                {month.map((m) => <td key={m.label} className={td}>{num(m.all)}</td>)}
                <td className={td}>{num(all)}</td><td className={td}>{num(vol)}</td><td className={td}>{num(all - vol)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {noTitle > 0 && <p className="text-xs text-warn"><span>Có ca nghỉ trống Chức danh, chưa được tính. Số ca:</span> {noTitle}</p>}
      </div>
    </div>
  );
}
