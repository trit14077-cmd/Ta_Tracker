// Tab Attrition > Chart: báo cáo tỷ lệ nghỉ việc (TOR), chép từ màn Attrition của Dashboard Apps Script.
import React, { useMemo, useState } from 'react';
import { sumSites, torPeriod, torQuarters, type TorData, type TorMode, type TorPeriod, type TorSite } from '../../../shared/attrition.ts';
import { regionEn } from '../../../shared/ffmSummary.ts';
import { BTN, CARD, H, SEG, segBtn, TH, TH_R } from './ui.tsx';

export const DEPTS = [
  { name: 'Ambient FMCG', color: 'var(--color-steel)' }, { name: 'Ambient Retail', color: 'var(--color-chart-orange)' },
  { name: 'Coolchain', color: 'var(--color-polo)' }, { name: 'Head Office', color: 'var(--color-chart-teal)' },
];
export const ALL = { name: 'Toàn công ty', color: 'var(--color-brand)' };
const REGIONS = [['North', 'Miền Bắc'], ['South', 'Miền Nam'], ['Central', 'Miền Trung']] as const;
/** %TOR trên mức này tô đỏ, như Dashboard. */
const HIGH = 0.05;

const pct = (v: number | null) => (v === null ? '–' : `${(v * 100).toFixed(1).replace('.', ',')}%`);
const num = (v: number) => Math.round(v).toLocaleString('vi-VN');
const Rate = ({ v }: { v: number | null }) => <span className={v !== null && v > HIGH ? 'rounded bg-bad-soft px-1.5 py-0.5 font-semibold text-bad' : undefined}>{pct(v)}</span>;

function Seg<K extends string | number>({ items, on, pick }: { items: readonly (readonly [K, string])[]; on: K; pick: (k: K) => void }) {
  return <span className={SEG}>{items.map(([k, label]) => <button key={k} type="button" aria-pressed={on === k} className={segBtn(on === k)} onClick={() => pick(k)}>{label}</button>)}</span>;
}

interface Series { name: string; color: string; p: TorPeriod[] }

export function TorChart({ series, labels, bars, selected, onPick }: { series: Series[]; labels: string[]; bars: boolean; selected: number; onPick?: (i: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 1000, H0 = 280, L = 44, B = 26, T = 18;
  const max = Math.max(0.01, ...series.flatMap((s) => s.p.map((p) => p.tor ?? 0)));
  const step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5].find((s) => max / s <= 5) ?? 1;
  const top = Math.ceil(max / step - 1e-9) * step;
  const gw = (W - L) / labels.length;
  const x = (i: number) => L + gw * (i + 0.5);
  const y = (v: number) => T + (H0 - T - B) * (1 - v / top);
  const bw = Math.max(6, Math.min(34, (gw - 24) / Math.max(1, series.length)));
  const at = hover ?? selected;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H0}`} className="h-auto w-full" role="img" aria-label="Biểu đồ %TOR" onMouseLeave={() => setHover(null)}>
        {at >= 0 && <rect x={L + gw * at + 4} y={0} width={gw - 8} height={H0 - B} rx="8" fill="var(--color-tint)" />}
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}>
            <line x1={L} x2={W} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">{Math.round(v * 100)}%</text>
          </g>
        ))}
        {series.map((s, k) => (
          <g key={s.name}>
            {!bars && <polyline fill="none" stroke={s.color} strokeWidth={s.name === ALL.name ? 3 : 2} points={s.p.flatMap((p, i) => (p.tor === null ? [] : [`${x(i)},${y(p.tor)}`])).join(' ')} />}
            {s.p.map((p, i) => {
              if (p.tor === null) return null;
              const cx = bars ? x(i) - (bw * series.length) / 2 + bw * (k + 0.5) : x(i);
              return (
                <g key={i}>
                  {bars ? <rect x={cx - bw / 2 + 1} y={y(p.tor)} width={bw - 2} height={Math.max(1, H0 - B - y(p.tor))} rx="3" fill={s.color} />
                    : <circle cx={cx} cy={y(p.tor)} r="3.5" fill={s.color} stroke="#fff" strokeWidth="1.5" />}
                  {s.name === ALL.name && <text x={cx} y={y(p.tor) - 8} textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--color-brand)">{pct(p.tor)}</text>}
                </g>
              );
            })}
          </g>
        ))}
        {labels.map((l, i) => (
          <g key={l}>
            <text x={x(i)} y={H0 - 8} textAnchor="middle" fontSize="12" fontWeight={i === selected ? 700 : 400} fill={i === selected ? 'var(--color-brand)' : 'var(--color-muted)'}>{l}</text>
            <rect x={L + gw * i} y={0} width={gw} height={H0} fill="transparent" className={onPick ? 'cursor-pointer' : undefined} onMouseEnter={() => setHover(i)} onClick={() => onPick?.(i)} />
          </g>
        ))}
      </svg>
      {at >= 0 && (
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-soft">
          <b className="text-ink">{labels[at]}</b>
          {series.map((s) => <span key={s.name}>{s.name}: <b className="text-ink">{pct(s.p[at].tor)}</b> ({num(s.p[at].leavers)} nghỉ, {num(s.p[at].begin)} → {num(s.p[at].end)})</span>)}
        </div>
      )}
    </div>
  );
}

export function AttritionTor({ data }: { data: TorData }) {
  const { months, cur, sites, hasRaw } = data;
  const [tab, setTab] = useState<'m' | 'q'>('m');
  const [pickedMonth, setMonth] = useState<number | null>(null);
  const [quarter, setQuarter] = useState('YTD');
  const [mode, setMode] = useState<TorMode>('avg');
  const [view, setView] = useState<'per' | 'trend'>('per');
  const [open, setOpen] = useState<string[]>([]);
  const [off, setOff] = useState<string[]>([]);

  const depts = useMemo(() => DEPTS.filter((d) => sites.some((s) => s.dept === d.name)), [sites]);
  const quarters = useMemo(() => torQuarters(months), [months]);
  // Mặc định là tháng gần nhất đã đủ số.
  const month = pickedMonth !== null && pickedMonth < months.length ? pickedMonth : cur > 0 ? cur - 1 : months.length - 1;
  const star = (idx: number[]) => (idx.includes(cur) ? '*' : '');
  const periods = tab === 'm' ? months.map((m, i) => ({ key: String(i), label: `T${m}${star([i])}`, idx: [i] }))
    : quarters.map((q) => ({ key: q.key, label: `${q.key}${q.key === 'YTD' ? '' : star(q.idx)}`, idx: q.idx }));
  const key = tab === 'm' ? String(month) : periods.some((p) => p.key === quarter) ? quarter : 'YTD';
  const now = periods.find((p) => p.key === key)!;
  const pick = (k: string) => (tab === 'm' ? setMonth(Number(k)) : setQuarter(k));
  const sumOf = (list: TorSite[]) => sumSites(list, months.length);
  const period = (list: TorSite[], idx: number[]) => torPeriod(sumOf(list), idx, mode);

  const charted = periods.filter((p) => p.key !== 'YTD');
  const series: Series[] = [...depts, ALL].filter((d) => !off.includes(d.name))
    .map((d) => { const m = sumOf(d === ALL ? sites : sites.filter((s) => s.dept === d.name)); return { ...d, p: charted.map((p) => torPeriod(m, p.idx, mode)) }; });

  const total = period(sites, now.idx);
  const title = tab === 'm' ? `Tháng ${months[month]}` : key === 'YTD' ? 'Từ đầu năm (YTD)' : `Quý ${key.slice(1)}`;
  const partial = now.idx.includes(cur) ? ' · chưa đủ số' : '';
  const split = (v: string) => (hasRaw ? v : '–');
  const kpis = [
    ['Tỷ lệ nghỉ việc (TOR)', pct(total.tor), `${title}${partial}`],
    ['Số người nghỉ việc (Churn)', num(total.leavers), hasRaw ? 'trong kỳ, không tính thực tập sinh' : 'trong kỳ, theo Rpv2(1)'],
    ['Nghỉ tự nguyện (Voluntary)', split(pct(total.torVol)), hasRaw ? `${num(total.voluntary)} người tự xin nghỉ` : 'cần Data raw'],
    ['Nghỉ không tự nguyện (Involuntary)', split(pct(total.torInv)), hasRaw ? `${num(total.involuntary)} người do công ty quyết định` : 'cần Data raw'],
    ['Nhân sự đầu kỳ → cuối kỳ', `${num(total.begin)} → ${num(total.end)}`, `Nhận việc (OB) trong kỳ: ${num(total.ob)}`],
  ];

  const rows: { key: string; name: string; list: TorSite[]; kind: 'dept' | 'region' | 'site' | 'all' }[] = [];
  for (const d of depts) {
    const list = sites.filter((s) => s.dept === d.name);
    rows.push({ key: d.name, name: d.name, list, kind: 'dept' });
    if (!open.includes(d.name)) continue;
    for (const [en, vi] of REGIONS) {
      const g = list.filter((s) => regionEn(s.region) === en);
      if (!g.length) continue;
      rows.push({ key: `${d.name}|${en}`, name: vi, list: g, kind: 'region' });
      g.forEach((s) => rows.push({ key: `${d.name}|${en}|${s.name}`, name: s.name, list: [s], kind: 'site' }));
    }
  }
  rows.push({ key: 'all', name: ALL.name, list: sites, kind: 'all' });
  const allOpen = depts.every((d) => open.includes(d.name));
  const tone = { dept: 'font-semibold text-ink cursor-pointer hover:bg-tint', region: 'bg-ice font-medium', site: '', all: 'bg-tint font-bold text-brand' };
  const pad = { dept: 'pl-2', region: 'pl-7', site: 'pl-11', all: 'pl-2' };
  const td = 'px-2 py-1.5 text-right text-xs tabular-nums border-b border-line whitespace-nowrap';

  const checks: string[] = [];
  if (data.noTitle.length) checks.push(`${data.noTitle.reduce((t, x) => t + x.n, 0)} ca nghỉ trống Chức danh, chưa được tính: ${data.noTitle.map((x) => `${x.site} T${x.month} (${x.n})`).join(' · ')}`);
  if (data.unmapped.length) checks.push(`Cột Nhóm không khớp kho nào trong bảng headcount, chưa được tính: ${data.unmapped.map((x) => `${x.site} (${x.n})`).join(' · ')}`);
  if (data.offMonths.length) checks.push(`Số người nghỉ khác cột Churn của Rpv2(1): ${data.offMonths.map((x) => `T${x.month} Data raw ${x.raw}, Rpv2 ${x.sheet}`).join(' · ')}`);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Seg items={[['m', 'Theo tháng'], ['q', 'Theo quý & YTD']] as const} on={tab} pick={setTab} />
        <Seg items={periods.map((p) => [p.key, p.label] as const)} on={key} pick={pick} />
        {tab === 'q' && <Seg items={[['avg', 'Trung bình tháng'], ['cum', 'Cộng dồn']] as const} on={mode} pick={setMode} />}
      </div>
      <p className="text-xs text-muted">
        {tab === 'm' ? '%TOR tháng = Số người nghỉ ÷ trung bình (nhân sự đầu kỳ, cuối kỳ).'
          : mode === 'avg' ? '%TOR quý / YTD = trung bình cộng %TOR các tháng.' : '%TOR quý / YTD = tổng người nghỉ cả kỳ ÷ trung bình (nhân sự đầu kỳ, cuối kỳ).'}
      </p>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        {kpis.map(([name, value, sub]) => (
          <div key={name} className={`${CARD} p-3`}>
            <div className="text-xs text-muted">{name}</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-brand">{value}</div>
            <div className="mt-0.5 text-xs text-ink-soft">{sub}</div>
          </div>
        ))}
      </div>
      <div className={`${CARD} space-y-2 p-3`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h3 className={H.card}>{tab === 'm' ? 'Tỷ lệ nghỉ việc theo tháng' : 'Tỷ lệ nghỉ việc theo quý'}</h3>
          {[...depts, ALL].map((d) => (
            <button key={d.name} type="button" aria-pressed={!off.includes(d.name)} className={`flex items-center gap-1.5 text-xs text-ink-soft ${off.includes(d.name) ? 'opacity-40' : ''}`}
              onClick={() => setOff((o) => (o.includes(d.name) ? o.filter((n) => n !== d.name) : [...o, d.name]))}>
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.color }} /><span>{d.name}</span>
            </button>
          ))}
        </div>
        <TorChart series={series} labels={charted.map((p) => p.label)} bars={tab === 'q'} selected={charted.findIndex((p) => p.key === key)} onPick={(i) => pick(charted[i].key)} />
        {cur >= 0 && <p className="text-xs text-muted">* Có tháng đang chạy, chưa đủ số liệu</p>}
      </div>
      <div className={`${CARD} space-y-2 p-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className={`${H.card} mr-auto`}>Chi tiết Khối → Miền → Kho</h3>
          <button type="button" className={BTN.outlineSm} onClick={() => setOpen(allOpen ? [] : depts.map((d) => d.name))}>{allOpen ? 'Thu gọn' : 'Mở tất cả'}</button>
          <Seg items={[['per', 'Kỳ đang chọn'], ['trend', 'So sánh các kỳ']] as const} on={view} pick={setView} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr>
              <th className={TH}>Khối / Miền / Kho</th>
              {view === 'trend' ? periods.map((p) => <th key={p.key} className={TH_R}>{p.label}</th>)
                : ['Đầu kỳ', 'Cuối kỳ', 'Nhận việc (OB)', 'Số người nghỉ', 'Tự nguyện', 'Không tự nguyện', '%TOR', '%TOR tự nguyện', '%TOR không tự nguyện'].map((h) => <th key={h} className={TH_R}>{h}</th>)}
            </tr></thead>
            <tbody>
              {rows.map((r) => {
                const p = period(r.list, now.idx);
                const isOpen = open.includes(r.key);
                return (
                  <tr key={r.key} className={tone[r.kind]} onClick={r.kind === 'dept' ? () => setOpen((o) => (isOpen ? o.filter((k) => k !== r.key) : [...o, r.key])) : undefined}>
                    <td className={`${pad[r.kind]} border-b border-line py-1.5 text-left text-xs`}>
                      {r.kind === 'dept' ? <button type="button" aria-expanded={isOpen}>{isOpen ? '▾' : '▸'} {r.name}</button> : r.name}
                    </td>
                    {view === 'trend' ? periods.map((c) => <td key={c.key} className={td}><Rate v={period(r.list, c.idx).tor} /></td>) : (
                      <>
                        {[p.begin, p.end, p.ob, p.leavers].map((v, i) => <td key={i} className={td}>{num(v)}</td>)}
                        <td className={td}>{split(num(p.voluntary))}</td><td className={td}>{split(num(p.involuntary))}</td>
                        <td className={td}><Rate v={p.tor} /></td><td className={td}>{split(pct(p.torVol))}</td><td className={td}>{split(pct(p.torInv))}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted">Bấm vào tên khối để xem từng miền và kho. Ô đỏ: %TOR trên 5%.</p>
      </div>
      {checks.length > 0 && (
        <details className={`${CARD} p-3 text-xs text-ink-soft`}>
          <summary className="cursor-pointer font-semibold text-ink">Dữ liệu cần kiểm tra ({checks.length})</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">{checks.map((c) => <li key={c}>{c}</li>)}</ul>
        </details>
      )}
    </div>
  );
}
