// Task #10 – Tổng hợp chi trả theo người nhận: (2) TA Credit + (3) Onsite + (4) Freelancer = (1) Total.
// Thay sheet "Summary <Mon>'<YY>" của TA_Credit_Bonus_<Mon><YY>.xlsx. Chỉ lấy khoản đã chốt. Quy tắc: shared/bonus/summary.ts.
import { useHeroKpis } from './PageHero.tsx';
import { BTN, FIELD_SM, CARD, Banner } from './ui.tsx';
import { SortedTable, NUM, type DataColumn } from './DataTable.tsx';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { bonusService, type BonusLine, type BonusPeriod } from '../services/bonusService.ts';
import { vnTodayIso } from '../../../shared/cnbRules.ts';
import { displayDateVn, fmtVnd, periodLabel, periodOfDate, periodShort, recentPeriodKeys, shiftPeriod } from '../../../shared/bonus/period.ts';
import { SUMMARY_KINDS, buildPayoutSummary, payoutMom, type SummaryKind } from '../../../shared/bonus/summary.ts';
import { confirmDialog } from './overlay.tsx';


const KIND_LABEL: Record<SummaryKind, string> = { ta_credit: '(2) TA Credit', onsite: '(3) Onsite', freelancer: '(4) Freelancer' };

const Stat: React.FC<{ label: string; value: string; sub?: string; warn?: boolean }> = ({ label, value, sub, warn }) => (
  <div className={`bg-white border rounded-lg px-3 py-2 ${warn ? 'border-amber-300' : 'border-slate-200'}`}>
    <div className="text-xs text-slate-500">{label}</div>
    <div className="text-sm font-semibold tabular-nums">{value}</div>
    {sub && <div className={`text-xs ${warn ? 'text-amber-700' : 'text-slate-500'}`}>{sub}</div>}
  </div>
);

type PayoutRow = ReturnType<typeof buildPayoutSummary>['rows'][number];
type MomRow = ReturnType<typeof payoutMom>[number];

export const BonusSummaryPanel: React.FC = () => {
  const today = vnTodayIso();
  const thisPeriod = periodOfDate(today);
  const periodOptions = useMemo(() => [shiftPeriod(thisPeriod, 1), ...recentPeriodKeys(12, thisPeriod)], [thisPeriod]);
  const [period, setPeriod] = useState(thisPeriod);
  const [periods, setPeriods] = useState<BonusPeriod[]>([]);
  const [lines, setLines] = useState<BonusLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const d = await bonusService.payoutData();
      setPeriods(d.periods);
      setLines(d.lines);
    } catch (e) {
      setLoadFailed(true);
      setNotice({ ok: false, text: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const locked = useMemo(() => periods.filter((p) => p.status === 'da_chot'), [periods]);
  const status = useMemo(() => Object.fromEntries(SUMMARY_KINDS.map((k) => [k, locked.find((p) => p.kind === k && p.period_key === period) ?? null])) as Record<SummaryKind, BonusPeriod | null>, [locked, period]);
  const summary = useMemo(() => buildPayoutSummary(Object.fromEntries(SUMMARY_KINDS.map((k) => {
    const p = status[k];
    return [k, p ? lines.filter((l) => l.period_id === p.id) : []];
  }))), [status, lines]);
  const mom = useMemo(() => payoutMom(locked.filter((p) => (SUMMARY_KINDS as readonly string[]).includes(p.kind) && p.period_key <= period)
    .map((p) => ({ kind: p.kind as SummaryKind, period: p.period_key, lines: lines.filter((l) => l.period_id === p.id) }))), [locked, lines, period]);
  const missing = SUMMARY_KINDS.filter((k) => !status[k]);

  const exportXlsx = async () => {
    if (missing.length && !(await confirmDialog(`Chưa chốt: ${missing.map((k) => KIND_LABEL[k]).join(', ')}. Các phần này sẽ là 0 trong file. Vẫn xuất?`))) return;
    try {
      await bonusService.exportPayoutSummary(period, summary.rows, summary.totals, mom);
      setNotice({ ok: true, text: 'Đã tải file Excel.' });
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    }
  };

  const z = (n: number) => (n ? fmtVnd(n) : '');
  // Giao diện mới: tổng chi kỳ đang chọn lên đầu trang.
  const cols: DataColumn<PayoutRow>[] = [
    { key: 'no', header: 'No', cell: (_, i) => i + 1, cellProps: () => ({ className: 'tabular-nums' }) },
    { key: 'name', header: 'Người nhận', pinned: true, sort: (r) => r.name, total: 'Total', cell: (r) => <div className="whitespace-normal">{r.name}<span className="text-xs text-slate-500 ml-1">{r.type === 'ta' ? r.key.slice(3) : 'CTV'}</span></div> },
    { key: 'region', header: 'Region', sort: (r) => r.region, cell: (r) => r.region },
    { key: 'title', header: 'Title/Scope', sort: (r) => r.title, cell: (r) => r.title },
    { key: 'emp_id', header: 'Employee ID', sort: (r) => r.emp_id, cell: (r) => r.emp_id, cellProps: () => ({ className: 'tabular-nums' }) },
    { key: 'credit', header: '(2) TA Credit', ...NUM, sort: (r) => r.credit, cell: (r) => (r.type === 'ta' ? fmtVnd(r.credit) : ''), total: fmtVnd(summary.totals.credit) },
    { key: 'onsite', header: '(3) Onsite', ...NUM, sort: (r) => r.onsite, cell: (r) => z(r.onsite), total: fmtVnd(summary.totals.onsite) },
    { key: 'freelancer', header: '(4) Freelancer', ...NUM, sort: (r) => r.freelancer, cell: (r) => z(r.freelancer), total: fmtVnd(summary.totals.freelancer) },
    { key: 'total', header: '(1) Total', align: 'right', sort: (r) => r.total, cell: (r) => fmtVnd(r.total), cellProps: () => ({ className: 'tabular-nums font-medium' }), total: fmtVnd(summary.totals.total) },
  ];
  const momCols: DataColumn<MomRow>[] = [
    { key: 'period', header: 'Kỳ lương', pinned: true, sort: (m) => m.period, cell: (m) => periodLabel(m.period) },
    { key: 'credit', header: 'TA Credit', ...NUM, sort: (m) => m.credit, cell: (m) => fmtVnd(m.credit) },
    { key: 'onsite', header: 'Onsite', ...NUM, sort: (m) => m.onsite, cell: (m) => fmtVnd(m.onsite) },
    { key: 'freelancer', header: 'Freelancer', ...NUM, sort: (m) => m.freelancer, cell: (m) => fmtVnd(m.freelancer) },
    { key: 'total', header: 'Total', ...NUM, sort: (m) => m.total, cell: (m) => fmtVnd(m.total) },
  ];
  useHeroKpis([
    { label: `Tổng chi ${periodShort(period)}`, value: fmtVnd(summary.totals.total) },
    { label: 'TA Credit', value: fmtVnd(summary.totals.credit) },
    { label: 'Onsite', value: fmtVnd(summary.totals.onsite) },
    { label: 'Freelancer', value: fmtVnd(summary.totals.freelancer) },
  ]);
  return (
    <div className="space-y-3">
      <div className={`${CARD} px-4 pt-5 pb-4 flex flex-wrap items-end gap-x-3 gap-y-5`}>
        <label className="fl block min-w-[11rem]">
          <span>Kỳ lương</span>
          <select className={FIELD_SM} value={period} onChange={(e) => setPeriod(e.target.value)}>
            {periodOptions.map((k) => <option key={k} value={k}>{periodLabel(k)}</option>)}
          </select>
        </label>
        <div className="flex-1" />
        <button className={BTN.outline} disabled={loading} onClick={() => void reload()}><RefreshCw className="w-4 h-4" /> Tải lại</button>
        <button className={BTN.excel} disabled={loading || !summary.rows.length} onClick={() => void exportXlsx()}><Download className="w-4 h-4" /> Xuất Excel</button>
      </div>

      {notice && <Banner tone={notice.ok ? 'success' : 'error'}>{notice.text}</Banner>}
      {!loading && missing.length > 0 && (
        <div className="text-xs px-3 py-2 rounded-sm bg-amber-50 text-amber-800">
          {`Chưa chốt: ${missing.map((k) => KIND_LABEL[k]).join(', ')}. Bảng chỉ cộng các phần đã chốt – chốt kỳ ở từng tab trước khi gửi duyệt.`}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {SUMMARY_KINDS.map((k) => (
          <Stat key={k} label={KIND_LABEL[k]} warn={!status[k]}
            value={fmtVnd(k === 'ta_credit' ? summary.totals.credit : k === 'onsite' ? summary.totals.onsite : summary.totals.freelancer)}
            sub={status[k] ? `Đã chốt ngày ${displayDateVn(status[k]!.asof_date)}` : 'Chưa chốt'} />
        ))}
        <Stat label={`(1) Total Payout - ${periodShort(period)}`} value={fmtVnd(summary.totals.total)}
          sub={summary.totals.pit ? `Freelancer PIT ${fmtVnd(summary.totals.pit)} · net ${fmtVnd(summary.totals.total - summary.totals.pit)}` : undefined} />
      </div>

      <div className={CARD}>
        <SortedTable<PayoutRow> id="bonus_summary" rows={summary.rows} columns={cols} rowKey={(r) => r.key} totals="bottom" loading={loading}
          failed={loadFailed ? { title: 'Không tải được dữ liệu bonus', onRetry: () => void reload() } : null}
          empty={{ title: 'Chưa có khoản nào được chốt trong kỳ này.' }} maxHeight="max(360px, calc(100dvh - 140px))" />
      </div>

      {mom.length > 0 && (
        <div className={`${CARD} overflow-hidden max-w-3xl`}>
          <div className="px-3 py-2 text-xs font-semibold bg-slate-50">MoM – các kỳ đã chốt</div>
          <SortedTable<MomRow> id="bonus_summary_mom" rows={mom} columns={momCols} rowKey={(m) => m.period} empty={{ title: 'Không có dữ liệu.' }}
            rowProps={(m) => ({ className: m.period === period ? 'font-medium' : '' })} />
        </div>
      )}
    </div>
  );
};
