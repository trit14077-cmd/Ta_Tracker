// FFM Month theo tab Fulfillment (Tháng) của Dashboard Apps Script: chọn tháng, cột Hiện tại lấy từ tuần hiện tại.
import React, { useEffect, useMemo, useState } from 'react';
import { buildMonthBoard, type MonthRow } from '../../../shared/ffmMonthBoard.ts';
import { bandOf, monthOfWeek, positionLines, weekNo, type PositionLine } from '../../../shared/ffmReview.ts';
import { buildTree, findNode, type TreeNode } from '../../../shared/ffmTree.ts';
import { regionEn } from '../../../shared/ffmSummary.ts';
import type { FfmChurnRow } from '../../../shared/ffmChurn.ts';
import type { FfmFilter, FfmMonthly, FfmMonthlyDc, FfmPosition } from '../../../shared/ffm.ts';
import { ffmService } from '../services/ffmService.ts';
import { Banner, chipBtn, segBtn } from './ui.tsx';
import { Drawer } from './overlay.tsx';
import { EditCell, numText } from './FfmCells.tsx';
import { BAND_TEXT, Delta, fmtN, fmtP, GapTd, Legend, NumTd, ON, Pct, PctTd, SPLIT, TD, TH } from './FfmBoardParts.tsx';
import { DrawerSection, KidTable, Kpis, PositionTable, TrendBars, type Er } from './FfmDrawerParts.tsx';
import { FfmTreeTable, FoldSwitch, useFolds } from './FfmTreeTable.tsx';

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const COLS = ['Request', 'Actual', 'OB', 'Churn'];
/** Cột Hiện tại, đứng sau các tháng đã chốt. */
const NOW = 0;
const tag = (year: number, m: number) => `${NAMES[m - 1]}'${String(year).slice(-2)}`;

interface Props {
  monthly: FfmMonthly[]; monthlyDc: FfmMonthlyDc[]; positions: FfmPosition[]; year: number; week: string | null; filter: FfmFilter; editable: boolean;
  onEdit: (dept: string, region: string, month: number, field: 'ap' | 'ffm_rq', raw: string) => void;
  er: Er; showPic: (code: string) => string; onOpenList?: (f: { site: string; position: string }) => void;
  /** Đang toàn màn hình: ẩn dải tóm tắt, chỉ còn bảng. */
  full: boolean;
}
const nameOf = (r: MonthRow) => (r.kind === 'grand' ? 'Total Nation Wide' : r.kind === 'dept' ? r.dept : r.kind === 'region' ? regionEn(r.region) : r.dc);
const cellOf = (r: MonthRow, m: number) => (m === NOW ? r.now : r.byMonth[m]) ?? null;
const gapOf = (c: { request: number | null; actual: number | null } | null) => (!c || c.request === null || c.actual === null ? null : c.request - c.actual);
const no = (s: string) => <span data-no-i18n>{s}</span>;

/* ---------- Ngăn chi tiết của một dòng ---------- */
const RowDrawer: React.FC<{
  node: TreeNode<MonthRow>; year: number; all: number[]; week: string | null; er: Er; showPic: (code: string) => string;
  onOpenList?: (f: { site: string; position: string }) => void; onKid: (id: string) => void; onClose: () => void;
}> = ({ node, year, all, week, er, showPic, onOpenList, onKid, onClose }) => {
  const row = node.row, site = row.kind === 'site', last = all[all.length - 1], c = cellOf(row, last), gap = gapOf(c);
  const when = (m: number) => (m === NOW ? <span>Hiện tại</span> : no(tag(year, m)));
  const lines = site && week !== null ? positionLines(row.list, week).filter((x) => x.t.actual > 0 || x.t.request > 0) : [];
  const open = onOpenList ? (x: PositionLine) => { onClose(); onOpenList({ site: x.p.site, position: x.p.position }); } : undefined;
  return (
    <Drawer onClose={onClose} width="sm:max-w-5xl" title={no(nameOf(row))} subtitle={<>{no([site || row.kind === 'region' ? row.dept : '', site ? regionEn(row.region) : ''].filter(Boolean).map((x) => `${x} · `).join(''))}{when(last)}</>}>
      <div className="space-y-5">
        <Kpis items={[[no('FFM/RQ'), <Pct v={c?.ffmRq ?? null} />], [no('Request'), fmtN(c?.request)], [no('Actual'), fmtN(c?.actual)], [no('GAP'), <span className={gap && gap > 0 ? 'text-bad' : ''}>{fmtN(gap)}</span>], [no('OB'), fmtN(c?.flow?.ob)], [no('Churn'), fmtN(c?.flow?.churn)]]} />
        <DrawerSection title="FFM/RQ theo tháng"><TrendBars items={all.map((m) => ({ key: String(m), label: when(m), v: cellOf(row, m)?.ffmRq ?? null, on: m === last }))} /></DrawerSection>
        {!site && node.kids.length > 0 && (
          <DrawerSection title={row.kind === 'region' ? 'Các DC trong vùng' : row.kind === 'dept' ? 'Theo Region' : 'Theo Dept'}>
            <KidTable onOpen={onKid} items={node.kids.map((k) => { const x = cellOf(k.row, last); return { id: k.id, name: nameOf(k.row), request: x?.request ?? null, actual: x?.actual ?? null, ffmRq: x?.ffmRq ?? null }; })} />
          </DrawerSection>
        )}
        {site && week !== null && (
          <DrawerSection title={<><span>Theo vị trí, tuần hiện tại</span> {no(`(W${weekNo(week)})`)}</>}>
            {lines.length ? <>{open && <p className="text-xs text-muted">Bấm một dòng để mở danh sách ứng viên của kho và vị trí đó.</p>}<PositionTable lines={lines} week={week} er={er} showPic={showPic} onOpen={open} /></>
              : <p className="text-xs text-muted">Kho này chưa có số theo vị trí ở tuần hiện tại.</p>}
          </DrawerSection>
        )}
        <DrawerSection title="Số từng tháng">
          <div className="overflow-x-auto rounded-lg border border-line"><table className="head-light w-full border-separate border-spacing-0">
            <thead><tr><th className={`${TH} text-left`}>Tháng</th>{[...COLS, 'GAP', 'FFM/RQ'].map((h) => <th key={h} className={`${TH} text-right`} data-no-i18n>{h}</th>)}<th className={`${TH} text-right`}>so tháng trước</th></tr></thead>
            <tbody>{[...all].reverse().map((m) => { const x = cellOf(row, m); return (
              <tr key={m} className={m === NOW ? 'bg-tint' : 'bg-white'}><td className={`${TD} font-semibold`}>{when(m)}</td>
                <NumTd v={x?.request} /><NumTd v={x?.actual} /><NumTd v={x?.flow?.ob} /><NumTd v={x?.flow?.churn} /><GapTd v={gapOf(x)} /><PctTd v={x?.ffmRq ?? null} />
                <td className={`${TD} text-right`}><Delta d={x?.diff ?? null} empty="-" /></td></tr>); })}</tbody>
          </table></div>
        </DrawerSection>
      </div>
    </Drawer>
  );
};

/* ---------- Cả tab ---------- */
export const FfmMonthBoard: React.FC<Props> = ({ monthly, monthlyDc, positions, year, week, filter, editable, onEdit, er, showPic, onOpenList, full }) => {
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

  const folds = useFolds();
  const [openId, setOpenId] = useState<string | null>(null);
  const nodes = useMemo(() => buildTree(board.region, board.dc), [board]);
  const open = findNode(nodes, openId);
  const all = useMemo(() => [...board.months, ...(week === null ? [] : [NOW])], [board.months, week]);
  // null: 4 cột gần nhất. Bỏ hết thì vẫn giữ lại cột cuối cùng đang chọn.
  const [picked, setPicked] = useState<number[] | null>(null);
  useEffect(() => setPicked(null), [year]);
  const chosen = picked?.filter((m) => all.includes(m)) ?? [];
  const shown = chosen.length ? all.filter((m) => chosen.includes(m)) : all.slice(-4);
  const toggle = (m: number) => { const next = shown.includes(m) ? shown.filter((x) => x !== m) : [...shown, m]; if (next.length) setPicked(next); };
  const isRecent = shown.length === Math.min(4, all.length) && shown.every((m, i) => m === all.slice(-4)[i]);

  if (!nodes.length) return <div className="text-xs text-slate-500">Chưa có số theo tháng.</div>;
  const nowText = <><span>Hiện tại</span> <span data-no-i18n>· {tag(now.year, now.month)} (W{week === null ? '' : weekNo(week)})</span></>;
  const last = all[all.length - 1];
  const nation = board.region.find((r) => r.kind === 'grand'), sum = nation ? cellOf(nation, last) : null, gap = gapOf(sum);
  const lows = nodes.flatMap((d) => (d.row.kind === 'grand' ? [] : [d, ...d.kids, ...d.kids.flatMap((r) => r.kids)])).filter((n) => n.row.kind === 'site')
    .flatMap((n) => { const c = cellOf(n.row, last); return c?.ffmRq == null || c.ffmRq > 0.95 ? [] : [{ n, v: c.ffmRq, gap: gapOf(c) }]; }).sort((x, y) => x.v - y.v).slice(0, 3);
  return (
    <div className="space-y-3">
      {!full && sum && (
        <div className="flex flex-wrap items-center gap-x-8 gap-y-1 rounded-xl border border-line bg-white px-3 py-1.5">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <div className="text-xs text-muted"><span>FFM/RQ toàn quốc</span> · {last === NOW ? <span>Hiện tại</span> : no(tag(year, last))}</div>
            <div className="flex items-baseline gap-2"><b className={`text-xl ${BAND_TEXT[bandOf(sum.ffmRq)]}`} data-no-i18n>{fmtP(sum.ffmRq)}</b><span className="text-xs text-muted"><Delta d={sum.diff} />{sum.diff ? <> <span>so tháng trước</span></> : null}</span></div>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <div className="text-xs text-muted" data-no-i18n>GAP</div>
            <div className={`text-xl font-bold ${gap && gap > 0 ? 'text-bad' : ''}`} data-no-i18n>{fmtN(gap)}</div>
            <div className="text-xs text-muted" data-no-i18n>{fmtN(sum.actual)} Actual / {fmtN(sum.request)} Request</div>
          </div>
          {lows.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-1 lg:ml-auto">
              <div className="text-xs text-muted">DC có FFM thấp nhất</div>
              {lows.map(({ n, v, gap: g }) => (
                <button key={n.id} type="button" className="flex min-h-7 items-center gap-2 rounded-md px-2 text-left text-xs hover:bg-tint" onClick={() => setOpenId(n.id)}>
                  <span className="font-semibold" data-no-i18n>{n.row.dc}</span><span className="whitespace-nowrap text-xs text-muted" data-no-i18n>GAP {fmtN(g)} <b className={`ml-1 ${BAND_TEXT[bandOf(v)]}`}>{fmtP(v)}</b></span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        {all.map((m) => <button key={m} type="button" aria-pressed={shown.includes(m)} className={chipBtn(shown.includes(m))} onClick={() => toggle(m)}>{m === NOW ? 'Hiện tại' : <span data-no-i18n>{tag(year, m)}</span>}</button>)}
        <button type="button" className={segBtn(shown.length === all.length)} onClick={() => setPicked(all)}>Tất cả</button>
        <button type="button" className={segBtn(isRecent)} onClick={() => setPicked(null)}>4 tháng gần nhất</button>
        <span className="lg:ml-auto"><FoldSwitch folds={folds} /></span>
      </div>
      {failed && <Banner tone="warning">Không tải được OB và Churn theo tháng, hai cột này đang để trống.</Banner>}
      <FfmTreeTable nodes={nodes} folds={folds} nameOf={nameOf} onOpen={setOpenId} full={full}
        groups={<><th rowSpan={2} className={`${TH} text-right align-bottom`} data-no-i18n>AP{year}</th>
          {shown.map((m) => <th key={m} colSpan={5} className={`${TH} ${SPLIT} text-left !text-brand-dark ${m === NOW ? '!bg-tint' : ''}`}>{m === NOW ? nowText : <span data-no-i18n>End {tag(year, m)}</span>}</th>)}</>}
        heads={shown.map((m) => [...COLS, 'FFM/RQ'].map((h, i) => <th key={m + h} className={`${TH} text-right ${i ? '' : SPLIT} ${m === NOW ? '!bg-tint' : ''}`} data-no-i18n>{h}</th>))}
        cells={(r) => <>
          {r.kind === 'region' && editable && board.months.length > 0
            ? <EditCell className={`${TD} text-right`} editable display={r.ap} initial={numText(r.ap)} onCommit={(raw) => board.months.forEach((m) => onEdit(r.dept, r.region, m, 'ap', raw))} />
            : <NumTd v={r.ap} />}
          {shown.map((m) => {
            const c = cellOf(r, m), bg = m === NOW ? ON : '';
            return (
              <React.Fragment key={m}>
                <NumTd v={c?.request} className={`${SPLIT} ${bg}`} /><NumTd v={c?.actual} className={bg} /><NumTd v={c?.flow?.ob} className={bg} /><NumTd v={c?.flow?.churn} className={bg} />
                <td className={`${TD} text-right ${bg}`}><Pct v={c?.ffmRq ?? null} /><span className="ml-1 inline-block min-w-8 text-2xs"><Delta d={c?.diff ?? null} /></span></td>
              </React.Fragment>
            );
          })}
        </>} />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"><Legend /><span>Số chốt cuối tháng.</span><span>Mũi tên cạnh FFM/RQ là chênh so tháng trước.</span><span>Bấm tên Dept, Region hoặc DC để xem chi tiết.</span></div>
      {!monthlyDc.length && <p className="text-xs text-muted">Chưa có số RPV2 theo từng DC. Admin dán lại tab rpv2 (có cả phần theo DC ở nửa dưới) ở mục Nhập từ Sheets.</p>}
      {open && <RowDrawer key={open.id} node={open} year={year} all={all} week={week} er={er} showPic={showPic} onOpenList={onOpenList} onKid={setOpenId} onClose={() => setOpenId(null)} />}
    </div>
  );
};
