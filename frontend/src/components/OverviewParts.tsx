// Các khối của trang Tổng quan theo vai trò (OverviewHome.tsx). Chỉ hiển thị; số tính sẵn ở overviewCalc.ts / overviewRoles.ts.
import React, { useState } from 'react';
import { BellRing, Check, CheckCircle2, ChevronDown, ChevronRight } from 'lucide-react';
import { STAGES } from '../../../shared/taSplit.ts';
import { STUCK_STATE_LABEL, type StuckItem } from '../../../shared/stuckRules.ts';
import type { CalendarEvent } from '../services/opsService.ts';
import type { MissingItem, TeamTask } from '../services/overviewService.ts';
import { ddmm, toDate, WEEKDAY, type DayBar, type SiteRow, type TaskStatus } from './overviewCalc.ts';
import { shortPic, statusOf, weakest, type Funnel, type PersonRow, type RegionCard, type Tone } from './overviewRoles.ts';
import { BTN } from './ui.tsx';

const TONE: Record<Tone, string> = {
  good: 'bg-emerald-50 text-emerald-800', warn: 'bg-orange-50 text-orange-800', bad: 'bg-red-50 text-red-800', none: 'bg-slate-100 text-slate-600',
};
export const Tag: React.FC<{ tone: Tone; children: React.ReactNode; raw?: boolean }> = ({ tone, children, raw }) => (
  <span className={`inline-block shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${TONE[tone]}`} {...(raw ? { 'data-no-i18n': true } : {})}>{children}</span>
);

export const Card: React.FC<{ title: string; sub?: React.ReactNode; right?: React.ReactNode; id?: string; className?: string; children: React.ReactNode }> = ({ title, sub, right, id, className = '', children }) => (
  <section id={id} className={`scroll-mt-4 rounded-2xl border border-[#E5E9F3] bg-white p-4 md:p-5 min-w-0 ${className}`}>
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h3 className="text-base font-bold">{title}</h3>
        {sub && <p className="text-xs text-[#56607F]">{sub}</p>}
      </div>
      {right}
    </div>
    {children}
  </section>
);

export const None: React.FC<{ loading?: boolean; children: React.ReactNode }> = ({ loading, children }) => (
  <div className="flex items-center justify-center gap-2 py-6 text-center text-sm text-[#56607F]">
    {loading ? <span>Đang tải...</span> : <><CheckCircle2 className="h-4 w-4 shrink-0" /><span>{children}</span></>}
  </div>
);

/** Danh sách rút gọn: hiện `n` dòng đầu, bấm Xem thêm để mở hết. */
export function MoreList<T>({ items, n = 6, render }: { items: T[]; n?: number; render: (x: T) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul>{(all ? items : items.slice(0, n)).map(render)}</ul>
      {items.length > n && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 text-xs font-semibold text-[#1C2E8C] hover:underline">
          <span>{all ? 'Thu gọn' : 'Xem thêm'}</span>{!all && <span data-no-i18n> ({items.length - n})</span>}
        </button>
      )}
    </>
  );
}

const ROW = 'flex items-center gap-3 border-t border-[#EEF1F6] py-2.5';
const nameOf = (c: { full_name: string; candidate_code: string }) => c.full_name || c.candidate_code;

/* ---------- phễu tuần ---------- */
const STAGE_HINT = ['Ứng viên mới', 'Đạt vòng 1', 'Lên lịch vòng 2', 'Có mặt vòng 2', 'Đạt vòng 2', 'Nhận việc'];
export const FunnelBars: React.FC<{ f: Funnel; loading: boolean }> = ({ f, loading }) => {
  if (loading || f.target <= 0) return <None loading={loading}>Tuần này chưa có target.</None>;
  const w = weakest(f);
  return (
    <>
      <div className="grid grid-cols-[104px_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 text-[13px]">
        {STAGES.map((s, i) => {
          const plan = Math.round(f.plan[i]), pct = plan > 0 ? Math.round((f.actual[i] / plan) * 100) : 0;
          return (
            <React.Fragment key={s}>
              <span className="leading-tight"><b data-no-i18n>{s}</b><span className="block text-xs text-[#56607F]">{STAGE_HINT[i]}</span></span>
              <span className="h-5 overflow-hidden rounded bg-[#E9EDF5]">
                <span className={`block h-full rounded ${pct >= 80 ? 'bg-[#10205E]' : 'bg-[#E0752D]'}`} style={{ width: `${Math.min(100, pct)}%` }} />
              </span>
              <span className="text-right tabular-nums" data-no-i18n>{f.actual[i]} / {plan}</span>
              <span className="w-11 text-right font-semibold tabular-nums" data-no-i18n>{pct}%</span>
            </React.Fragment>
          );
        })}
      </div>
      {w && (
        <p className="mt-3 rounded-lg bg-orange-50 px-3 py-2 text-[13px] text-orange-900">
          <span>Yếu nhất ở bước</span> <b data-no-i18n>{w.stage}</b><span>, còn thiếu</span> <b data-no-i18n>{w.missing}</b> <span>để đúng kế hoạch tuần.</span>
        </p>
      )}
    </>
  );
};

/* ---------- kết quả từng người ---------- */
export interface PersonExtra { interviews: number; overdue: number; stuck: number }
interface PeopleProps {
  people: PersonRow[]; total: Funnel; extra: (pic: string) => PersonExtra; showRegion: boolean; loading: boolean;
  /** Không truyền = không có cột Nhắc việc. */
  nudge?: { done: ReadonlySet<string>; busy: string; can: (pic: string) => boolean; send: (pic: string) => void };
}
const NUM = 'px-2 py-2 text-right tabular-nums whitespace-nowrap';
export const PeopleTable: React.FC<PeopleProps> = ({ people, total, extra, showRegion, loading, nudge }) => {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (pic: string) => setOpen((cur) => { const s = new Set(cur); if (s.has(pic)) s.delete(pic); else s.add(pic); return s; });
  if (!people.length) return <None loading={loading}>Tuần này chưa có ai được chia target.</None>;
  const sum = people.reduce((s, p) => { const e = extra(p.pic); return { interviews: s.interviews + e.interviews, overdue: s.overdue + e.overdue, stuck: s.stuck + e.stuck }; }, { interviews: 0, overdue: 0, stuck: 0 });
  const state = (f: Funnel) => { const s = statusOf(f); return <Tag tone={s.tone}>{s.label}</Tag>; };
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr>
            <th className="px-2 py-2 text-left font-semibold">Người phụ trách</th>
            {showRegion && <th className="px-2 py-2 text-left font-semibold">Miền</th>}
            <th className={`${NUM} font-semibold`} data-no-i18n>Target</th>
            {STAGES.map((s, i) => <th key={s} className={`${NUM} font-semibold`} title={STAGE_HINT[i]} data-no-i18n>{s}</th>)}
            <th className={`${NUM} font-semibold`}>PV hôm nay</th>
            <th className={`${NUM} font-semibold`}>Quá hạn</th>
            <th className={`${NUM} font-semibold`}>Hồ sơ kẹt</th>
            <th className="px-2 py-2 text-left font-semibold">Tình trạng</th>
            {nudge && <th className="px-2 py-2"><span className="sr-only">Nhắc việc</span></th>}
          </tr>
        </thead>
        <tbody>
          {people.map((p) => {
            const e = extra(p.pic), on = open.has(p.pic), Chev = on ? ChevronDown : ChevronRight, sent = nudge?.done.has(p.pic);
            return (
              <React.Fragment key={p.pic || '-'}>
                <tr className="border-b border-[#EEF1F6]">
                  <td className="px-2 py-1.5 whitespace-nowrap">
                    {p.rows.length ? (
                      <button type="button" aria-expanded={on} onClick={() => toggle(p.pic)} className="inline-flex min-h-8 items-center gap-1 font-semibold hover:text-[#1C2E8C]">
                        <Chev className="h-4 w-4 text-[#56607F]" />{p.pic ? <span data-no-i18n>{p.pic}</span> : <span>Chưa có người phụ trách</span>}
                      </button>
                    ) : <span className="pl-5 font-semibold" data-no-i18n>{p.pic}</span>}
                  </td>
                  {showRegion && <td className="px-2 py-1.5 whitespace-nowrap" data-no-i18n>{p.regions.join(', ')}</td>}
                  <td className={`${NUM} font-bold`} data-no-i18n>{p.target}</td>
                  {p.actual.map((n, i) => <td key={STAGES[i]} className={NUM} data-no-i18n>{n}</td>)}
                  <td className={NUM} data-no-i18n>{e.interviews}</td>
                  <td className={`${NUM} ${e.overdue ? 'font-bold text-red-700' : ''}`} data-no-i18n>{e.overdue}</td>
                  <td className={`${NUM} ${e.stuck ? 'font-bold text-red-700' : ''}`} data-no-i18n>{e.stuck}</td>
                  <td className="px-2 py-1.5">{state(p)}</td>
                  {nudge && (
                    <td className="px-2 py-1.5 text-right">
                      {nudge.can(p.pic) && (
                        <button type="button" className={BTN.outlineSm} disabled={sent || nudge.busy === p.pic} onClick={() => nudge.send(p.pic)}>
                          {sent ? <Check className="h-3.5 w-3.5" /> : <BellRing className="h-3.5 w-3.5" />}
                          <span>{sent ? 'Đã nhắc hôm nay' : 'Nhắc việc'}</span>
                        </button>
                      )}
                    </td>
                  )}
                </tr>
                {on && p.rows.map((r) => (
                  <tr key={`${r.site}|${r.position}`} className="border-b border-[#EEF1F6] bg-[#F7F9FD] text-[#3C4670]">
                    <td className="py-1.5 pl-8 pr-2"><span>{r.position}</span><span className="block text-xs text-[#56607F]" data-no-i18n>{r.site}</span></td>
                    {showRegion && <td />}
                    <td className={NUM} data-no-i18n>{r.target}</td>
                    {r.actual.map((n, i) => <td key={STAGES[i]} className={NUM} data-no-i18n>{n}</td>)}
                    <td colSpan={3} />
                    <td className="px-2 py-1.5">{state(r)}</td>
                    {nudge && <td />}
                  </tr>
                ))}
              </React.Fragment>
            );
          })}
          {people.length > 1 && (
            <tr className="bg-[#E8EEF9] font-bold">
              <td className="px-2 py-2"><span>Tổng</span> <span data-no-i18n>({people.length})</span></td>
              {showRegion && <td />}
              <td className={NUM} data-no-i18n>{total.target}</td>
              {total.actual.map((n, i) => <td key={STAGES[i]} className={NUM} data-no-i18n>{n}</td>)}
              <td className={NUM} data-no-i18n>{sum.interviews}</td>
              <td className={NUM} data-no-i18n>{sum.overdue}</td>
              <td className={NUM} data-no-i18n>{sum.stuck}</td>
              <td colSpan={nudge ? 2 : 1} />
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

/** Bảng gọn của TA / Intern: từng vị trí mình phụ trách. */
export const MyPositions: React.FC<{ rows: PersonRow['rows']; loading: boolean }> = ({ rows, loading }) => (rows.length === 0 ? (
  <None loading={loading}>Tuần này bạn chưa được chia vị trí nào.</None>
) : (
  <div className="overflow-x-auto">
    <table className="w-full border-collapse text-[13px]">
      <thead><tr>
        <th className="px-2 py-2 text-left font-semibold">Vị trí</th>
        <th className={`${NUM} font-semibold`} data-no-i18n>Target</th>
        {STAGES.map((s, i) => <th key={s} className={`${NUM} font-semibold`} title={STAGE_HINT[i]} data-no-i18n>{s}</th>)}
        <th className="px-2 py-2 text-left font-semibold">Tình trạng</th>
      </tr></thead>
      <tbody>
        {rows.map((r) => {
          const s = statusOf(r);
          return (
            <tr key={`${r.site}|${r.position}`} className="border-b border-[#EEF1F6]">
              <td className="px-2 py-1.5"><span className="font-semibold">{r.position}</span><span className="block text-xs text-[#56607F]" data-no-i18n>{r.site}</span></td>
              <td className={`${NUM} font-bold`} data-no-i18n>{r.target}</td>
              {r.actual.map((n, i) => <td key={STAGES[i]} className={NUM} data-no-i18n>{n}</td>)}
              <td className="px-2 py-1.5"><Tag tone={s.tone}>{s.label}</Tag></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
));

/* ---------- FFM ---------- */
export const vnPct = (a: number, b: number) => (b > 0 ? `${((a / b) * 100).toFixed(1).replace('.', ',')}%` : '–');
const ffmTone = (r: number): Tone => (r >= 0.95 ? 'good' : r >= 0.8 ? 'warn' : 'bad');

export const RegionCards: React.FC<{ cards: RegionCard[]; active: string; onPick: (r: string) => void }> = ({ cards, active, onPick }) => (
  <div className="grid gap-3 md:grid-cols-3">
    {cards.map((c) => (
      <button key={c.region} type="button" aria-pressed={active === c.region} onClick={() => onPick(active === c.region ? '' : c.region)}
        className={`rounded-xl border p-4 text-left transition ${active === c.region ? 'border-[#10205E] bg-[#EEF3FF] ring-1 ring-[#10205E]' : 'border-[#E5E9F3] bg-white hover:border-[#8FA1D0]'}`}>
        <span className="block text-sm font-bold">{c.region}</span>
        <span className="block text-3xl font-extrabold leading-tight tabular-nums" data-no-i18n>{vnPct(c.actual, c.request)}</span>
        <span className="mt-1 block h-2 overflow-hidden rounded bg-[#E9EDF5]"><span className="block h-full rounded bg-[#10205E]" style={{ width: `${c.request > 0 ? Math.min(100, (c.actual / c.request) * 100) : 0}%` }} /></span>
        <span className="mt-2 block text-xs text-[#56607F]"><span>Đang có / cần</span>: <b className="text-[#0F1A3D]" data-no-i18n>{c.actual} / {c.request}</b></span>
        <span className="block text-xs text-[#56607F]"><span>Nhận việc tuần này</span>: <b className="text-[#0F1A3D]" data-no-i18n>{c.ob} / {c.target}</b></span>
        {c.worst && <span className="block text-xs text-[#56607F]"><span>Kho thấp nhất</span>: <b className="text-[#0F1A3D]" data-no-i18n>{c.worst.site} {Math.round(c.worst.ratio * 100)}%</b></span>}
      </button>
    ))}
  </div>
);

export const SitesTable: React.FC<{ sites: SiteRow[]; owners: Map<string, string[]>; loading: boolean }> = ({ sites, owners, loading }) => {
  const [all, setAll] = useState(false);
  if (!sites.length) return <None loading={loading}>Chưa có số FFM của phạm vi này.</None>;
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead><tr>
            <th className="px-2 py-2 text-left font-semibold">Kho</th>
            <th className={`${NUM} font-semibold`}>Cần</th>
            <th className={`${NUM} font-semibold`}>Đang có</th>
            <th className={`${NUM} font-semibold`} data-no-i18n>GAP</th>
            <th className={`${NUM} font-semibold`} data-no-i18n>%FFM</th>
            <th className="px-2 py-2 text-left font-semibold">Người phụ trách</th>
          </tr></thead>
          <tbody>
            {(all ? sites : sites.slice(0, 8)).map((s) => (
              <tr key={s.site} className="border-b border-[#EEF1F6]">
                <td className="px-2 py-1.5 font-semibold" data-no-i18n>{s.site}</td>
                <td className={NUM} data-no-i18n>{s.request}</td>
                <td className={NUM} data-no-i18n>{s.actual}</td>
                <td className={`${NUM} ${s.gap > 0 ? 'font-bold text-red-700' : ''}`} data-no-i18n>{s.gap > 0 ? `-${s.gap}` : s.gap === 0 ? 0 : `+${-s.gap}`}</td>
                <td className={NUM}><Tag raw tone={ffmTone(s.ffmRq ?? 0)}>{Math.round((s.ffmRq ?? 0) * 100)}%</Tag></td>
                <td className="px-2 py-1.5" data-no-i18n>{(owners.get(s.site) ?? []).map(shortPic).join(', ') || '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sites.length > 8 && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 text-xs font-semibold text-[#1C2E8C] hover:underline">
          <span>{all ? 'Thu gọn' : 'Xem thêm'}</span>{!all && <span data-no-i18n> ({sites.length - 8})</span>}
        </button>
      )}
    </>
  );
};

/* ---------- danh sách ---------- */
interface ListProps { who: boolean; loading: boolean; onOpen: (id: number) => void }
const Who: React.FC<{ show: boolean; pic: string }> = ({ show, pic }) => (show && pic ? <span data-no-i18n>{shortPic(pic)} · </span> : null);

const TASK_BADGE: Record<TaskStatus, { label: string; tone: Tone }> = { late: { label: 'Quá hạn', tone: 'bad' }, today: { label: 'Hôm nay', tone: 'warn' }, next: { label: 'Sắp tới', tone: 'none' } };
export const TaskRows: React.FC<ListProps & { tasks: TeamTask[]; status: (k: TeamTask) => TaskStatus; busy: number | null; onDone: (k: TeamTask) => void; empty: string }> = ({ tasks, status, busy, onDone, empty, who, loading, onOpen }) => (tasks.length === 0 ? <None loading={loading}>{empty}</None> : (
  <MoreList items={tasks} n={10} render={(k) => {
    const b = TASK_BADGE[status(k)];
    return (
      <li key={k.id} className={ROW}>
        <input type="checkbox" aria-label="Đánh dấu đã xong" title={k.can_edit ? 'Đánh dấu đã xong' : 'Việc riêng của thành viên, chỉ xem'} checked={false} disabled={!k.can_edit || busy === k.id}
          onChange={() => onDone(k)} className="h-[18px] w-[18px] shrink-0 accent-[#10205E]" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold" data-no-i18n>{k.title}</div>
          <div className="truncate text-xs text-[#56607F]">
            {who && <span data-no-i18n>{shortPic(k.owner_pic || k.owner)}{k.candidate_id > 0 ? ' · ' : ''}</span>}
            {k.candidate_id > 0 && <button type="button" onClick={() => onOpen(k.candidate_id)} className="hover:text-[#1C2E8C] hover:underline" data-no-i18n>{nameOf(k)}</button>}
          </div>
        </div>
        <Tag tone={b.tone}>{b.label}</Tag>
        <span className="w-11 shrink-0 text-right text-xs tabular-nums text-[#3C4670]" data-no-i18n>{status(k) === 'today' && k.due_time ? k.due_time.slice(0, 5) : ddmm(k.due)}</span>
      </li>
    );
  }} />
));

const KIND: Record<CalendarEvent['kind'], string> = { r1: 'Vòng 1', r2: 'Vòng 2', interview: 'Phỏng vấn', ob: 'Nhận việc', event: 'Sự kiện', task: 'Công việc' };
export const AgendaRows: React.FC<ListProps & { events: CalendarEvent[] }> = ({ events, who, loading, onOpen }) => (events.length === 0 ? <None loading={loading}>Hôm nay không có lịch nào.</None> : (
  <MoreList items={events} render={(e) => (
    <li key={e.id} className={ROW}>
      <span className="w-11 shrink-0 text-[13px] font-bold tabular-nums" data-no-i18n>{e.time ? e.time.slice(0, 5) : '–'}</span>
      <div className="min-w-0 flex-1">
        {e.candidate_id ? (
          <button type="button" onClick={() => onOpen(e.candidate_id)} className="block max-w-full truncate text-left text-sm font-semibold hover:text-[#1C2E8C] hover:underline" data-no-i18n>{nameOf(e)}</button>
        ) : <div className="truncate text-sm font-semibold" data-no-i18n>{e.title}</div>}
        <div className="truncate text-xs text-[#56607F]"><Who show={who} pic={e.pic} />{e.candidate_id ? <span data-no-i18n>{e.candidate_code}</span> : null}</div>
      </div>
      <Tag tone={e.kind === 'ob' ? 'good' : 'none'}>{KIND[e.kind]}</Tag>
    </li>
  )} />
));

export const StuckRows: React.FC<ListProps & { items: StuckItem[] }> = ({ items, who, loading, onOpen }) => (items.length === 0 ? <None loading={loading}>Không có hồ sơ nào đang kẹt.</None> : (
  <MoreList items={items} render={(c) => (
    <li key={c.candidate_id} className={ROW}>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={() => onOpen(c.candidate_id)} className="block max-w-full truncate text-left text-sm font-semibold hover:text-[#1C2E8C] hover:underline" data-no-i18n>{nameOf(c)}</button>
        <div className="truncate text-xs text-[#56607F]"><Who show={who} pic={c.pic} /><span>{STUCK_STATE_LABEL[c.state] || c.state}</span><span data-no-i18n> · {c.position}</span></div>
      </div>
      <Tag tone={c.days >= c.limit * 2 ? 'bad' : 'warn'}><span data-no-i18n>{c.days}/{c.limit}</span> <span>ngày</span></Tag>
    </li>
  )} />
));

export const ObRows: React.FC<ListProps & { events: CalendarEvent[]; missing: Map<number, string> }> = ({ events, missing, who, loading, onOpen }) => (events.length === 0 ? <None loading={loading}>7 ngày tới chưa có ai nhận việc.</None> : (
  <MoreList items={events} render={(e) => {
    const m = missing.get(e.candidate_id);
    return (
      <li key={e.id} className={ROW}>
        <span className="w-11 shrink-0 text-[13px] font-bold tabular-nums" data-no-i18n>{ddmm(e.date)}</span>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => onOpen(e.candidate_id)} className="block max-w-full truncate text-left text-sm font-semibold hover:text-[#1C2E8C] hover:underline" data-no-i18n>{nameOf(e)}</button>
          <div className="text-xs text-[#56607F]"><Who show={who} pic={e.pic} />{m ? <span className="text-orange-800">{m}</span> : <span data-no-i18n>{e.candidate_code}</span>}</div>
        </div>
        {m && <Tag tone="warn">Thiếu hồ sơ</Tag>}
      </li>
    );
  }} />
));

export const MissingRows: React.FC<ListProps & { items: MissingItem[] }> = ({ items, who, loading, onOpen }) => (items.length === 0 ? <None loading={loading}>Hồ sơ mới đều đã có CV và nguồn.</None> : (
  <MoreList items={items} render={(c) => (
    <li key={c.candidate_id} className={ROW}>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={() => onOpen(c.candidate_id)} className="block max-w-full truncate text-left text-sm font-semibold hover:text-[#1C2E8C] hover:underline" data-no-i18n>{nameOf(c)}</button>
        <div className="truncate text-xs text-[#56607F]"><Who show={who} pic={c.pic} /><span data-no-i18n>{c.candidate_code}</span></div>
      </div>
      {c.cv && <Tag tone="warn">Thiếu CV</Tag>}
      {c.source && <Tag tone="none">Thiếu nguồn</Tag>}
    </li>
  )} />
));

/* ---------- lịch 2 tuần ---------- */
const CHART = { r1: '#3B6FE0', r2: '#8B6BE0', ob: '#1FA463' };
export const TwoWeeks: React.FC<{ bars: DayBar[]; max: number; today: string }> = ({ bars, max, today }) => (
  <>
    <div className="grid h-32 grid-cols-10 items-end gap-1.5" data-no-i18n>
      {bars.map((b) => {
        const h = (n: number) => `${(n / max) * 78}px`, total = b.r1 + b.r2 + b.ob, on = b.d === today;
        return (
          <div key={b.d} className={`flex h-full flex-col justify-end rounded-lg pb-1 ${on ? 'bg-[#E8EFFF]' : ''}`} title={`${ddmm(b.d)}: V1 ${b.r1} · V2 ${b.r2} · OB ${b.ob}`}>
            {total > 0 && <span className="mb-1 text-center text-xs font-bold leading-none">{total}</span>}
            <span className="mx-auto w-3/5 max-w-7 overflow-hidden rounded-[3px]">
              <span className="block" style={{ height: h(b.ob), backgroundColor: CHART.ob }} />
              <span className="block" style={{ height: h(b.r2), backgroundColor: CHART.r2 }} />
              <span className="block" style={{ height: h(b.r1), backgroundColor: CHART.r1 }} />
            </span>
            <span className={`mt-1.5 text-center text-[11px] leading-tight ${on ? 'font-bold' : 'text-[#56607F]'}`}>{WEEKDAY[toDate(b.d).getUTCDay()]}<br />{ddmm(b.d)}</span>
          </div>
        );
      })}
    </div>
    <div className="mt-2 flex flex-wrap gap-3.5 text-xs text-[#56607F]">
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: CHART.r1 }} />Phỏng vấn vòng 1</span>
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: CHART.r2 }} />Phỏng vấn vòng 2</span>
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: CHART.ob }} />Nhận việc</span>
    </div>
  </>
);
