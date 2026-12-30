// Tổng quan › Việc hôm nay: ba thẻ cảnh báo (Workday, hồ sơ nhân sự, ứng viên), tổng cả team rồi đến từng TA; bấm TA để xem từng hồ sơ.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { dueAlertsService } from '../services/dueAlertsService.ts';
import { currentPayPeriod, payPeriodLabel } from '../../../shared/wdTracking.ts';
import { byPic, wdPeriods, type DueItem, type WdDueItem } from './dueAlertsCalc.ts';
import { ddmm } from './overviewCalc.ts';
import { shortPic } from './overviewRoles.ts';
import { Card, MoreList, None, Tag } from './OverviewParts.tsx';
import { Banner, BTN, FIELD_SM } from './ui.tsx';

type HrItem = DueItem & { missing: number };
type Load<T> = { items: T[] | null; error: string };
const EMPTY = { items: null, error: '' };
const ALL = 'all';

const Levels: React.FC<{ late: number; soon: number }> = ({ late, soon }) => (
  <>
    {late > 0 && <Tag tone="bad"><span>Quá hạn</span> <span data-no-i18n>{late}</span></Tag>}
    {soon > 0 && <Tag tone="warn"><span>Sắp đến hạn</span> <span data-no-i18n>{soon}</span></Tag>}
  </>
);

function Items<T extends DueItem>({ items, extra, onOpen }: { items: T[]; extra?: (x: T) => React.ReactNode; onOpen: (id: number) => void }) {
  return (
    <MoreList items={items} render={(x) => (
      <li key={x.id} className="flex items-center gap-3 border-t border-line py-2">
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => onOpen(x.id)} className="block max-w-full truncate text-left text-sm font-semibold hover:text-brand hover:underline" data-no-i18n>{x.name || x.code}</button>
          <div className="text-xs text-ink-soft">
            {x.notes.map((n, i) => <React.Fragment key={n}>{i > 0 && <span data-no-i18n> · </span>}<span>{n}</span></React.Fragment>)}
            {extra?.(x)}
            {x.detail && <span data-no-i18n>{x.detail}</span>}
            {!x.notes.length && !x.detail && !extra && <span data-no-i18n>{x.code}</span>}
          </div>
        </div>
        {x.due && <Tag tone={x.level === 'late' ? 'bad' : x.level === 'soon' ? 'warn' : 'none'} raw>{ddmm(x.due)}</Tag>}
      </li>
    )} />
  );
}

/** Tổng, số quá hạn / sắp đến hạn, rồi từng TA. Chỉ có một TA trong phạm vi thì hiện thẳng danh sách hồ sơ. */
function Summary<T extends DueItem>({ items, single, empty, extra, onOpen }: {
  items: T[]; single: boolean; empty: string; extra?: (x: T) => React.ReactNode; onOpen: (id: number) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const groups = useMemo(() => byPic(items), [items]);
  if (!items.length) return <None>{empty}</None>;
  const sum = (k: 'late' | 'soon') => groups.reduce((n, g) => n + g[k], 0);
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <b className="text-2xl font-bold tabular-nums" data-no-i18n>{items.length}</b>
        <span className="mr-auto text-sm text-ink-soft">hồ sơ</span>
        <Levels late={sum('late')} soon={sum('soon')} />
      </div>
      {single ? <Items items={items} extra={extra} onOpen={onOpen} /> : (
        <MoreList items={groups} n={8} render={(g) => {
          const on = open === g.pic;
          const Icon = on ? ChevronDown : ChevronRight;
          return (
            <li key={g.pic} className="border-t border-line">
              <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : g.pic)} className="flex min-h-10 w-full items-center gap-2 py-1.5 text-left text-sm hover:text-brand">
                <Icon className="h-4 w-4 shrink-0" />
                {g.pic ? <span className="min-w-0 flex-1 truncate font-semibold" title={g.pic} data-no-i18n>{shortPic(g.pic)}</span> : <span className="min-w-0 flex-1 font-semibold">Chưa gán PIC</span>}
                <Levels late={g.late} soon={g.soon} />
                <b className="w-9 shrink-0 text-right tabular-nums" data-no-i18n>{g.items.length}</b>
              </button>
              {on && <div className="pb-2 pl-6"><Items items={g.items} extra={extra} onOpen={onOpen} /></div>}
            </li>
          );
        }} />
      )}
    </>
  );
}

interface Props {
  today: string;
  /** null = mọi PIC. */
  scope: ReadonlySet<string> | null;
  reloadKey: number;
  onOpen: (id: number) => void;
  /** Nút mở tab tương ứng (null khi người dùng không có tab đó). */
  wdLink?: React.ReactNode;
  hrLink?: React.ReactNode;
}

export const DueAlerts: React.FC<Props> = ({ today, scope, reloadKey, onOpen, wdLink, hrLink }) => {
  const [wd, setWd] = useState<Load<WdDueItem>>(EMPTY);
  const [hr, setHr] = useState<Load<HrItem>>(EMPTY);
  const [cand, setCand] = useState<Load<DueItem>>(EMPTY);
  const [retry, setRetry] = useState(0);
  const now = currentPayPeriod();
  const [period, setPeriod] = useState(now);

  useEffect(() => {
    let live = true;
    // Mỗi nguồn báo lỗi riêng: thẻ lỗi không hiện số 0 giả, hai thẻ kia vẫn dùng được.
    const run = <T,>(p: Promise<T[]>, set: (v: Load<T>) => void) => {
      p.then((items) => { if (live) set({ items, error: '' }); },
        (e: unknown) => { if (live) set({ items: null, error: e instanceof Error ? e.message : 'Không tải được danh sách cảnh báo.' }); });
    };
    run(dueAlertsService.wd(today), setWd);
    run(dueAlertsService.hr(today), setHr);
    run(dueAlertsService.candidates(today), setCand);
    return () => { live = false; };
  }, [today, reloadKey, retry]);

  const mine = useCallback(<T extends DueItem>(l: Load<T>): T[] => (l.items ?? []).filter((x) => scope === null || scope.has(x.pic)), [scope]);
  const wdMine = useMemo(() => mine(wd), [mine, wd]);
  const hrMine = useMemo(() => mine(hr), [mine, hr]);
  const candMine = useMemo(() => mine(cand), [mine, cand]);
  const periods = useMemo(() => {
    const list = wdPeriods(wdMine, now);
    // Đổi phạm vi mà kỳ đang chọn không còn hồ sơ: vẫn giữ trong danh sách để ô chọn không lệch.
    return period === ALL || list.some((p) => p.key === period) ? list : [...list, { key: period, n: 0 }];
  }, [wdMine, now, period]);
  const wdShown = useMemo(() => (period === ALL ? wdMine : wdMine.filter((x) => x.period === period)), [wdMine, period]);

  const single = scope !== null && scope.size === 1;
  const body = (l: Load<DueItem>, node: React.ReactNode) => (l.error
    ? <Banner tone="error" action={<button type="button" onClick={() => setRetry((n) => n + 1)} className={BTN.ghost}>Thử lại</button>}>{l.error}</Banner>
    : l.items ? node : <None loading>{null}</None>);

  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-3 xl:col-span-12">
      <Card title="Workday đang xử lý" sub="Người đã Joined, WD còn In-Progress. Hạn lấy từ ô Deadline WD." right={wdLink}>
        {body(wd, (
          <>
            <select aria-label="Kỳ lương" value={period} onChange={(e) => setPeriod(e.target.value)} className={`${FIELD_SM} mb-3 w-full`}>
              {periods.map((p) => <option key={p.key} value={p.key} data-no-i18n>{`${payPeriodLabel(p.key)}: ${p.n}`}</option>)}
              <option value={ALL}>Tất cả kỳ lương</option>
            </select>
            <Summary items={wdShown} single={single} empty="Không còn hồ sơ WD nào đang xử lý." onOpen={onOpen} />
          </>
        ))}
      </Card>
      <Card title="Hồ sơ nhân sự chưa hoàn thành" sub="OB từ 01/12/2026, đang làm việc. Hạn là 7 ngày sau ngày OB." right={hrLink}>
        {body(hr, <Summary items={hrMine} single={single} empty="Hồ sơ nhân sự đã đủ thông tin." onOpen={onOpen}
          extra={(x) => <><span>Số trường còn thiếu:</span> <span data-no-i18n>{x.missing}</span></>} />)}
      </Card>
      <Card title="Ứng viên thiếu kết quả hoặc thông tin" sub="Đã qua ngày R1, R2, OB trong 90 ngày mà chưa có kết quả, hoặc hồ sơ mới 30 ngày thiếu CV, nguồn.">
        {body(cand, <Summary items={candMine} single={single} empty="Ứng viên đã đủ kết quả và thông tin." onOpen={onOpen} />)}
      </Card>
    </div>
  );
};
