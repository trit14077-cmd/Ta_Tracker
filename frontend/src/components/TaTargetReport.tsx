// Báo cáo target tuần theo TA & vị trí: bố cục và màu theo tab TA_Target của Sheet tuyển dụng.
import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { isoWeekKey } from '../../../shared/opsRules.ts';
import { weekNumberOf } from '../../../shared/targetSplit.ts';
import { STAGES, needsOfWeek, splitWeek, withActuals } from '../../../shared/taSplit.ts';
import { actionStatus, buildTaReport, type ObExtra, type ReportLine, type TaReport } from '../../../shared/taTargetReport.ts';
import { useFitHeight } from './useFitHeight.ts';
import { taSplitService, type TaSplitData } from '../services/taSplitService.ts';
import type { UserProfile } from '../services/authService.ts';

const input = 'h-9 px-2.5 text-sm border border-[#D5DBE6] rounded-lg bg-white';
const num = 'px-2 py-1.5 text-right tabular-nums whitespace-nowrap';
const EXTRA = ['INC', 'ER', 'ATT'];
// Bốn cột đầu (TA, Miền, Site, Vị trí) đứng yên khi cuộn ngang, như Freeze bên Sheet.
const F1 = 'sticky left-0 z-[1] w-[130px] min-w-[130px] max-w-[130px]';
const F2 = 'sticky left-[130px] z-[1] w-[76px] min-w-[76px] max-w-[76px]';
const F3 = 'sticky left-[206px] z-[1] w-[130px] min-w-[130px] max-w-[130px]';
const F4 = 'sticky left-[336px] z-[1] w-[180px] min-w-[180px] max-w-[180px] !border-r-2 !border-r-slate-300';
const FROZEN = 'sticky left-0 z-[1]';
const HEAD = [F1, F2, F3, F4, '', '', ''];

// Màu theo định dạng có điều kiện của tab TA_Target bên Sheet.
const ACTION_COLOR: [string, string][] = [
  ['🔴', 'bg-[#FDE1E1] text-[#B81C1C]'],
  ['🔻', 'bg-[#FFECD4] text-[#C2410B]'],
  ['⚠', 'bg-[#FDF3C6] text-[#B45208]'],
  ['🟢', 'text-[#14803C]'],
  ['✅', 'bg-[#DCFBE7] text-[#14803C]'],
  ['➕', 'text-[#6D28D9]'],
];
const actionColor = (v: string) => ACTION_COLOR.find(([icon]) => v.startsWith(icon))?.[1] ?? '';
const statusColor = (v: string) => (/critical/i.test(v) ? 'text-[#B81C1C] font-bold' : /urgent/i.test(v) ? 'text-[#D97706] font-bold' : '');
const rateColor = (a: number, b: number) => (b <= 0 ? '' : a / b >= 0.8 ? 'text-[#14803C]' : a / b >= 0.5 ? 'text-[#D97706]' : 'text-[#DC2525]');
const reached = (actual: number, plan: number) => Math.round(plan) > 0 && actual >= Math.round(plan);

function weekRange(year: number, week: number): [string, string] {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const monday = new Date(jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 864e5 + (week - 1) * 7 * 864e5);
  return [monday.toISOString().slice(0, 10), new Date(monday.getTime() + 6 * 864e5).toISOString().slice(0, 10)];
}
const dm = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '');

// `status` chỉ có ở dòng vị trí: Sheet tô đỏ GAP của dòng Critical và tô xanh ô ACTUAL đã đạt PLAN ở các dòng này.
const Cells: React.FC<{ line: ReportLine; extra: boolean; bold?: boolean; status?: string }> = ({ line, extra, bold, status }) => (
  <>
    <td className={`${num} ${bold ? '' : 'font-medium'}`} data-no-i18n>{line.target}</td>
    <td className={`${num} ${status !== undefined && /critical/i.test(status) && line.gap > 0 ? 'text-[#B81C1C] font-bold' : ''}`} data-no-i18n>{line.gap}</td>
    {line.plan.map((v, i) => <td key={`p${i}`} className={`${num} ${bold ? '' : 'text-[#63748A]'} ${i === 0 ? 'border-l border-slate-200' : ''}`} data-no-i18n>{Math.round(v)}</td>)}
    {line.actual.map((v, i) => <td key={`a${i}`} className={`${num} font-semibold ${i === 0 ? 'border-l border-slate-200' : ''} ${status !== undefined && reached(v, line.plan[i]) ? 'bg-[#DCFBE7] text-[#14803C] !font-bold' : ''}`} data-no-i18n>{v}</td>)}
    {extra && line.extra.map((v, i) => <td key={`e${i}`} className={num} data-no-i18n>{v}</td>)}
    <td className={`px-2 py-1.5 whitespace-nowrap border-l border-slate-200 ${actionColor(actionStatus(line))}`}>{actionStatus(line)}</td>
  </>
);

export const TaTargetTable: React.FC<{ report: TaReport; extra: boolean }> = ({ report, extra }) => {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const toggle = (name: string) => setClosed((cur) => {
    const next = new Set(cur);
    if (!next.delete(name)) next.add(name);
    return next;
  });
  const { total } = report;
  const fit = useFitHeight(28);
  const actualCols = STAGES.length + (extra ? EXTRA.length : 0);
  const conversion = (values: number[]) => values.map((v, i) => (i === 0 ? '' : pct(v, values[i - 1])));
  return (
    <div ref={fit.ref} style={fit.style} className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm overflow-auto">
      <table className="w-full border-separate border-spacing-0 text-xs text-[#0F162A] [&_td]:border-b [&_td]:border-slate-100">
        <thead className="sticky top-0 z-10">
          <tr className="text-white font-semibold">
            <th colSpan={4} className={`${FROZEN} bg-[#1E395F] px-3 py-2 text-left`}>VỊ TRÍ ĐANG TUYỂN</th>
            <th colSpan={3} className="bg-[#1E395F]" />
            <th colSpan={STAGES.length} className="bg-[#465469] px-3 py-2 text-center" data-no-i18n>PLAN</th>
            <th colSpan={actualCols} className="bg-[#0E7490] px-3 py-2 text-center" data-no-i18n>ACTUAL</th>
            <th className="bg-[#1E395F] px-3 py-2 text-left">ĐÁNH GIÁ</th>
          </tr>
          <tr className="bg-[#FDF8C3] font-bold">
            <td colSpan={4} className={`${FROZEN} bg-[#FDF8C3] px-3 py-1.5`}>
              <span data-no-i18n>TOTAL</span> <span className="ml-3">{total.positions} vị trí</span>
            </td>
            <td />
            <Cells line={total} extra={extra} bold />
          </tr>
          <tr className="bg-white text-[#63748A]">
            <td colSpan={4} className={`${FROZEN} bg-white px-3 py-1`} data-no-i18n>% Conversion</td>
            <td colSpan={3} />
            {conversion(total.plan).map((v, i) => <td key={`p${i}`} className={num} data-no-i18n>{v}</td>)}
            {conversion(total.actual).map((v, i) => <td key={`a${i}`} className={num} data-no-i18n>{v}</td>)}
            {extra && <td colSpan={EXTRA.length} />}
            <td />
          </tr>
          <tr className="bg-white text-[#63748A]">
            <td colSpan={4} className={`${FROZEN} bg-white px-3 py-1`}>% Đạt plan</td>
            <td />
            <td className={`${num} font-bold ${rateColor(total.actual[5], total.target)}`} data-no-i18n>{pct(total.actual[5], total.target)}</td>
            <td colSpan={1 + STAGES.length} />
            {total.actual.map((v, i) => <td key={i} className={`${num} font-bold ${rateColor(v, total.plan[i])}`} data-no-i18n>{pct(v, total.plan[i])}</td>)}
            {extra && <td colSpan={EXTRA.length} />}
            <td />
          </tr>
          <tr className="font-semibold">
            {['TA', 'Miền', 'Site', 'Vị trí', 'Status', 'Target', 'GAP'].map((h, i) => (
              <th key={h} className={`${HEAD[i]} bg-[#E1E8EF] text-[#1E395F] px-2 py-1.5 ${i > 4 ? 'text-right' : 'text-left'}`}>{h}</th>
            ))}
            {STAGES.map((s) => <th key={`p${s}`} className="bg-[#F0F5F8] text-[#465469] px-2 py-1.5 text-right" data-no-i18n>{s}</th>)}
            {[...STAGES, ...(extra ? EXTRA : [])].map((s) => <th key={`a${s}`} className="bg-[#CCFAF0] text-[#0E7490] px-2 py-1.5 text-right" data-no-i18n>{s}</th>)}
            <th className="bg-[#E1E8EF] text-[#1E395F] px-2 py-1.5 text-left">Trạng thái hành động</th>
          </tr>
        </thead>
        <tbody>
          {report.groups.map((g) => {
            const intern = /^intern/i.test(g.name);
            const tone = intern ? 'bg-[#ECE9FD]' : 'bg-[#DBEAFD]';
            return (
            <React.Fragment key={g.name}>
              <tr className={`${tone} ${intern ? 'text-[#6D28D9]' : 'text-[#1E395F]'} font-bold cursor-pointer`} onClick={() => toggle(g.name)}>
                <td className={`${F1} ${tone} px-2 py-1.5 font-semibold break-words`}>
                  <span className="inline-flex items-center gap-1" data-no-i18n>
                    {closed.has(g.name) ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}{g.name}
                  </span>
                </td>
                <td className={`${F2} ${tone} px-2 py-1.5`} data-no-i18n>{g.regions.join(', ')}</td>
                <td className={`${F3} ${tone}`} />
                <td className={`${F4} ${tone} px-2 py-1.5`}>{g.rows.length} vị trí</td>
                <td />
                <Cells line={g} extra={extra} />
              </tr>
              {!closed.has(g.name) && g.rows.map((r) => (
                <tr key={`${r.pic}|${r.site}|${r.position}`} >
                  <td className={`${F1} bg-white`} />
                  <td className={`${F2} bg-white px-2 py-1.5`} data-no-i18n>{r.region}</td>
                  <td className={`${F3} bg-white px-2 py-1.5`} data-no-i18n>{r.site}</td>
                  <td className={`${F4} bg-white px-2 py-1.5`}>{r.position}</td>
                  <td className={`px-2 py-1.5 ${statusColor(r.status)}`} data-no-i18n>{r.status}</td>
                  <Cells line={r} extra={extra} status={r.status} />
                </tr>
              ))}
            </React.Fragment>
            );
          })}
          {!report.groups.length && (
            <tr><td colSpan={8 + STAGES.length + actualCols} className="px-3 py-8 text-center text-slate-500">Không có dòng nào cho bộ lọc này.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

export const TaTargetReport: React.FC<{ user: UserProfile }> = ({ user }) => {
  const [key, setKey] = useState(() => isoWeekKey(new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)));
  const [data, setData] = useState<TaSplitData | null>(null);
  const [extras, setExtras] = useState<ObExtra[]>([]);
  const [error, setError] = useState('');
  const [region, setRegion] = useState('');
  const [pic, setPic] = useState('');
  const [site, setSite] = useState('');
  const [status, setStatus] = useState('');
  // INC / ER / ATT đếm từ hồ sơ mà người xem được phép đọc, nên chỉ Admin mới ra đủ số của cả team.
  const showExtra = user.role === 'admin';

  const wk = weekNumberOf(key);
  const year = wk?.year ?? 0, week = wk?.week ?? 0;
  const [from, to] = useMemo(() => weekRange(year, week), [year, week]);

  useEffect(() => {
    let live = true;
    setError('');
    setData(null);
    Promise.all([taSplitService.load(year, week, from, to), showExtra ? taSplitService.obExtras(from, to) : Promise.resolve([])])
      .then(([d, e]) => { if (live) { setData(d); setExtras(e); } })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, [year, week, from, to, showExtra]);

  const rows = useMemo(() => (data ? withActuals(splitWeek(needsOfWeek(data.positions, week), data.manual, data.settings), data.actuals) : []), [data, week]);
  const shown = rows.filter((r) => (!region || r.region === region) && (!pic || r.pic === pic) && (!site || r.site === site) && (!status || r.status === status));
  const report = useMemo(() => buildTaReport(shown, data?.settings.funnel ?? [], extras), [shown, data, extras]);
  const options = (pick: (r: (typeof rows)[number]) => string) => [...new Set(rows.map(pick).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
  const select = (value: string, set: (v: string) => void, all: string, list: string[]) => (
    <select value={value} onChange={(e) => set(e.target.value)} className={`${input} max-w-[210px]`}>
      <option value="">{all}</option>
      {list.map((o) => <option key={o} value={o} data-no-i18n>{o}</option>)}
    </select>
  );

  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-[#1E395F] px-4 py-1.5 flex flex-wrap items-baseline justify-between gap-1">
        <h2 className="text-sm font-bold text-white" data-no-i18n>TA TARGET REPORT · BY TA &amp; POSITION</h2>
        <span className="text-xs text-[#CAD4E0]" data-no-i18n>Tuần {week} · {dm(from)} – {dm(to)}/{to.slice(0, 4)}</span>
      </div>
      <div className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm p-2 flex flex-wrap items-center gap-2">
        <input type="week" value={key} onChange={(e) => e.target.value && setKey(e.target.value)} className={`${input} bg-[#FDF3C6] text-[#92400E] font-semibold`} />
        {select(region, setRegion, 'Tất cả miền', options((r) => r.region))}
        {select(pic, setPic, 'Tất cả TA', options((r) => r.pic))}
        {select(site, setSite, 'Tất cả kho', options((r) => r.site))}
        {select(status, setStatus, 'Tất cả Status', options((r) => r.status))}
        {data && <span className="ml-auto text-xs text-[#465469]">📌 {report.total.positions} vị trí đang tuyển · Target {report.total.target}</span>}
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
      {!data && !error && <p className="text-xs text-slate-500">Đang tải…</p>}
      {data && <TaTargetTable report={report} extra={showExtra} />}
      {data && (
        <p className="text-[11px] text-slate-500">
          PLAN = Target × tỷ lệ phễu. ACTUAL: Leads theo ngày tạo hồ sơ, R1 là số Passed, LU là số hẹn R2, SU là số đã phỏng vấn R2, R2 là số Passed R2, OB là số Joined.
          {showExtra && ' INC là đã accept, ER là đã join và còn làm, ATT là đã join rồi nghỉ (theo ngày OB trong tuần).'}
        </p>
      )}
    </div>
  );
};
