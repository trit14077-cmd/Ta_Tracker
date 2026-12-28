// Task #10 (4) – Recruitment Bonus cho Freelancer / CTV theo kỳ lương (theo ngày chốt). Thay sheet "Freelancer Bonus"
// của file TA_Credit_Bonus_<Mon><YY>.xlsx. Admin quản lý danh sách CTV, gán CTV cho hồ sơ, chốt kỳ. Quy tắc: shared/bonus/freelancer.ts.
import { BTN, FIELD_SM, LINK_BTN, CARD, Banner } from './ui.tsx';
import { SortedTable, NUM, type DataColumn } from './DataTable.tsx';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Lock, LockOpen, Plus, RefreshCw, Save, Pencil } from 'lucide-react';
import { bonusService, type BonusLine, type BonusPeriod } from '../services/bonusService.ts';
import { currentCycleKey, cycleOf, vnTodayIso } from '../../../shared/cnbRules.ts';
import { displayDateVn, fmtVnd, isIsoDate, periodLabel, periodMonthRange, recentPeriodKeys, shiftPeriod } from '../../../shared/bonus/period.ts';
import {
  FREELANCER_DEFAULT_CONFIG,
  FREELANCER_FLAGS,
  FREELANCER_REGIONS,
  FREELANCER_STATE_LABELS,
  FREELANCER_WARNING_LABELS,
  buildFreelancerPeriod,
  freelancerLineViews,
  groupLineViews,
  type Freelancer,
  type FreelancerConfig,
  type FreelancerFlag,
  type FreelancerRow,
  type FreelancerSource,
  type FreelancerState,
} from '../../../shared/bonus/freelancer.ts';
import { confirmDialog, promptDialog } from './overlay.tsx';


const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className={`${CARD} px-3 py-2`}><div className="text-xs text-slate-500">{label}</div><div className="text-sm font-semibold tabular-nums">{value}</div></div>
);

const STATE_STYLE: Record<FreelancerState, string> = {
  no_freelancer: 'bg-amber-50 text-amber-700', not_joined: 'bg-slate-100 text-slate-500', hold: 'bg-sky-50 text-sky-700',
  failed: 'bg-red-50 text-red-700', future: 'bg-slate-100 text-slate-600', due: 'bg-emerald-50 text-emerald-700', paid_before: 'bg-violet-50 text-violet-700',
};

/** CTV tính theo chu kỳ lương 25 tháng trước → 24 tháng này (cùng kỳ với Chốt OB). */
const defaultCutoff = (period: string): string => cycleOf(period).to;

/** Số tháng trước kỳ lương để liệt kê hồ sơ nguồn Freelancer chưa gán CTV (hồ sơ đã gán luôn hiện). */
const LIST_MONTHS = 6;

type View = 'period' | 'records' | 'freelancers';
type RecordFilter = 'all' | 'no_freelancer' | 'due' | 'open';

export const BonusFreelancerPanel: React.FC<{ isAdmin: boolean; onOpenCandidate?: (id: number) => void }> = ({ isAdmin, onOpenCandidate }) => {
  const thisPeriod = currentCycleKey();
  const periodOptions = useMemo(() => [shiftPeriod(thisPeriod, 1), ...recentPeriodKeys(12, thisPeriod)], [thisPeriod]);
  const [period, setPeriod] = useState(thisPeriod);
  const [asof, setAsof] = useState(() => defaultCutoff(currentCycleKey()));
  const [periods, setPeriods] = useState<BonusPeriod[]>([]);
  const [lines, setLines] = useState<BonusLine[]>([]);
  const [sources, setSources] = useState<FreelancerSource[]>([]);
  const [freelancers, setFreelancers] = useState<Freelancer[]>([]);
  const [cfg, setCfg] = useState<FreelancerConfig>(FREELANCER_DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [view, setView] = useState<View>('period');
  const [filter, setFilter] = useState<RecordFilter>('open');

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const [ps, c, fl, src] = await Promise.all([
        bonusService.periods('freelancer'), bonusService.freelancerConfig(), bonusService.freelancers(),
        bonusService.freelancerSources(periodMonthRange(shiftPeriod(period, -LIST_MONTHS)).from),
      ]);
      setPeriods(ps);
      setCfg(c);
      setFreelancers(fl);
      setSources(src);
      setLines(await bonusService.lines(ps.filter((p) => p.status === 'da_chot').map((p) => p.id)));
    } catch (e) {
      setLoadFailed(true);
      setNotice({ ok: false, text: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => { void reload(); }, [reload]);

  const cur = periods.find((p) => p.period_key === period) ?? null;
  const locked = cur?.status === 'da_chot';
  const paid = useMemo(() => bonusService.freelancerPaid(periods, lines), [periods, lines]);
  const result = useMemo(() => (isIsoDate(asof) || locked
    ? buildFreelancerPeriod(sources, freelancers, paid, period, locked ? String(cur?.asof_date ?? asof) : asof, cfg) : null),
  [sources, freelancers, paid, period, asof, cfg, locked, cur]);
  const views = useMemo(() => (locked && cur
    ? freelancerLineViews(lines.filter((l) => l.period_id === cur.id))
    : freelancerLineViews(result?.lines ?? [])), [locked, cur, lines, result]);
  const groups = useMemo(() => groupLineViews(views), [views]);
  const totals = useMemo(() => views.reduce((s, v) => ({ amount: s.amount + v.amount, pit: s.pit + v.pit, net: s.net + v.net }), { amount: 0, pit: 0, net: 0 }), [views]);
  const flName = useMemo(() => new Map(freelancers.map((f) => [f.id, f.name])), [freelancers]);

  const run = async (fn: () => Promise<string>): Promise<boolean> => {
    setBusy(true);
    setNotice(null);
    try {
      setNotice({ ok: true, text: await fn() });
      await reload();
      return true;
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const lock = async () => {
    if (!result || !isIsoDate(asof)) { setNotice({ ok: false, text: 'Ngày chốt không hợp lệ.' }); return; }
    if (asof > vnTodayIso() && !(await confirmDialog(`Chu kỳ lương đến ${displayDateVn(asof)} chưa kết thúc: người nghỉ trước ngày đó vẫn đang được tính. Vẫn chốt sớm?`))) return;
    const unassigned = result.rows.filter((r) => r.state === 'no_freelancer').length;
    if (unassigned && !(await confirmDialog(`Còn ${unassigned} hồ sơ nguồn Freelancer chưa gán CTV (không được tính). Vẫn chốt?`))) return;
    if (!(await confirmDialog(`Chốt ${periodLabel(period)}: ${result.totals.freelancers} CTV, ${result.totals.people} ứng viên, tổng ${fmtVnd(result.totals.amount)} đ?`))) return;
    void run(async () => {
      const r = await bonusService.lock('freelancer', period, asof, result.lines);
      return `Đã chốt kỳ: ${r.count} khoản, tổng ${fmtVnd(r.total)} đ.`;
    });
  };
  const reopen = async () => {
    const reason = await promptDialog('Lý do mở lại kỳ (bắt buộc):', '', { type: 'multiline' });
    if (reason == null) return;
    void run(async () => { await bonusService.reopen('freelancer', period, reason); return 'Đã mở lại kỳ.'; });
  };
  const exportXlsx = () => void run(async () => { await bonusService.exportFreelancer(period, views); return 'Đã tải file Excel.'; });
  const saveRecord = (id: number, patch: { freelancer_id?: number | null; flag?: FreelancerFlag; note?: string }) =>
    void run(async () => { await bonusService.saveFreelancerRecord(id, patch); return 'Đã lưu.'; });

  const records = useMemo(() => (result?.rows ?? []).filter((r) => {
    if (filter === 'no_freelancer') return r.state === 'no_freelancer';
    if (filter === 'due') return r.state === 'due';
    if (filter === 'open') return r.state !== 'paid_before' && r.state !== 'not_joined';
    return true;
  }), [result, filter]);
  const activeFl = freelancers.filter((f) => f.active);

  type PeriodView = (typeof views)[number];
  type CtvGroup = (typeof groups)[number];
  const periodRows = [...views].sort((a, b) => a.freelancer_name.localeCompare(b.freelancer_name) || String(a.ob_date).localeCompare(String(b.ob_date)));
  const periodCols: DataColumn<PeriodView>[] = [
    { key: 'pic', header: 'TA PIC', sort: (v) => v.pic, cell: (v) => v.pic, total: 'Tổng' },
    { key: 'ctv', header: 'Họ và Tên Cộng tác viên', sort: (v) => v.freelancer_name, cell: (v) => v.freelancer_name },
    {
      key: 'name', header: 'Họ và Tên Ứng viên', pinned: true, sort: (v) => v.full_name,
      cell: (v) => (onOpenCandidate && v.record_id ? <button className={`${LINK_BTN} whitespace-normal text-left`} title={v.candidate_code} onClick={() => onOpenCandidate(v.record_id as number)}>{v.full_name}</button> : v.full_name),
    },
    { key: 'emp_id', header: 'MSNV (Ứng viên)', sort: (v) => v.cand_emp_id, cell: (v) => v.cand_emp_id || '—', cellProps: () => ({ className: 'font-mono' }) },
    { key: 'site', header: 'Kho', sort: (v) => v.site, cell: (v) => v.site },
    { key: 'position', header: 'Vị trí', sort: (v) => v.position, cell: (v) => v.position },
    { key: 'note', header: 'Note', cell: (v) => v.note && <div className="min-w-[160px] whitespace-normal">{v.note}</div> },
    { key: 'ob_date', header: 'Ngày nhận việc', sort: (v) => v.ob_date, cell: (v) => displayDateVn(v.ob_date), cellProps: () => ({ className: 'tabular-nums' }) },
    { key: 'amount', header: 'Số tiền chi trả cho CTV', ...NUM, sort: (v) => v.amount, cell: (v) => fmtVnd(v.amount), total: fmtVnd(totals.amount) },
    { key: 'pit', header: 'Khấu trừ TNCN', ...NUM, sort: (v) => v.pit, cell: (v) => fmtVnd(v.pit), total: fmtVnd(totals.pit) },
    { key: 'net', header: 'Thực nhận', align: 'right', sort: (v) => v.net, cell: (v) => fmtVnd(v.net), cellProps: () => ({ className: 'tabular-nums font-medium' }), total: fmtVnd(totals.net) },
    { key: 'period', header: 'Kỳ lương', cell: () => periodLabel(period) },
  ];
  const groupCols: DataColumn<CtvGroup>[] = [
    { key: 'name', header: 'Cộng tác viên', pinned: true, sort: (g) => g.name, cell: (g) => g.name, total: 'Grand Total' },
    { key: 'count', header: 'Ứng viên', ...NUM, sort: (g) => g.count, cell: (g) => g.count, total: views.length },
    { key: 'rate', header: 'Mức / UV', ...NUM, sort: (g) => g.rate, cell: (g) => fmtVnd(g.rate) },
    { key: 'amount', header: 'Số tiền chi trả cho CTV', ...NUM, sort: (g) => g.amount, cell: (g) => fmtVnd(g.amount), total: fmtVnd(totals.amount) },
    { key: 'pit', header: 'Khấu trừ TNCN', ...NUM, sort: (g) => g.pit, cell: (g) => fmtVnd(g.pit), total: fmtVnd(totals.pit) },
    { key: 'net', header: 'Thực nhận', align: 'right', sort: (g) => g.net, cell: (g) => fmtVnd(g.net), cellProps: () => ({ className: 'tabular-nums font-medium' }), total: fmtVnd(totals.net) },
  ];
  const canEdit = (r: FreelancerRow) => isAdmin && !busy && r.state !== 'paid_before' && !(locked && r.state === 'due');
  // CTV, Cờ, Ghi chú sửa trực tiếp nên không cho sắp xếp, để dòng không nhảy chỗ khi đang nhập.
  const recordCols: DataColumn<FreelancerRow>[] = [
    { key: 'code', header: 'Mã', sort: (r) => r.candidate_code, cell: (r) => (onOpenCandidate ? <button className={LINK_BTN} onClick={() => onOpenCandidate(r.record_id)}>{r.candidate_code}</button> : r.candidate_code) },
    { key: 'name', header: 'Ứng viên', pinned: true, sort: (r) => r.full_name, cell: (r) => <div className="whitespace-normal">{r.full_name}</div> },
    { key: 'site', header: 'Site', sort: (r) => r.site, cell: (r) => r.site },
    { key: 'ob_date', header: 'OBD', sort: (r) => r.ob_date, cell: (r) => displayDateVn(r.ob_date), cellProps: () => ({ className: 'tabular-nums' }) },
    { key: 'eligible_date', header: 'Đủ ngày', sort: (r) => r.eligible_date, cell: (r) => displayDateVn(r.eligible_date), cellProps: () => ({ className: 'tabular-nums' }) },
    { key: 'emp_status', header: 'Trạng thái NV', sort: (r) => r.emp_status, cell: (r) => <>{r.emp_status}{r.attrition_date ? ` (${displayDateVn(r.attrition_date)})` : ''}</> },
    {
      key: 'ctv', header: 'CTV',
      cell: (r) => (
        <select className={FIELD_SM} value={r.freelancer_id ?? ''} disabled={!canEdit(r)} onChange={(e) => saveRecord(r.record_id, { freelancer_id: e.target.value ? Number(e.target.value) : null })}>
          <option value="">—</option>
          {r.freelancer_id != null && !activeFl.some((x) => x.id === r.freelancer_id) && <option value={r.freelancer_id}>{flName.get(r.freelancer_id) ?? `#${r.freelancer_id}`}</option>}
          {activeFl.map((x) => <option key={x.id} value={x.id}>{x.phone ? `${x.name} · ${x.phone}` : x.name}</option>)}
        </select>
      ),
    },
    {
      key: 'flag', header: 'Cờ',
      cell: (r) => (
        <select className={FIELD_SM} value={r.flag} disabled={!canEdit(r)} onChange={(e) => saveRecord(r.record_id, { flag: e.target.value as FreelancerFlag })}>
          {FREELANCER_FLAGS.map((x) => <option key={x} value={x}>{x || (r.suggested ? `Theo gợi ý: ${r.suggested}` : '—')}</option>)}
        </select>
      ),
    },
    { key: 'state', header: 'Tình trạng', cell: (r) => <span className={`px-1.5 py-0.5 rounded-sm ${STATE_STYLE[r.state]}`}>{r.state === 'paid_before' ? `Đã trả ${periodLabel(r.period)}` : FREELANCER_STATE_LABELS[r.state]}</span> },
    { key: 'warnings', header: 'Lưu ý', cell: (r) => r.warnings.length > 0 && <div className="min-w-[160px] whitespace-normal">{r.warnings.map((w) => FREELANCER_WARNING_LABELS[w]).join('; ')}</div>, cellProps: () => ({ className: 'text-amber-700' }) },
    { key: 'note', header: 'Ghi chú', cell: (r) => <NoteCell value={r.note} disabled={!canEdit(r) && r.state !== 'paid_before'} onSave={(note) => saveRecord(r.record_id, { note })} /> },
  ];

  return (
    <div className="space-y-3">
      <div className={`${CARD} px-4 pt-5 pb-4 flex flex-wrap items-end gap-x-3 gap-y-5`}>
        <label className="fl block min-w-[11rem]">
          <span>Kỳ lương</span>
          <select className={FIELD_SM} value={period} onChange={(e) => { setPeriod(e.target.value); setAsof(defaultCutoff(e.target.value)); }}>
            {periodOptions.map((k) => <option key={k} value={k}>{periodLabel(k)}</option>)}
          </select>
        </label>
        {!locked && (
          <label className="fl block min-w-[11rem]">
            <span>Tính đến ngày</span>
            <input type="date" className={FIELD_SM} value={asof} onChange={(e) => setAsof(e.target.value)} />
          </label>
        )}
        <span className={`text-xs px-2 py-1 rounded-sm ${locked ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
          {locked ? `Đã chốt ngày ${displayDateVn(cur?.asof_date)}` : 'Đang mở'}
        </span>
        <span className="text-xs text-slate-600">{`Chu kỳ lương ${displayDateVn(cycleOf(period).from)} đến ${displayDateVn(cycleOf(period).to)}`}</span>
        <div className="flex-1" />
        <button className={BTN.outline} disabled={loading || busy} onClick={() => void reload()}><RefreshCw className="w-4 h-4" /> Tải lại</button>
        <button className={BTN.excel} disabled={loading || busy || !views.length} onClick={exportXlsx}><Download className="w-4 h-4" /> Xuất Excel</button>
        {isAdmin && !locked && (
          <button className={BTN.primary} disabled={loading || busy || !result?.lines.length} onClick={lock}><Lock className="w-4 h-4" /> Chốt kỳ</button>
        )}
        {isAdmin && locked && <button className={BTN.outline} disabled={busy} onClick={reopen}><LockOpen className="w-4 h-4" /> Mở lại</button>}
      </div>

      {notice && <Banner tone={notice.ok ? 'success' : 'error'}>{notice.text}</Banner>}
      {!result && <div className="text-xs px-3 py-2 rounded-sm bg-red-50 text-red-700">Ngày chốt không hợp lệ.</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Stat label="CTV được trả" value={String(groups.length)} />
        <Stat label="Ứng viên eligible" value={String(views.length)} />
        <Stat label="PIT" value={fmtVnd(totals.pit)} />
        <Stat label="Tổng Freelancer (gross / net)" value={`${fmtVnd(totals.amount)} / ${fmtVnd(totals.net)}`} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {([['period', `Theo CTV (${groups.length})`], ['records', `Hồ sơ (${result?.rows.length ?? 0})`], ['freelancers', `Danh sách CTV (${freelancers.length})`]] as [View, string][])
          .map(([v, l]) => <button key={v} className={view === v ? BTN.outlineOnSm : BTN.outlineSm} onClick={() => setView(v)}>{l}</button>)}
        {view === 'records' && (
          <select className={`${FIELD_SM} ml-2`} value={filter} onChange={(e) => setFilter(e.target.value as RecordFilter)}>
            <option value="open">Chưa trả</option>
            <option value="no_freelancer">Chưa gán CTV</option>
            <option value="due">Trả kỳ này</option>
            <option value="all">Tất cả</option>
          </select>
        )}
      </div>

      <div className="text-xs text-slate-500">
        {`Ứng viên đủ ${cfg.minDays} ngày lịch (OBD + ${cfg.minDays} ≤ ngày cuối chu kỳ lương) và chưa trả kỳ trước thì vào kỳ này. Mức / ứng viên theo số ứng viên của CTV trong kỳ, áp cho cả lô; PIT ${Math.round(cfg.pitRate * 100)}%.`}
      </div>

      {view === 'period' && (
        <div className={CARD}>
          <SortedTable<PeriodView> id="bonus_freelancer" rows={periodRows} columns={periodCols} rowKey={(v) => v.record_id ?? v.candidate_code} totals="bottom" loading={loading}
            failed={loadFailed ? { title: 'Không tải được dữ liệu bonus', onRetry: () => void reload() } : null}
            empty={{ title: 'Không có dữ liệu.' }} maxHeight="max(360px, calc(100dvh - 140px))" />
        </div>
      )}
      {view === 'period' && !loading && groups.length > 0 && (
        <div className={`${CARD} overflow-hidden max-w-3xl`}>
          <div className="px-3 py-2 text-xs font-semibold">{periodLabel(period)}</div>
          <SortedTable<CtvGroup> id="bonus_freelancer_groups" rows={groups} columns={groupCols} rowKey={(g) => g.freelancer_id} totals="bottom" empty={{ title: 'Không có dữ liệu.' }} />
        </div>
      )}

      {view === 'records' && (
        <div className={CARD}>
          <SortedTable<FreelancerRow> id="bonus_freelancer_records" rows={records} columns={recordCols} rowKey={(r) => r.record_id} loading={loading}
            failed={loadFailed ? { title: 'Không tải được dữ liệu bonus', onRetry: () => void reload() } : null}
            empty={{ title: 'Không có dữ liệu.' }} maxHeight="max(360px, calc(100dvh - 140px))" />
        </div>
      )}

      {view === 'freelancers' && <FreelancerList freelancers={freelancers} isAdmin={isAdmin} busy={busy} onSave={(f) => run(async () => { await bonusService.saveFreelancer(f); return 'Đã lưu CTV.'; })} />}
    </div>
  );
};

const FREELANCER_COLS: DataColumn<Freelancer>[] = [
  { key: 'name', header: 'Tên CTV', pinned: true, sort: (f) => f.name, cell: (f) => f.name },
  { key: 'phone', header: 'Số điện thoại', cell: (f) => f.phone },
  { key: 'region', header: 'Region', sort: (f) => f.region, cell: (f) => f.region },
  { key: 'note', header: 'Ghi chú', cell: (f) => <div className="whitespace-normal">{f.note}</div> },
  { key: 'active', header: 'Bật', sort: (f) => (f.active ? 0 : 1), cell: (f) => (f.active ? '✓' : '') },
];

/** Ô ghi chú: gõ xong rời ô mới lưu. */
const NoteCell: React.FC<{ value: string; disabled: boolean; onSave: (v: string) => void }> = ({ value, disabled, onSave }) => {
  const [note, setNote] = useState(value);
  useEffect(() => setNote(value), [value]);
  return <input className={`${FIELD_SM} w-40`} value={note} disabled={disabled} onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note.trim() !== value) onSave(note.trim()); }} />;
};

const EMPTY: Omit<Freelancer, 'id'> & { id: number | null } = { id: null, name: '', phone: '', region: '', note: '', active: true };

const FreelancerList: React.FC<{ freelancers: Freelancer[]; isAdmin: boolean; busy: boolean; onSave: (f: Omit<Freelancer, 'id'> & { id: number | null }) => Promise<boolean> }> = ({ freelancers, isAdmin, busy, onSave }) => {
  const [edit, setEdit] = useState<(Omit<Freelancer, 'id'> & { id: number | null }) | null>(null);
  const save = async () => {
    if (!edit || !edit.name.trim()) return;
    if (await onSave({ ...edit, name: edit.name.trim(), phone: edit.phone.trim(), note: edit.note.trim() })) setEdit(null);
  };
  return (
    <div className={`${CARD} p-3 space-y-2`}>
      <div className="text-xs text-slate-500">CTV không phải PIC, không có Emp ID. Mỗi CTV một dòng để đếm đúng số ứng viên / CTV; tắt CTV thì không còn trong danh sách chọn.</div>
      {isAdmin && !edit && <button className={BTN.outlineSm} onClick={() => setEdit({ ...EMPTY })}><Plus className="w-3.5 h-3.5" /> Thêm CTV</button>}
      {edit && (
        <div className="flex flex-wrap items-center gap-2 border border-slate-200 rounded-sm p-2">
          <input className={`${FIELD_SM} w-48`} placeholder="Tên CTV" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
          <input className={`${FIELD_SM} w-32`} placeholder="Số điện thoại" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
          <select className={FIELD_SM} value={edit.region} onChange={(e) => setEdit({ ...edit, region: e.target.value as Freelancer['region'] })}>
            <option value="">Region</option>
            {FREELANCER_REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <input className={`${FIELD_SM} w-48`} placeholder="Ghi chú" value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} />
          <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Bật</label>
          <button className={BTN.primary} disabled={busy || !edit.name.trim()} onClick={() => void save()}><Save className="w-3.5 h-3.5" /> Lưu</button>
          <button className={BTN.outlineSm} onClick={() => setEdit(null)}>Hủy</button>
        </div>
      )}
      <SortedTable<Freelancer> id="bonus_freelancer_list" rows={freelancers} columns={FREELANCER_COLS} rowKey={(f) => f.id} empty={{ title: 'Chưa có CTV nào.', compact: true }}
        actions={isAdmin ? (f) => [{ label: 'Sửa', icon: <Pencil className="w-3.5 h-3.5" />, quick: true, onClick: () => setEdit({ ...f }) }] : undefined}
        actionsLabel={(f) => `Thao tác: ${f.name}`} rowProps={(f) => ({ className: f.active ? '' : 'text-slate-500' })} />
    </div>
  );
};
