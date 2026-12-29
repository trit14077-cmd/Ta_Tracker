// FFM Week theo tab Fulfillment (Tuần) của Dashboard Apps Script: từng tuần hoặc nhiều tuần cạnh nhau, có khung nhận xét và popup từng kho.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildBoard, positionLines, series, siteReview, weekNo, weekWindow, type BoardRow, type PositionLine, type WeekWindow } from '../../../shared/ffmReview.ts';
import { regionEn } from '../../../shared/ffmSummary.ts';
import { totalNeeds } from '../../../shared/targetSplit.ts';
import type { FfmPosition } from '../../../shared/ffm.ts';
import { BTN, rowAction, SEG, segBtn } from './ui.tsx';
import { Drawer } from './overlay.tsx';
import { BoardCard, DeltaTd, fmtN, GapTd, Legend, NumTd, Pct, PctTd, ROW_BG, StatusPill, TD, TH, weekTitle } from './FfmBoardParts.tsx';
import { MultiSectionReview, MultiSummaryReview, SiteReviewBox, WeekSectionReview, WeekSummaryReview } from './FfmReview.tsx';

type Er = Map<number, Record<string, number>> | null;
/** ER cộng từ các dòng vị trí; null khi máy chủ chưa có số. */
const erOf = (er: Er, list: FfmPosition[], w: string): number | null => (er ? list.reduce((s, p) => s + (p.id === undefined ? 0 : er.get(p.id)?.[w] ?? 0), 0) : null);
const sumField = (list: FfmPosition[], w: string, f: 'incoming') => list.reduce((s, p) => s + (Number(p.weeks[w]?.[f]) || 0), 0);

/** Hai ô đầu dòng: tên khối hoặc vùng chỉ ghi ở dòng đầu của nhóm. */
function leads(rows: BoardRow[], top: boolean): { r: BoardRow; a: string; b: string; total: boolean }[] {
  let last = '';
  return rows.map((r) => {
    if (r.kind === 'grand') return { r, a: 'Total Nation Wide', b: '', total: true };
    if (r.kind === 'dept') return { r, a: `Total ${r.dept}`, b: '', total: true };
    if (!top && r.kind === 'region') return { r, a: `Total ${regionEn(r.region)}`, b: '', total: true };
    const group = top ? r.dept : r.region;
    const a = group === last ? '' : top ? r.dept : regionEn(r.region);
    last = group;
    return { r, a, b: top ? `Total ${regionEn(r.region)}` : r.label, total: false };
  });
}
interface TableProps { rows: BoardRow[]; top?: boolean; heads: [string, string]; onSite: (r: BoardRow) => void }
const SiteName: React.FC<{ r: BoardRow; text: string; onSite: (r: BoardRow) => void }> = ({ r, text, onSite }) => (
  r.kind === 'site' ? <button type="button" className="font-semibold text-brand underline-offset-2 hover:underline" onClick={() => onSite(r)}>{text}</button> : <b>{text}</b>
);

/* ---------- Từng tuần ---------- */
const OneTable: React.FC<TableProps & { week: string; back: string[]; er: Er; year: number }> = ({ rows, top = false, heads, onSite, week, back, er, year }) => (
  <div className="overflow-x-auto">
    <table className="w-full border-separate border-spacing-0">
      <thead><tr>
        {heads.map((h) => <th key={h} className={`${TH} text-left`} data-no-i18n>{h}</th>)}
        {[`AP${year}`, 'Request', 'Actual', 'OB', 'ER', 'Churn', 'GAP', 'FFM/AP', 'FFM/RQ'].map((h) => <th key={h} className={`${TH} text-right`} data-no-i18n title={h === 'ER' ? 'OB trong tuần và hiện vẫn Active' : undefined}>{h}</th>)}
        {back.map((w) => <th key={w} className={`${TH} text-right`}><span>so với</span> <span data-no-i18n>W{weekNo(w)}</span></th>)}
      </tr></thead>
      <tbody>
        {leads(rows, top).map(({ r, a, b, total }) => {
          const t = r.byWeek[week];
          return (
            <tr key={r.key} className={ROW_BG[r.kind]}>
              <td className={`${TD} font-bold`} colSpan={total ? 2 : 1} data-no-i18n>{a}</td>
              {!total && <td className={TD} data-no-i18n><SiteName r={r} text={b} onSite={onSite} /></td>}
              <NumTd v={r.ap} /><NumTd v={t.request} /><NumTd v={t.actual} /><NumTd v={t.ob} /><NumTd v={erOf(er, r.list, week)} /><NumTd v={t.attrition} />
              <GapTd v={t.gap} kind={r.kind} /><PctTd v={t.ffmAp} kind={r.kind} /><PctTd v={t.ffmRq} kind={r.kind} />
              {back.map((w) => <DeltaTd key={w} a={t.ffmRq} b={r.byWeek[w].ffmRq} kind={r.kind} />)}
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

/* ---------- Nhiều tuần cạnh nhau ---------- */
const MULTI = ['Request', 'Actual', 'OB', 'Churn', 'FFM/RQ'];
// Cụm 5 ô của một tuần: chỉ vẽ lại khi số hoặc tuần đang chọn đổi.
const WeekCells = React.memo<{ r: BoardRow; w: string; on: boolean }>(({ r, w, on }) => {
  const t = r.byWeek[w];
  const plainRow = r.kind === 'site' || r.kind === 'region';
  const bg = on && plainRow ? 'bg-tint' : '';
  return (
    <>
      <NumTd v={t.request} className={`${bg} ${on ? 'border-l-2 border-l-brand' : ''}`} /><NumTd v={t.actual} className={bg} /><NumTd v={t.ob} className={bg} /><NumTd v={t.attrition} className={bg} />
      <PctTd v={t.ffmRq} kind={r.kind} className={`${bg} ${on ? 'border-r-2 border-r-brand' : ''}`} />
    </>
  );
});
const STICK_A = 'sm:sticky sm:left-0 sm:z-[1] w-[104px] min-w-[104px] max-w-[104px] !whitespace-normal';
const STICK_B = 'sm:sticky sm:left-[104px] sm:z-[1] w-[150px] min-w-[150px] max-w-[150px] !whitespace-normal';
const STICK_AB = 'sm:sticky sm:left-0 sm:z-[1]';
const MultiTable: React.FC<TableProps & { weeks: string[]; week: string; current: string | null; next: string | null; year: number; box: (el: HTMLDivElement | null) => void; onScroll: (el: HTMLDivElement) => void }> = ({ rows, top = false, heads, onSite, weeks, week, current, next, year, box, onScroll }) => (
  <div ref={box} onScroll={(e) => onScroll(e.currentTarget)} className="overflow-x-auto">
    <table className="border-separate border-spacing-0">
      <thead>
        <tr>
          <th rowSpan={2} className={`${TH} ${STICK_A} text-left`} data-no-i18n>{heads[0]}</th><th rowSpan={2} className={`${TH} ${STICK_B} text-left`} data-no-i18n>{heads[1]}</th>
          {weeks.map((w) => (
            <th key={w} data-week={w} colSpan={MULTI.length} className={`${TH} text-center ${w === week ? '!bg-steel' : ''}`}>
              <span data-no-i18n>{weekTitle(year, w)}</span>{w === current ? <span> · hiện tại</span> : w === week ? <span> · đang chọn</span> : w === next ? <span> · kế tiếp</span> : null}
            </th>
          ))}
        </tr>
        <tr>{weeks.map((w) => MULTI.map((h) => <th key={w + h} className={`${TH} text-right ${w === week ? '!bg-steel' : ''}`} data-no-i18n>{h}</th>))}</tr>
      </thead>
      <tbody>
        {leads(rows, top).map(({ r, a, b, total }) => (
          <tr key={r.key} className={ROW_BG[r.kind]}>
            <td className={`${TD} ${total ? STICK_AB : STICK_A} ${ROW_BG[r.kind]} font-bold`} colSpan={total ? 2 : 1} data-no-i18n>{a}</td>
            {!total && <td className={`${TD} ${STICK_B} ${ROW_BG[r.kind]}`} data-no-i18n><SiteName r={r} text={b} onSite={onSite} /></td>}
            {weeks.map((w) => <WeekCells key={w} r={r} w={w} on={w === week} />)}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/* ---------- Popup một kho ---------- */
const POS_HEADS = ['AP', 'Request', 'Actual', 'OB', 'ER', 'Churn', 'GAP', 'FFM/AP', 'FFM/RQ', 'Needs', 'Incoming'];
const PositionTable: React.FC<{ lines: PositionLine[]; total?: BoardRow; week: string; er: Er; showPic: (code: string) => string; onOpen?: (x: PositionLine) => void }> = ({ lines, total, week, er, showPic, onOpen }) => (
  <div className="overflow-x-auto rounded-lg border border-line">
    <table className="w-full border-separate border-spacing-0">
      <thead><tr><th className={`${TH} text-left`}>Vị trí</th>{POS_HEADS.map((h) => <th key={h} className={`${TH} text-right`} data-no-i18n>{h}</th>)}<th className={`${TH} text-left`} data-no-i18n>Status</th><th className={`${TH} text-left`} data-no-i18n>TA</th></tr></thead>
      <tbody>
        {lines.map((x, i) => (
          <tr key={x.p.id ?? i} {...(onOpen ? rowAction(() => onOpen(x)) : {})} className={`bg-white ${onOpen ? 'cursor-pointer hover:bg-ice' : ''}`}>
            <td className={`${TD} min-w-44 !whitespace-normal`} data-no-i18n>{x.p.position}{x.p.rank ? <span className="text-muted"> · {x.p.rank}</span> : null}</td>
            <NumTd v={x.p.ap} /><NumTd v={x.t.request} /><NumTd v={x.t.actual} /><NumTd v={x.t.ob} /><NumTd v={erOf(er, [x.p], week)} /><NumTd v={x.t.attrition} />
            <GapTd v={x.t.gap} kind="site" /><PctTd v={x.t.ffmAp} kind="site" /><PctTd v={x.t.ffmRq} kind="site" />
            <NumTd v={totalNeeds([x.p], Number(week))} /><NumTd v={sumField([x.p], week, 'incoming')} />
            <td className={TD}><StatusPill status={x.status} /></td><td className={TD} data-no-i18n>{x.p.pic ? showPic(x.p.pic) : '-'}</td>
          </tr>
        ))}
        {total && (
          <tr className={ROW_BG.dept}>
            <td className={TD} data-no-i18n>Total</td>
            <NumTd v={total.ap} /><NumTd v={total.byWeek[week].request} /><NumTd v={total.byWeek[week].actual} /><NumTd v={total.byWeek[week].ob} /><NumTd v={erOf(er, total.list, week)} /><NumTd v={total.byWeek[week].attrition} />
            <GapTd v={total.byWeek[week].gap} kind="dept" /><PctTd v={total.byWeek[week].ffmAp} kind="dept" /><PctTd v={total.byWeek[week].ffmRq} kind="dept" />
            <NumTd v={totalNeeds(total.list, Number(week))} /><NumTd v={sumField(total.list, week, 'incoming')} /><td className={TD} /><td className={TD} />
          </tr>
        )}
      </tbody>
    </table>
  </div>
);

const SiteDrawer: React.FC<{ row: BoardRow; year: number; week: string; prev: string | null; win: WeekWindow | null; er: Er; showPic: (code: string) => string; onOpenList?: (f: { site: string; position: string }) => void; onClose: () => void }> = ({ row, year, week, prev, win, er, showPic, onOpenList, onClose }) => {
  const t = row.byWeek[week], v = siteReview(row.list, week);
  const have = positionLines(row.list, week).filter((x) => x.t.actual > 0 || x.t.request > 0);
  const open = onOpenList ? (x: PositionLine) => { onClose(); onOpenList({ site: x.p.site, position: x.p.position }); } : undefined;
  const kpi: [string, React.ReactNode][] = [
    ['AP', fmtN(row.ap)], ['Request', fmtN(t.request)], ['Actual', fmtN(t.actual)], ['OB', fmtN(t.ob)], ['ER', fmtN(erOf(er, row.list, week))], ['Churn', fmtN(t.attrition)],
    ['GAP', <span className={t.gap > 0 ? 'text-bad' : ''}>{fmtN(t.gap)}</span>], ['FFM/AP', <Pct v={t.ffmAp} />], ['FFM/RQ', <Pct v={t.ffmRq} />],
    ['Needs', fmtN(totalNeeds(row.list, Number(week)))], ['Incoming', fmtN(sumField(row.list, week, 'incoming'))],
  ];
  return (
    <Drawer onClose={onClose} width="sm:max-w-5xl" title={row.label} subtitle={<span data-no-i18n>{row.dept} · {regionEn(row.region)} · {weekTitle(year, week)}</span>}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {kpi.map(([k, x]) => <div key={k} className="rounded-lg border border-line px-3 py-2" data-no-i18n><div className="text-xs text-muted">{k}</div><div className="text-lg font-bold tabular-nums">{x}</div></div>)}
          <div className="rounded-lg border border-line px-3 py-2"><div className="text-xs text-muted">Vị trí đang tuyển</div><div className="text-lg font-bold tabular-nums" data-no-i18n>{v.urgent.length || '-'}</div></div>
        </div>
        {win && (
          <section className="space-y-1.5"><h4 className="text-sm font-bold text-brand">Xu hướng kho</h4>
            <div className="overflow-x-auto rounded-lg border border-line"><table className="w-full border-separate border-spacing-0">
              <thead><tr><th className={`${TH} text-left`}>Tuần</th>{['Request', 'Actual', 'OB', 'Churn', 'GAP', 'FFM/AP', 'FFM/RQ'].map((h) => <th key={h} className={`${TH} text-right`} data-no-i18n>{h}</th>)}<th className={`${TH} text-right`}>so với tuần trước</th></tr></thead>
              <tbody>{win.weeks.map((w, i) => { const x = row.byWeek[w]; return (
                <tr key={w} className={w === week ? 'bg-tint' : 'bg-white'}><td className={`${TD} font-semibold`} data-no-i18n>{weekTitle(year, w)}</td>
                  <NumTd v={x.request} /><NumTd v={x.actual} /><NumTd v={x.ob} /><NumTd v={x.attrition} /><GapTd v={x.gap} kind="site" /><PctTd v={x.ffmAp} kind="site" /><PctTd v={x.ffmRq} kind="site" />
                  <DeltaTd a={x.ffmRq} b={i ? series(row, win.weeks, 'ffmRq')[i - 1] : null} kind="site" /></tr>); })}</tbody>
            </table></div>
          </section>
        )}
        <SiteReviewBox row={row} week={week} prev={prev} win={win} year={year} er={erOf(er, row.list, week)} />
        {v.closed.length > 0 && (
          <div className="rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn"><b>Kiểm tra Status:</b> <span>Status Closed nhưng vẫn còn GAP:</span> <span data-no-i18n>{v.closed.map((x) => `${x.p.position} (${fmtN(x.t.gap)})`).join(', ')}</span></div>
        )}
        {open && have.length > 0 && <p className="text-xs text-muted">Bấm một dòng để mở danh sách ứng viên của kho và vị trí đó.</p>}
        {v.urgent.length > 0 && <section className="space-y-1.5"><h4 className="text-sm font-bold text-brand">Vị trí đang tuyển</h4><PositionTable lines={v.urgent} week={week} er={er} showPic={showPic} onOpen={open} /></section>}
        {have.length > 0 && <section className="space-y-1.5"><h4 className="text-sm font-bold text-brand">Vị trí hiện có</h4><PositionTable lines={have} total={row} week={week} er={er} showPic={showPic} onOpen={open} /></section>}
      </div>
    </Drawer>
  );
};

/* ---------- Cả tab ---------- */
export const FfmWeekBoard: React.FC<{
  /** Đã sắp theo thứ tự hiện. */
  positions: FfmPosition[]; year: number; week: string; weeks: string[]; current: string | null;
  er: Er; showPic: (code: string) => string; onWeek: (w: string) => void; onOpenList?: (f: { site: string; position: string }) => void;
}> = ({ positions, year, week, weeks, current, er, showPic, onWeek, onOpenList }) => {
  const [multi, setMulti] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const board = useMemo(() => buildBoard(positions, weeks), [positions, weeks]);
  const at = weeks.indexOf(week), prev = weeks[at - 1] ?? null;
  const win = useMemo(() => weekWindow(weeks, week, current), [weeks, week, current]);
  const onSite = useCallback((r: BoardRow) => setOpenKey(r.key), []);
  const open = openKey ? board.sections.flatMap((s) => s.rows).find((r) => r.key === openKey) : undefined;

  // Các bảng nhiều tuần cuộn ngang cùng nhau; đổi tuần thì cuộn tới tuần đầu của cụm.
  const boxes = useRef(new Map<string, HTMLDivElement>());
  const box = (k: string) => (el: HTMLDivElement | null) => { if (el) boxes.current.set(k, el); else boxes.current.delete(k); };
  const sync = (from: HTMLDivElement) => { for (const el of boxes.current.values()) if (el !== from && Math.abs(el.scrollLeft - from.scrollLeft) > 1) el.scrollLeft = from.scrollLeft; };
  useEffect(() => {
    if (!multi) return;
    for (const el of boxes.current.values()) {
      const th = el.querySelector<HTMLElement>(`[data-week="${win.weeks[0]}"]`);
      const lead = window.matchMedia('(min-width: 640px)').matches ? 254 : 0;
      if (th) el.scrollLeft = th.offsetLeft - lead;
    }
  }, [multi, win]);

  if (!board.nation) return <div className="text-xs text-slate-500">Không có dòng nào khớp bộ lọc.</div>;
  const table = (k: string, rows: BoardRow[], heads: [string, string], top = false) => (multi
    ? <MultiTable rows={rows} top={top} heads={heads} onSite={onSite} weeks={weeks} week={week} current={current} next={weeks[at + 1] ?? null} year={year} box={box(k)} onScroll={sync} />
    : <OneTable rows={rows} top={top} heads={heads} onSite={onSite} week={week} back={weeks.slice(Math.max(0, at - 2), at).reverse()} er={er} year={year} />);
  // Khung nhận xét cao bằng bảng bên trái, dài hơn thì cuộn bên trong.
  const pair = (k: string, title: string, body: React.ReactNode, note: React.ReactNode) => (
    <div key={k} className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
      <BoardCard title={title}>{body}</BoardCard>
      <aside className="relative xl:min-h-72"><div className="max-h-96 overflow-y-auto rounded-xl border border-line bg-white xl:absolute xl:inset-0 xl:max-h-none">{note}</div></aside>
    </div>
  );
  const name = weekTitle(year, week);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className={SEG}>
          <button type="button" aria-pressed={!multi} className={segBtn(!multi)} onClick={() => setMulti(false)}>Từng tuần</button>
          <button type="button" aria-pressed={multi} className={segBtn(multi)} onClick={() => setMulti(true)}>Nhiều tuần cạnh nhau</button>
        </div>
        <button type="button" className={BTN.outline} disabled={at <= 0} onClick={() => onWeek(weeks[at - 1])}><span data-no-i18n>◀</span> <span>Tuần trước</span></button>
        <b className="text-sm text-brand" data-no-i18n>{name}</b>
        <button type="button" className={BTN.outline} disabled={at >= weeks.length - 1} onClick={() => onWeek(weeks[at + 1])}><span>Tuần sau</span> <span data-no-i18n>▶</span></button>
        <button type="button" className={BTN.outline} disabled={current === null || current === week} onClick={() => current !== null && onWeek(current)}>Tuần hiện tại</button>
        <Legend />
        <span className="text-xs text-muted">Bấm vào tên DC để xem từng vị trí.</span>
      </div>
      {multi && <p className="text-xs text-muted">Mặc định 2 tuần trước, tuần đang chọn và 1 tuần kế tiếp. Kéo ngang bảng hoặc bấm ◀ ▶ để xem các tuần khác.</p>}
      {pair('top', `FULFILLMENT UPDATE_WoW · ${name}`, table('top', board.top, ['Dept', 'Region'], true),
        multi ? <MultiSummaryReview board={board} year={year} win={win} sel={week} current={current} /> : <WeekSummaryReview board={board} year={year} week={week} prev={prev} />)}
      {board.sections.map((s) => pair(s.dept, `${s.dept.toUpperCase()} · ${name}`, table(s.dept, s.rows, ['Region', s.dept === 'Head Office' ? 'Unit' : 'DC']),
        multi ? <MultiSectionReview section={s} year={year} win={win} sel={week} current={current} /> : <WeekSectionReview section={s} year={year} week={week} prev={prev} />))}
      {open && <SiteDrawer row={open} year={year} week={week} prev={prev} win={multi ? win : null} er={er} showPic={showPic} onOpenList={onOpenList} onClose={() => setOpenKey(null)} />}
    </div>
  );
};
