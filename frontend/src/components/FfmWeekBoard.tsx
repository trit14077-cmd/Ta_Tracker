// FFM Week theo tab Fulfillment (Tuần) của Dashboard Apps Script: từng tuần hoặc nhiều tuần cạnh nhau, có khung nhận xét và ngăn chi tiết.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { buildBoard, padWeeks, positionLines, siteReview, weekNo, weekWindow, type BoardRow, type PositionLine, type WeekWindow } from '../../../shared/ffmReview.ts';
import { regionEn } from '../../../shared/ffmSummary.ts';
import { buildTree, findNode, type TreeNode } from '../../../shared/ffmTree.ts';
import { totalNeeds } from '../../../shared/targetSplit.ts';
import type { FfmPosition } from '../../../shared/ffm.ts';
import { BTN, SEG, segBtn } from './ui.tsx';
import { Drawer } from './overlay.tsx';
import { DeltaTd, fmtN, GapTd, Legend, NumTd, ON, Pct, PctTd, SPLIT, TD, TH, weekTitle } from './FfmBoardParts.tsx';
import { DrawerSection, erOf, KidTable, Kpis, PositionTable, sumField, TrendBars, type Er } from './FfmDrawerParts.tsx';
import { FfmTreeTable, FoldSwitch, useFolds } from './FfmTreeTable.tsx';
import { MultiSectionReview, MultiSummaryReview, SiteReviewBox, WeekSectionReview, WeekSummaryReview } from './FfmReview.tsx';

const nameOf = (r: BoardRow) => (r.kind === 'grand' ? 'Total Nation Wide' : r.kind === 'dept' ? r.dept : r.kind === 'region' ? regionEn(r.region) : r.label);
const MULTI = ['Request', 'Actual', 'OB', 'Churn', 'FFM/RQ'];
/** Cụm 5 ô của một tuần: chỉ vẽ lại khi số hoặc tuần đang chọn đổi. */
const WeekCells = React.memo<{ r: BoardRow; w: string; on: boolean }>(({ r, w, on }) => {
  const t = r.byWeek[w], bg = on ? ON : '';
  return <><NumTd v={t.request} className={`${SPLIT} ${bg}`} /><NumTd v={t.actual} className={bg} /><NumTd v={t.ob} className={bg} /><NumTd v={t.attrition} className={bg} /><PctTd v={t.ffmRq} className={bg} /></>;
});

/* ---------- Ngăn chi tiết của một dòng ---------- */
const RowDrawer: React.FC<{
  node: TreeNode<BoardRow>; year: number; week: string; weeks: string[]; prev: string | null; win: WeekWindow | null; er: Er; showPic: (code: string) => string;
  onOpenList?: (f: { site: string; position: string }) => void; onKid: (id: string) => void; onClose: () => void;
}> = ({ node, year, week, weeks, prev, win, er, showPic, onOpenList, onKid, onClose }) => {
  const row = node.row, site = row.kind === 'site', t = row.byWeek[week], v = siteReview(row.list, week);
  const have = positionLines(row.list, week).filter((x) => x.t.actual > 0 || x.t.request > 0);
  const open = onOpenList ? (x: PositionLine) => { onClose(); onOpenList({ site: x.p.site, position: x.p.position }); } : undefined;
  const at = weeks.indexOf(week);
  const span = win ? win.weeks : weeks.slice(Math.max(0, at - 7), at + 1);
  const n = (s: string) => <span data-no-i18n>{s}</span>;
  return (
    <Drawer onClose={onClose} width="sm:max-w-5xl" title={<span data-no-i18n>{nameOf(row)}</span>} subtitle={<span data-no-i18n>{[site || row.kind === 'region' ? row.dept : '', site ? regionEn(row.region) : '', weekTitle(year, week)].filter(Boolean).join(' · ')}</span>}>
      <div className="space-y-5">
        <Kpis items={[
          [n('FFM/RQ'), <Pct v={t.ffmRq} />], [n('FFM/AP'), <Pct v={t.ffmAp} />], [n('AP'), fmtN(row.ap)], [n('Request'), fmtN(t.request)], [n('Actual'), fmtN(t.actual)],
          [n('GAP'), <span className={t.gap > 0 ? 'text-bad' : ''}>{fmtN(t.gap)}</span>], [n('OB'), fmtN(t.ob)], [n('ER'), fmtN(erOf(er, row.list, week))], [n('Churn'), fmtN(t.attrition)],
          [n('Needs'), fmtN(totalNeeds(row.list, Number(week)))], [n('Incoming'), fmtN(sumField(row.list, week, 'incoming'))], ['Vị trí đang tuyển', v.urgent.length || '-'],
        ]} />
        <DrawerSection title="FFM/RQ theo tuần"><TrendBars items={span.map((w) => ({ key: w, label: n(`W${weekNo(w)}`), v: row.byWeek[w].ffmRq, on: w === week }))} /></DrawerSection>
        {!site && node.kids.length > 0 && (
          <DrawerSection title={row.kind === 'region' ? 'Các DC trong vùng' : row.kind === 'dept' ? 'Theo Region' : 'Theo Dept'}>
            <KidTable onOpen={onKid} items={node.kids.map((k) => { const x = k.row.byWeek[week]; return { id: k.id, name: nameOf(k.row), request: x.request, actual: x.actual, ffmRq: x.ffmRq }; })} />
          </DrawerSection>
        )}
        {site && <SiteReviewBox row={row} week={week} prev={prev} win={win} year={year} er={erOf(er, row.list, week)} />}
        {site && v.closed.length > 0 && (
          <div className="rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn"><b>Kiểm tra Status:</b> <span>Status Closed nhưng vẫn còn GAP:</span> <span data-no-i18n>{v.closed.map((x) => `${x.p.position} (${fmtN(x.t.gap)})`).join(', ')}</span></div>
        )}
        {site && open && have.length > 0 && <p className="text-xs text-muted">Bấm một dòng để mở danh sách ứng viên của kho và vị trí đó.</p>}
        {site && v.urgent.length > 0 && <DrawerSection title="Vị trí đang tuyển"><PositionTable lines={v.urgent} week={week} er={er} showPic={showPic} onOpen={open} /></DrawerSection>}
        {site && have.length > 0 && <DrawerSection title="Vị trí hiện có"><PositionTable lines={have} total={row} week={week} er={er} showPic={showPic} onOpen={open} /></DrawerSection>}
        <DrawerSection title="Số từng tuần">
          <div className="overflow-x-auto rounded-lg border border-line"><table className="head-light w-full border-separate border-spacing-0">
            <thead><tr><th className={`${TH} text-left`}>Tuần</th>{['Request', 'Actual', 'OB', 'Churn', 'GAP', 'FFM/AP', 'FFM/RQ'].map((h) => <th key={h} className={`${TH} text-right`} data-no-i18n>{h}</th>)}<th className={`${TH} text-right`}>so với tuần trước</th></tr></thead>
            <tbody>{[...span].reverse().map((w) => { const x = row.byWeek[w], before = weeks[weeks.indexOf(w) - 1]; return (
              <tr key={w} className={w === week ? 'bg-tint' : 'bg-white'}><td className={`${TD} font-semibold`} data-no-i18n>{weekTitle(year, w)}</td>
                <NumTd v={x.request} /><NumTd v={x.actual} /><NumTd v={x.ob} /><NumTd v={x.attrition} /><GapTd v={x.gap} /><PctTd v={x.ffmAp} /><PctTd v={x.ffmRq} />
                <DeltaTd a={x.ffmRq} b={before === undefined ? null : row.byWeek[before].ffmRq} /></tr>); })}</tbody>
          </table></div>
        </DrawerSection>
      </div>
    </Drawer>
  );
};

/* ---------- Cả tab ---------- */
/** Bề rộng cột số khi xem một tuần: vừa đủ đọc, phần dư nhường cho khung nhận xét. */
const ONE_W = '2xl:min-w-14 min-[112rem]:min-w-20';

export const FfmWeekBoard: React.FC<{
  /** Đã sắp theo thứ tự hiện. */
  positions: FfmPosition[]; year: number; week: string; weeks: string[]; current: string | null;
  er: Er; showPic: (code: string) => string; onWeek: (w: string) => void; onOpenList?: (f: { site: string; position: string }) => void;
  /** Đang toàn màn hình: tự ẩn khung nhận xét để bảng rộng hết cỡ. */
  full: boolean;
}> = ({ positions, year, week, weeks, current, er, showPic, onWeek, onOpenList, full }) => {
  const [multi, setMulti] = useState(false);
  // Mặc định chỉ hiện cụm 4 tuần đang xem để vừa một màn hình; bấm Tất cả tuần thì trải hết và kéo ngang.
  const [wide, setWide] = useState(false);
  const [note, setNote] = useState(!full);
  useEffect(() => setNote(!full), [full]);
  const [about, setAbout] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const folds = useFolds();
  // Các cột của bảng nhiều tuần: luôn đủ 4 tuần, kể cả tuần chưa có số.
  const allCols = useMemo(() => padWeeks(weeks), [weeks]);
  const board = useMemo(() => buildBoard(positions, allCols), [positions, allCols]);
  const nodes = useMemo(() => buildTree(board.top, board.sections.flatMap((s) => s.rows)), [board]);
  const at = weeks.indexOf(week), prev = weeks[at - 1] ?? null, next = weeks[at + 1] ?? null;
  const win = useMemo(() => weekWindow(allCols, week, current), [allCols, week, current]);
  const open = findNode(nodes, openId);

  // Nhiều tuần: cuộn tới tuần đầu của cụm đang xem, chừa phần cột tên đứng yên.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!multi || !wide || !el) return;
    const th = el.querySelector<HTMLElement>(`[data-week="${win.weeks[0]}"]`), name = el.querySelector<HTMLElement>('th');
    if (th) el.scrollLeft = th.offsetLeft - (name?.offsetWidth ?? 0);
  }, [multi, wide, win]);

  if (!board.nation) return <div className="text-xs text-slate-500">Không có dòng nào khớp bộ lọc.</div>;
  const back = weeks.slice(Math.max(0, at - 2), at).reverse();
  const section = board.sections.find((s) => s.dept === about);
  const cols = wide ? allCols : win.weeks;
  const table = multi ? (
    <FfmTreeTable key="multi" box={box} nodes={nodes} folds={folds} nameOf={nameOf} onOpen={setOpenId}
      groups={cols.map((w) => (
        <th key={w} data-week={w} colSpan={MULTI.length} className={`${TH} ${SPLIT} text-left !text-brand-dark ${w === week ? '!bg-tint' : ''}`}>
          <span data-no-i18n>{weekTitle(year, w)}</span>{w === current ? <span> · hiện tại</span> : w === week ? <span> · đang chọn</span> : w === next ? <span> · kế tiếp</span> : null}
        </th>
      ))}
      heads={cols.map((w) => MULTI.map((h, i) => <th key={w + h} className={`${TH} text-right ${i ? '' : SPLIT} ${w === week ? '!bg-tint' : ''}`} data-no-i18n>{h}</th>))}
      cells={(r) => cols.map((w) => <WeekCells key={w} r={r} w={w} on={w === week} />)} />
  ) : (
    <FfmTreeTable key="one" nodes={nodes} folds={folds} nameOf={nameOf} onOpen={setOpenId}
      heads={<>
        {[`AP${year}`, 'Request', 'Actual', 'OB', 'ER', 'Churn', 'GAP', 'FFM/AP', 'FFM/RQ'].map((h) => <th key={h} className={`${TH} ${ONE_W} text-right`} data-no-i18n title={h === 'ER' ? 'OB trong tuần và hiện vẫn Active' : undefined}>{h}</th>)}
        {back.map((w) => <th key={w} className={`${TH} ${ONE_W} text-right`}><span>so với</span> <span data-no-i18n>W{weekNo(w)}</span></th>)}
      </>}
      cells={(r) => { const t = r.byWeek[week]; return <>
        <NumTd v={r.ap} /><NumTd v={t.request} /><NumTd v={t.actual} /><NumTd v={t.ob} /><NumTd v={erOf(er, r.list, week)} /><NumTd v={t.attrition} />
        <GapTd v={t.gap} /><PctTd v={t.ffmAp} /><PctTd v={t.ffmRq} />{back.map((w) => <DeltaTd key={w} a={t.ffmRq} b={r.byWeek[w].ffmRq} />)}
      </>; }} />
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className={SEG}>
          <button type="button" aria-pressed={!multi} className={segBtn(!multi)} onClick={() => setMulti(false)}>Từng tuần</button>
          <button type="button" aria-pressed={multi} className={segBtn(multi)} onClick={() => setMulti(true)}>Nhiều tuần cạnh nhau</button>
        </div>
        {multi && (
          <div className={SEG}>
            <button type="button" aria-pressed={!wide} className={segBtn(!wide)} onClick={() => setWide(false)}>4 tuần đang xem</button>
            <button type="button" aria-pressed={wide} className={segBtn(wide)} onClick={() => setWide(true)}>Tất cả tuần</button>
          </div>
        )}
        <button type="button" className={BTN.outline} disabled={at <= 0} onClick={() => onWeek(weeks[at - 1])}>Tuần trước</button>
        <b className="text-sm text-brand-dark" data-no-i18n>{weekTitle(year, week)}</b>
        <button type="button" className={BTN.outline} disabled={at >= weeks.length - 1} onClick={() => onWeek(weeks[at + 1])}>Tuần sau</button>
        <button type="button" className={BTN.outline} disabled={current === null || current === week} onClick={() => current !== null && onWeek(current)}>Tuần hiện tại</button>
        <span className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <FoldSwitch folds={folds} />
          <button type="button" className={BTN.outline} aria-pressed={note} onClick={() => setNote(!note)}>{note ? 'Ẩn nhận xét' : 'Hiện nhận xét'}</button>
        </span>
      </div>
      <div className={`grid gap-3 ${note ? 'xl:grid-cols-[minmax(0,max-content)_minmax(300px,1fr)] 2xl:grid-cols-[minmax(0,max-content)_minmax(340px,1fr)]' : 'grid-cols-[minmax(0,max-content)]'}`}>
        {table}
        {note && (
          <aside className="relative xl:min-h-80">
            <div className="flex max-h-[28rem] flex-col overflow-hidden rounded-xl border border-line bg-white xl:absolute xl:inset-0 xl:max-h-none">
              <label className="flex items-center gap-2 border-b border-line px-3 py-2 text-xs text-muted"><span className="shrink-0">Nhận xét cho</span>
                <select value={section ? about : ''} onChange={(e) => setAbout(e.target.value)} className="h-8 min-w-0 flex-1 rounded-md border border-line-strong bg-white px-2 text-sm font-semibold text-ink">
                  <option value="">Toàn quốc</option>{board.sections.map((s) => <option key={s.dept} value={s.dept} data-no-i18n>{s.dept}</option>)}
                </select>
              </label>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {section
                  ? multi ? <MultiSectionReview section={section} year={year} win={win} sel={week} current={current} /> : <WeekSectionReview section={section} year={year} week={week} prev={prev} />
                  : multi ? <MultiSummaryReview board={board} year={year} win={win} sel={week} current={current} /> : <WeekSummaryReview board={board} year={year} week={week} prev={prev} />}
              </div>
            </div>
          </aside>
        )}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1"><Legend /><span className="text-xs text-muted">Bấm tên Dept, Region hoặc DC để xem chi tiết.</span>
        {multi && wide && <span className="text-xs text-muted">Kéo ngang bảng để xem các tuần khác.</span>}</div>
      {open && <RowDrawer key={open.id} node={open} year={year} week={week} weeks={weeks} prev={prev} win={multi ? win : null} er={er} showPic={showPic} onOpenList={onOpenList} onKid={setOpenId} onClose={() => setOpenId(null)} />}
    </div>
  );
};
