// Khung nhận xét tự động cạnh bảng FFM Week (một tuần, nhiều tuần và trong popup kho).
import React from 'react';
import {
  diffPct, drift, isLow, isStuck, openGaps, series, siteReview, urgentLines, watchList, weekNo, weekReview,
  type Board, type BoardRow, type BoardSection, type PositionLine, type WeekWindow,
} from '../../../shared/ffmReview.ts';
import { regionEn } from '../../../shared/ffmSummary.ts';
import { BandPill, BAND_TEXT, Delta, fmtN, fmtP, Pct, signed, StatusPill, weekTitle } from './FfmBoardParts.tsx';

const N: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => <span data-no-i18n className={className}>{children}</span>;
const Line: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => <div className={`mt-0.5 text-xs leading-5 ${className}`}>{children}</div>;
const Head: React.FC<{ title: React.ReactNode; sub: React.ReactNode }> = ({ title, sub }) => (
  <div className="sticky top-0 z-10 border-b border-line bg-white px-3 py-2"><div className="text-sm font-bold text-brand">{title}</div><div className="text-xs text-muted">{sub}</div></div>
);
const Block: React.FC<{ name: React.ReactNode; right?: React.ReactNode; tint?: boolean; children?: React.ReactNode }> = ({ name, right, tint, children }) => (
  <div className={`border-b border-line px-3 py-2 ${tint ? 'bg-tint' : ''}`}>
    <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm"><b>{name}</b><span className="flex items-center gap-1.5 text-xs">{right}</span></div>
    {children}
  </div>
);
const RegionBar: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="border-b border-line bg-slate-100 px-3 py-1.5 text-xs">{children}</div>;
const join = (items: React.ReactNode[], by = ' · ') => items.map((x, i) => <React.Fragment key={i}>{i > 0 && <N>{by}</N>}{x}</React.Fragment>);
const two = (n: number) => (Number.isInteger(n) ? String(n).padStart(2, '0') : fmtN(n));
const Ratio: React.FC<{ r: BoardRow; w: string }> = ({ r, w }) => <N>{fmtN(r.byWeek[w].actual)} Actual / {fmtN(r.byWeek[w].request)} Request</N>;
const Gap: React.FC<{ n: number }> = ({ n }) => <N>GAP <b className={n > 0 ? 'text-bad' : ''}>{fmtN(n)}</b></N>;
const Urgent: React.FC<{ list: PositionLine[] }> = ({ list }) => (
  <Line><N>Critical / Urgent: </N>{join(list.map((x) => <N>{x.p.position} <StatusPill status={x.status} /></N>), ', ')}</Line>
);
const Score: React.FC<{ r: BoardRow; w: string; prev: string | null }> = ({ r, w, prev }) => {
  const v = r.byWeek[w].ffmRq;
  if (v === null) return <span className="text-muted">Chưa có Request</span>;
  return <><Pct v={v} /><BandPill v={v} /><Delta d={prev === null ? null : diffPct(v, r.byWeek[prev]?.ffmRq)} /></>;
};

/* ---------- Một tuần ---------- */
export const WeekSummaryReview: React.FC<{ board: Board; year: number; week: string; prev: string | null }> = ({ board, year, week, prev }) => {
  const v = weekReview(board, week, prev), n = board.nation;
  return (
    <>
      <Head title="Nhận xét tổng quát" sub={<N>{weekTitle(year, week)}</N>} />
      {v.versus && prev !== null ? (
        <Block tint name={<><span>So với</span> <N>W{weekNo(prev)}</N></>} right={<><span>DC từ 95% trở xuống:</span> <N><b>{v.versus.below}</b> (W{weekNo(prev)}: {v.versus.belowBefore})</N></>}>
          {v.versus.fell.length > 0 && <Line><b className="text-bad">Rơi xuống từ 95% trở xuống:</b> <N>{v.versus.fell.join(', ')}</N></Line>}
          {v.versus.rose.length > 0 && <Line><b className="text-good">Vượt lên trên 95%:</b> <N>{v.versus.rose.join(', ')}</N></Line>}
          {v.versus.moves.length > 0 && <Line><span>Biến động lớn nhất:</span> {join(v.versus.moves.map((m) => <N>{m.name} <Delta d={m.value} /></N>))}</Line>}
          {!v.versus.fell.length && !v.versus.rose.length && <Line className="text-muted">Không DC nào đổi nhóm so với tuần trước.</Line>}
        </Block>
      ) : <RegionBar>Tuần đầu trong bảng, chưa có tuần trước để so sánh.</RegionBar>}
      {v.depts.map((d) => {
        const t = d.row.byWeek[week];
        return (
          <Block key={d.row.dept} name={<N>{d.row.dept}</N>} right={<Score r={d.row} w={week} prev={prev} />}>
            <Line><Ratio r={d.row} w={week} />{t.gap > 0 && <><N> · </N><Gap n={t.gap} /></>}<N> · Critical / Urgent <b className={d.urgent ? 'text-bad' : 'text-good'}>{d.urgent}</b></N></Line>
            {d.regions.length > 0 && <Line>{join(d.regions.map((r) => <N>{regionEn(r.region)} <Pct v={r.byWeek[week].ffmRq} /></N>))}</Line>}
            {d.low.length > 0
              ? <Line><N>{d.low.length}/{d.count}</N> <span>DC từ 95% trở xuống:</span> <N className="font-bold text-bad">{d.low.join(', ')}</N></Line>
              : d.count > 0 && <Line className="text-good">Tất cả DC đều trên 95%.</Line>}
          </Block>
        );
      })}
      {n && (
        <Block tint name={<N>Nation Wide</N>} right={<Score r={n} w={week} prev={prev} />}>
          <Line><Ratio r={n} w={week} /><N> · </N><Gap n={n.byWeek[week].gap} /></Line>
          {v.lowDepts.length > 0
            ? <Line><span>Dept từ 95% trở xuống:</span> <N className="font-bold text-bad">{v.lowDepts.join(', ')}</N></Line>
            : <Line className="text-good">Tất cả Dept đều trên 95%.</Line>}
          <Line><span>DC từ 95% trở xuống:</span> <N><b>{v.below}/{v.count}</b></N>{v.under90 > 0 && <><N> · </N><span>dưới 90%:</span> <N className="font-bold text-bad">{v.under90}</N></>}</Line>
          {v.topGaps.length > 0 && <Line><span>GAP lớn nhất:</span> {join(v.topGaps.map((g) => <N>{g.name} <b className="text-bad">{fmtN(g.value)}</b></N>))}</Line>}
          <Line><span>Vị trí Critical / Urgent:</span> <N className={`font-bold ${v.urgent ? 'text-bad' : 'text-good'}`}>{v.urgent}</N></Line>
        </Block>
      )}
    </>
  );
};

export const WeekSectionReview: React.FC<{ section: BoardSection; year: number; week: string; prev: string | null }> = ({ section: s, year, week, prev }) => {
  const t = s.total.byWeek[week];
  return (
    <>
      <Head title={<N>{s.dept}</N>} sub={<N>{weekTitle(year, week)}</N>} />
      <Block tint name={<><span>Tổng</span> <N>{s.dept}</N></>} right={<Score r={s.total} w={week} prev={prev} />}>
        <Line><Ratio r={s.total} w={week} /><N> · </N><Gap n={t.gap} /><N> · OB {fmtN(t.ob)} · Churn {fmtN(t.attrition)}</N></Line>
      </Block>
      {s.rows.map((r) => {
        const x = r.byWeek[week];
        if (r.kind === 'region') return <RegionBar key={r.key}><N><b>{regionEn(r.region)}</b> · <Pct v={x.ffmRq} /> · </N><Ratio r={r} w={week} /></RegionBar>;
        if (r.kind !== 'site') return null;
        const gaps = x.gap > 0 ? openGaps(r.list, week) : [], urgent = urgentLines(r.list, week);
        return (
          <Block key={r.key} name={<N>{r.label}</N>} right={<Score r={r} w={week} prev={prev} />}>
            {x.request > 0 && <Line><Ratio r={r} w={week} />{x.gap > 0 && <><N> · </N><Gap n={x.gap} /></>}</Line>}
            {gaps.length > 0 && <Line className="italic text-bad"><N>GAP: {gaps.map((g) => `${two(g.gap)} ${g.position}`).join(', ')}</N></Line>}
            {urgent.length > 0 && <Urgent list={urgent} />}
          </Block>
        );
      })}
    </>
  );
};

/* ---------- Nhiều tuần ---------- */
const Trend: React.FC<{ r: BoardRow; win: WeekWindow; sel: string }> = ({ r, win, sel }) => (
  <>{join(win.weeks.map((w) => <N className={`${win.past.includes(w) ? '' : 'opacity-60'} ${w === sel ? 'underline underline-offset-2' : ''}`}><Pct v={r.byWeek[w].ffmRq} /></N>), ' → ')}</>
);
const Numbers: React.FC<{ r: BoardRow; win: WeekWindow; k: 'request' | 'actual' }> = ({ r, win, k }) => {
  const d = drift(r, win, k);
  return <N>{k === 'actual' ? 'Actual' : 'Request'} {series(r, win.weeks, k).map((v) => fmtN(v)).join(' → ')}{d ? <b className={d > 0 ? 'text-good' : 'text-bad'}> ({signed(d)})</b> : null}</N>;
};
const Gaps: React.FC<{ r: BoardRow; win: WeekWindow }> = ({ r, win }) => <N>GAP {win.weeks.map((w) => (r.byWeek[w].request > 0 ? fmtN(r.byWeek[w].gap) : '-')).join(' → ')}</N>;
const Drift: React.FC<{ r: BoardRow; win: WeekWindow }> = ({ r, win }) => {
  const d = drift(r, win, 'ffmRq');
  return d === null ? null : d === 0 ? <span className="text-muted">đi ngang</span> : <Delta d={d} />;
};
const plain = (r: BoardRow, win: WeekWindow) => series(r, win.weeks, 'ffmRq').map((v) => fmtP(v)).join('→');
const WinHead: React.FC<{ title: React.ReactNode; year: number; win: WeekWindow; current: string | null }> = ({ title, year, win, current }) => (
  <Head title={<>{title} <N>· {win.weeks.length}</N> <span>tuần</span></>} sub={(
    <>{join(win.weeks.map((w) => <><N>{weekTitle(year, w)}</N>{w === current ? <span> · hiện tại</span> : current !== null && Number(w) > Number(current) ? <span> · dự kiến</span> : null}</>), ' → ')}<N> · </N><span>so với</span> <N>W{weekNo(win.past[0])}</N></>
  )} />
);

interface MultiProps { year: number; win: WeekWindow; sel: string; current: string | null }
export const MultiSummaryReview: React.FC<MultiProps & { board: Board }> = ({ board, year, win, sel, current }) => {
  const n = board.nation, v = watchList(board, win), last = win.past[win.past.length - 1];
  const list = (cls: string, title: React.ReactNode, rows: BoardRow[], text: (r: BoardRow) => string) => rows.length > 0 && (
    <Line><b className={cls}>{title}</b> <N>{rows.slice(0, 6).map(text).join(', ')}{rows.length > 6 ? ' …' : ''}</N></Line>
  );
  const named = (r: BoardRow) => `${r.label} ${plain(r, win)}`;
  const count = <> <N>{win.past.length}</N> <span>tuần</span><N>:</N></>;
  return (
    <>
      <WinHead title="Nhận xét" year={year} win={win} current={current} />
      {n && (
        <Block tint name={<N>Nation Wide</N>} right={<Drift r={n} win={win} />}>
          <Line><N>FFM/RQ: </N><Trend r={n} win={win} sel={sel} /></Line><Line><Numbers r={n} win={win} k="actual" /></Line><Line><Numbers r={n} win={win} k="request" /></Line>
        </Block>
      )}
      {board.sections.map((s) => {
        const all = n?.byWeek[last].gap ?? 0, own = s.total.byWeek[last].gap;
        return (
          <Block key={s.dept} name={<N>{s.dept}</N>} right={<Drift r={s.total} win={win} />}>
            <Line><N>FFM/RQ: </N><Trend r={s.total} win={win} sel={sel} /></Line>
            <Line><Numbers r={s.total} win={win} k="actual" /><N> · </N><Gaps r={s.total} win={win} />{all > 0 && own > 0 && <span className="text-muted"> <N>({Math.round((own / all) * 100)}%</N> <span>tổng GAP</span><N>)</N></span>}</Line>
            <Line><N>{s.rows.filter((r) => r.kind === 'region').map((r) => `${regionEn(r.region)} ${plain(r, win)}`).join(' · ')}</N></Line>
          </Block>
        );
      })}
      <Block tint name="Điểm cần chú ý">
        {list('text-bad', <><span>Dưới 90% suốt</span>{count}</>, v.low, named)}
        {list('text-bad', 'Actual đứng yên, chưa vượt 95%:', v.stuck, (r) => `${r.label} ${fmtN(r.byWeek[last].actual)}/${fmtN(r.byWeek[last].request)}`)}
        {list('text-bad', <><span>Giảm từ</span> <N>W{weekNo(win.past[0])} (≥5%):</N></>, v.down, named)}
        {list('text-good', <><span>Tăng từ</span> <N>W{weekNo(win.past[0])} (≥5%):</N></>, v.up, named)}
        {v.next && (
          <Line><b><N>W{weekNo(v.next.week)}</N> <span>dự kiến:</span></b> <N>Nation <Pct v={v.next.ffm} /> <Delta d={v.next.diff} /> · Actual {signed(v.next.actual)}</N>
            {v.next.drop && <><N> · </N><span>giảm nhiều nhất ở</span> <N>{v.next.drop.name} ({signed(v.next.drop.value)})</N></>}</Line>
        )}
        {!v.low.length && !v.stuck.length && !v.down.length && !v.up.length && !v.next && <Line className="text-good">Không có DC nào lệch đáng kể trong cụm tuần.</Line>}
      </Block>
    </>
  );
};

export const MultiSectionReview: React.FC<MultiProps & { section: BoardSection }> = ({ section: s, year, win, sel, current }) => (
  <>
    <WinHead title={<N>{s.dept}</N>} year={year} win={win} current={current} />
    <Block tint name={<><span>Tổng</span> <N>{s.dept}</N></>} right={<Drift r={s.total} win={win} />}>
      <Line><N>FFM/RQ: </N><Trend r={s.total} win={win} sel={sel} /></Line><Line><Numbers r={s.total} win={win} k="actual" /><N> · </N><Gaps r={s.total} win={win} /></Line>
    </Block>
    {s.rows.map((r) => {
      if (r.kind === 'region') return <RegionBar key={r.key}><N><b>{regionEn(r.region)}</b> · </N><Trend r={r} win={win} sel={sel} /> <Drift r={r} win={win} /></RegionBar>;
      if (r.kind !== 'site') return null;
      const has = win.weeks.some((w) => r.byWeek[w].request > 0);
      return (
        <Block key={r.key} name={<N>{r.label}</N>} right={has ? <Drift r={r} win={win} /> : <span className="text-muted">Chưa có Request</span>}>
          {has && <><Line><Trend r={r} win={win} sel={sel} /></Line><Line><Numbers r={r} win={win} k="actual" />
            {isStuck(r, win) && <><N> · </N><span className="text-bad">Actual đứng yên</span></>}
            {isLow(r, win) && <><N> · </N><span className="text-bad">dưới 90% suốt</span> <N className="text-bad">{win.past.length}</N> <span className="text-bad">tuần</span></>}
          </Line></>}
        </Block>
      );
    })}
  </>
);

/* ---------- Trong popup một kho ---------- */
export const SiteReviewBox: React.FC<{ row: BoardRow; week: string; prev: string | null; win: WeekWindow | null; year: number; er: number | null }> = ({ row, week, prev, win, year, er }) => {
  const v = siteReview(row.list, week), t = row.byWeek[week];
  const detail = row.list.some((p) => p.position);
  return (
    <div className="rounded-lg border border-line">
      <Block tint name="Tổng quan kho" right={<Score r={row} w={week} prev={prev} />}>
        <Line><Ratio r={row} w={week} /><N> · </N><Gap n={t.gap} /><N> · OB {fmtN(t.ob)} · ER {fmtN(er)} · Churn {fmtN(t.attrition)}</N></Line>
      </Block>
      {win && detail && (
        <Block name="Vị trí thiếu từng tuần">
          {win.weeks.map((w) => {
            const g = openGaps(row.list, w);
            return <Line key={w}><N><b>{weekTitle(year, w)}: </b></N>{g.length ? <N>{g.map((x) => `${two(x.gap)} ${x.position}`).join(' · ')}</N> : <span className="text-good">Không thiếu vị trí</span>}</Line>;
          })}
        </Block>
      )}
      <div className="px-3 py-2">
        {!detail ? <Line className="text-muted">Kho này chỉ có số tổng, chưa có số theo từng vị trí.</Line> : (
          <>
            {v.short.length > 0 && <Line><b>Đang thiếu:</b> {join(v.short.map((g) => <N><span className="font-semibold text-bad">{two(g.gap)}</span> {g.position}</N>))}</Line>}
            {v.low.length > 0 && <Line><b>Vị trí dưới 90% Request:</b> {join(v.low.map((x) => <N>{x.p.position} <b className={BAND_TEXT.bad}>{fmtP(x.t.ffmRq)}</b> ({fmtN(x.t.actual)}/{fmtN(x.t.request)})</N>))}</Line>}
            {v.urgent.length > 0 && <Urgent list={v.urgent} />}
            {v.over.length > 0 && <Line><b>Vượt Request:</b> {join(v.over.map((x) => <N>{x.p.position} <b className="text-good">+{fmtN(x.t.actual - x.t.request)}</b></N>))}</Line>}
            {v.clear && <Line className="text-good">Không có cảnh báo: các vị trí đều đạt Request.</Line>}
          </>
        )}
      </div>
    </div>
  );
};
