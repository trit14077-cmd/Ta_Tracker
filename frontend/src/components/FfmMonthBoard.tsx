// FFM Month theo tab Fulfillment (Tháng) của Dashboard Apps Script: chọn tháng, cột Hiện tại lấy từ tuần hiện tại.
import React, { useEffect, useMemo, useState } from 'react';
import { buildMonthBoard, type MonthRow } from '../../../shared/ffmMonthBoard.ts';
import { monthOfWeek, weekNo } from '../../../shared/ffmReview.ts';
import { regionEn } from '../../../shared/ffmSummary.ts';
import type { FfmChurnRow } from '../../../shared/ffmChurn.ts';
import type { FfmFilter, FfmMonthly, FfmMonthlyDc, FfmPosition } from '../../../shared/ffm.ts';
import { ffmService } from '../services/ffmService.ts';
import { Banner, chipBtn, SEG, segBtn } from './ui.tsx';
import { EditCell, numText } from './FfmCells.tsx';
import { BoardCard, Delta, Legend, NumTd, PctTd, ROW_BG, TD, TH } from './FfmBoardParts.tsx';

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const COLS = ['Request', 'Actual', 'OB', 'Churn', 'FFM/RQ'];
/** Cột Hiện tại, đứng sau các tháng đã chốt. */
const NOW = 0;
const tag = (year: number, m: number) => `${NAMES[m - 1]}'${String(year).slice(-2)}`;

interface Props {
  monthly: FfmMonthly[]; monthlyDc: FfmMonthlyDc[]; positions: FfmPosition[]; year: number; week: string | null; filter: FfmFilter; editable: boolean;
  onEdit: (dept: string, region: string, month: number, field: 'ap' | 'ffm_rq', raw: string) => void;
}
export const FfmMonthBoard: React.FC<Props> = ({ monthly, monthlyDc, positions, year, week, filter, editable, onEdit }) => {
  const now = useMemo(() => (week === null ? { year, month: 12 } : monthOfWeek(year, week)), [year, week]);
  const [churn, setChurn] = useState<{ year: number; rows: FfmChurnRow[]; now: FfmChurnRow[] } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    const own = ffmService.loadChurn(year);
    Promise.all([own, now.year === year ? own : ffmService.loadChurn(now.year)])
      .then(([rows, other]) => { if (alive) setChurn({ year, rows, now: other }); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [year, now.year]);
  const board = useMemo(() => {
    const rows = churn?.year === year ? churn.rows : [];
    return buildMonthBoard({ monthly, monthlyDc, positions, week, filter, nowMonth: now.month, churn: rows, churnNow: now.year === year ? rows : churn?.now ?? [] });
  }, [monthly, monthlyDc, positions, week, filter, now, churn, year]);

  const [byDc, setByDc] = useState(false);
  const all = useMemo(() => [...board.months, ...(week === null ? [] : [NOW])], [board.months, week]);
  // null: 4 cột gần nhất. Bỏ hết thì vẫn giữ lại cột cuối cùng đang chọn.
  const [picked, setPicked] = useState<number[] | null>(null);
  useEffect(() => setPicked(null), [year]);
  const chosen = picked?.filter((m) => all.includes(m)) ?? [];
  const shown = chosen.length ? all.filter((m) => chosen.includes(m)) : all.slice(-4);
  const toggle = (m: number) => { const next = shown.includes(m) ? shown.filter((x) => x !== m) : [...shown, m]; if (next.length) setPicked(next); };
  const isRecent = shown.length === Math.min(4, all.length) && shown.every((m, i) => m === all.slice(-4)[i]);

  if (!board.region.length) return <div className="text-xs text-slate-500">Chưa có số theo tháng.</div>;
  const nowText = <><span>Hiện tại</span> <span data-no-i18n>· {tag(now.year, now.month)} (W{week === null ? '' : weekNo(week)})</span></>;

  const table = (rows: MonthRow[], heads: [string, string], top: boolean) => {
    let last = '';
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0">
          <thead>
            <tr>
              {heads.map((h) => <th key={h} rowSpan={2} className={`${TH} text-left`} data-no-i18n>{h}</th>)}<th rowSpan={2} className={`${TH} text-right`} data-no-i18n>AP{year}</th>
              {shown.map((m) => <th key={m} colSpan={6} className={`${TH} text-center ${m === NOW ? '!bg-steel' : ''}`}>{m === NOW ? nowText : <span data-no-i18n>End {tag(year, m)}</span>}</th>)}
            </tr>
            <tr>{shown.map((m) => [
              ...COLS.map((h) => <th key={m + h} className={`${TH} text-right ${m === NOW ? '!bg-steel' : ''}`} data-no-i18n>{h}</th>),
              <th key={`${m}d`} className={`${TH} text-right ${m === NOW ? '!bg-steel' : ''}`}>so tháng trước</th>,
            ])}</tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const total = r.kind === 'dept' || r.kind === 'grand' || (!top && r.kind === 'region');
              const group = top ? r.dept : r.region;
              const a = r.kind === 'grand' ? 'Total Nation Wide' : r.kind === 'dept' ? `Total ${r.dept}` : total ? `Total ${regionEn(r.region)}` : group === last ? '' : top ? r.dept : regionEn(r.region);
              if (!total) last = group;
              return (
                <tr key={r.key} className={ROW_BG[r.kind]}>
                  <td className={`${TD} font-bold`} colSpan={total ? 2 : 1} data-no-i18n>{a}</td>
                  {!total && <td className={`${TD} font-semibold`} data-no-i18n>{top ? `Total ${regionEn(r.region)}` : r.dc}</td>}
                  {top && r.kind === 'region' && editable && board.months.length > 0
                    ? <EditCell className={`${TD} text-right`} editable display={r.ap} initial={numText(r.ap)} onCommit={(raw) => board.months.forEach((m) => onEdit(r.dept, r.region, m, 'ap', raw))} />
                    : <NumTd v={r.ap} />}
                  {shown.map((m) => {
                    const c = m === NOW ? r.now : r.byMonth[m];
                    const soft = r.kind === 'site' || r.kind === 'region';
                    const bg = m === NOW && soft ? 'bg-tint' : '';
                    return (
                      <React.Fragment key={m}>
                        <NumTd v={c?.request} className={`${bg} ${m === NOW ? 'border-l-2 border-l-brand' : ''}`} /><NumTd v={c?.actual} className={bg} /><NumTd v={c?.flow?.ob} className={bg} /><NumTd v={c?.flow?.churn} className={bg} />
                        <PctTd v={c?.ffmRq ?? null} kind={r.kind} className={bg} />
                        <td className={`${TD} text-right ${bg} ${c?.diff && !soft ? 'bg-white' : ''}`}><Delta d={c?.diff ?? null} empty="-" /></td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className={SEG}>
          <button type="button" aria-pressed={!byDc} className={segBtn(!byDc)} onClick={() => setByDc(false)}>Tổng hợp Dept / Region</button>
          <button type="button" aria-pressed={byDc} className={segBtn(byDc)} onClick={() => setByDc(true)}>Chi tiết DC</button>
        </div>
        <span className="text-xs text-muted">Số chốt cuối tháng.</span><Legend />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {all.map((m) => <button key={m} type="button" aria-pressed={shown.includes(m)} className={chipBtn(shown.includes(m))} onClick={() => toggle(m)}>{m === NOW ? 'Hiện tại' : <span data-no-i18n>{tag(year, m)}</span>}</button>)}
        <button type="button" className={segBtn(shown.length === all.length)} onClick={() => setPicked(all)}>Tất cả</button>
        <button type="button" className={segBtn(isRecent)} onClick={() => setPicked(null)}>4 tháng gần nhất</button>
      </div>
      {failed && <Banner tone="warning">Không tải được OB và Churn theo tháng, hai cột này đang để trống.</Banner>}
      {!byDc ? <BoardCard title="FULFILLMENT UPDATE_MoM">{table(board.region, ['Dept', 'Region'], true)}</BoardCard>
        : [...new Set(board.dc.map((r) => r.dept))].map((d) => (
          <BoardCard key={d} title={d.toUpperCase()}>{table(board.dc.filter((r) => r.dept === d), ['Region', d === 'Head Office' ? 'Unit' : 'DC'], false)}</BoardCard>
        ))}
      {byDc && !monthlyDc.length && <p className="text-xs text-muted">Chưa có số RPV2 theo từng DC. Admin dán lại tab rpv2 (có cả phần theo DC ở nửa dưới) ở mục Nhập từ Sheets.</p>}
    </div>
  );
};
