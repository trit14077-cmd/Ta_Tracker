// Task #8 – Referral bonus theo kỳ lương. Thay file "Referral Payment_<Mon>'<YYYY>.xlsx".
// Kỳ đang mở: tính từ hồ sơ + thông tin người giới thiệu (shared/bonus/referral.ts). Kỳ đã chốt: hiện ảnh chụp đã lưu.
import { BTN, FIELD_SM, LINK_BTN, CARD, Banner } from './ui.tsx';
import { ToneChip } from './StatusChip.tsx';
import { SortedTable, NUM, type DataColumn } from './DataTable.tsx';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download, Lock, LockOpen, Pencil, RefreshCw } from 'lucide-react';
import type { BonusLineInput } from '../../../shared/bonus/period.ts';
import { bonusService, type BonusLine, type BonusPeriod } from '../services/bonusService.ts';
import { gather } from '../../../shared/bonus/referralTemplate.ts';
import { vnTodayIso } from '../../../shared/cnbRules.ts';
import { displayDateVn, fmtVnd, isIsoDate, periodLabel, periodMonthRange, periodOfDate, periodShort, recentPeriodKeys, shiftPeriod, sumLines } from '../../../shared/bonus/period.ts';
import {
  REFERRAL_DEFAULT_RATES,
  REFERRAL_WARNING_LABELS,
  buildReferralPeriod,
  paymentStatusText,
  referralMom,
  referralRowsFromLines,
  suggestEligible,
  type ReferralRates,
  type ReferralRow,
  type ReferralSource,
  type YesNo,
} from '../../../shared/bonus/referral.ts';
import { Modal, confirmDialog, promptDialog } from './overlay.tsx';


const EligibleChip: React.FC<{ v: YesNo }> = ({ v }) => (
  <ToneChip tone={v === 'Yes' ? 'ok' : v === 'No' ? 'fail' : 'wait'}>{v || 'Chưa chọn'}</ToneChip>
);

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block space-y-1"><span className="text-xs text-slate-500">{label}</span>{children}</label>
);

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className={`${CARD} px-3 py-2`}><div className="text-xs text-slate-500">{label}</div><div className="text-sm font-semibold tabular-nums">{value}</div></div>
);

type EditState = Pick<ReferralSource, 'referrer_name' | 'referrer_emp_id' | 'referrer_rank' | 'referrer_dc' | 'referrer_status' | 'referrer_last_day'
  | 'disciplinary' | 'candidate_eligible' | 'referrer_eligible' | 'note'>;

const box = 'bg-white border border-line rounded-xl shadow-sm overflow-auto';

type PersonRow = { emp: string; name: string; dc: string; amount: number };
const People: React.FC<{ title: string; head: string; nameHead: string; rows: PersonRow[]; total: number }> = ({ title, head, nameHead, rows, total }) => (
  <div className={box}>
    <div className="px-3 py-2 text-xs font-semibold">{title}</div>
    <SortedTable<PersonRow> id="bonus_referral_people" rows={rows} rowKey={(g) => rows.indexOf(g)} totals="top" empty={{ title: 'Không có khoản nào.', compact: true }} columns={[
      { key: 'no', header: 'No', cell: (_, i) => i + 1, cellProps: () => ({ className: 'tabular-nums text-slate-500' }) },
      { key: 'emp', header: 'Employee ID', sort: (g) => g.emp, cell: (g) => g.emp || '—', cellProps: () => ({ className: 'font-mono' }) },
      { key: 'name', header: nameHead, pinned: true, sort: (g) => g.name, cell: (g) => <div className="whitespace-normal">{g.name}</div>, total: 'Total' },
      { key: 'dc', header: 'DC', sort: (g) => g.dc, cell: (g) => g.dc },
      { key: 'amount', header: head, ...NUM, sort: (g) => g.amount, cell: (g) => fmtVnd(g.amount), total: fmtVnd(total) },
    ]} />
  </div>
);

/** Bảng tính toán như file mẫu: 1. Summary (ứng viên / người giới thiệu / tổng) và 4. MoM Referral Performance. */
const ReferralCalc: React.FC<{ lines: BonusLineInput[]; period: string; periods: BonusPeriod[]; allLines: BonusLine[] }> = ({ lines, period, periods, allLines }) => {
  const cand = useMemo(() => gather(lines, 'candidate'), [lines]);
  const ref = useMemo(() => gather(lines, 'referrer'), [lines]);
  const tc = cand.reduce((s, g) => s + g.amount, 0);
  const tr = ref.reduce((s, g) => s + g.amount, 0);
  const mom = useMemo(() => {
    const locked = periods.filter((p) => p.status === 'da_chot' && p.period_key !== period)
      .map((p) => ({ period: p.period_key, lines: allLines.filter((l) => l.period_id === p.id) }));
    return referralMom([...locked, { period, lines }].sort((a, b) => a.period.localeCompare(b.period)));
  }, [periods, allLines, period, lines]);
  const mt = mom.reduce((s, r) => ({ hired: s.hired + r.hired, eligible: s.eligible + r.eligible, total: s.total + r.total }), { hired: 0, eligible: 0, total: 0 });
  return (
    <div className="space-y-3">
      <div className="text-xs font-semibold">{`1. REFERRAL BONUS SUMMARY - ${periodLabel(period)}`}</div>
      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-3">
        <People title="2. TOTAL BONUS (For referred candidate)" head="BONUS (For referred candidate)" nameHead="REFERRED CANDIDATE Name" rows={cand} total={tc} />
        <People title="3. TOTAL BONUS (For referring employee)" head="BONUS (For referring employee)" nameHead="REFERRING EMPLOYEE Name" rows={ref} total={tr} />
      </div>
      <div className={`${box} max-w-md`}>
        <table className="tbl min-w-full"><tbody>
          <tr><td className="px-3 py-1.5">TOTAL BONUS (For referred candidate)</td><td className="px-3 py-1.5 text-right tabular-nums">{fmtVnd(tc)}</td></tr>
          <tr className="border-t border-slate-100"><td className="px-3 py-1.5">TOTAL BONUS (For referring employee)</td><td className="px-3 py-1.5 text-right tabular-nums">{fmtVnd(tr)}</td></tr>
          <tr className="border-t border-slate-200 bg-slate-50 font-semibold"><td className="px-3 py-1.5">{`TOTAL REFFERRAL BONUS - ${periodLabel(period)}`}</td><td className="px-3 py-1.5 text-right tabular-nums">{fmtVnd(tc + tr)}</td></tr>
        </tbody></table>
      </div>
      <div className="text-xs font-semibold pt-2">4. MoM_Referral Performance</div>
      <div className={`${box} max-w-2xl`}>
        <SortedTable<(typeof mom)[number]> id="bonus_referral_mom" rows={mom} rowKey={(r) => r.period} totals="bottom" empty={{ title: 'Không có dữ liệu.' }} columns={[
          { key: 'month', header: 'Month', pinned: true, sort: (r) => r.period, cell: (r) => periodShort(r.period), total: 'Total Referral' },
          { key: 'hired', header: 'Hired', ...NUM, sort: (r) => r.hired, cell: (r) => r.hired, total: mt.hired },
          { key: 'eligible', header: 'Eligible for payment', ...NUM, sort: (r) => r.eligible, cell: (r) => r.eligible, total: mt.eligible },
          { key: 'pct', header: '% Eligible', ...NUM, sort: (r) => r.pctEligible, cell: (r) => `${Math.round(r.pctEligible * 100)}%`, total: `${mt.hired ? Math.round((mt.eligible / mt.hired) * 100) : 0}%` },
          { key: 'total', header: 'Referral Bonus', ...NUM, sort: (r) => r.total, cell: (r) => fmtVnd(r.total), total: fmtVnd(mt.total) },
        ]} />
      </div>
    </div>
  );
};

const EditModal: React.FC<{ row: ReferralRow; onClose: () => void; onSaved: () => void }> = ({ row, onClose, onSaved }) => {
  const [f, setF] = useState<EditState>({
    referrer_name: row.referrer_name, referrer_emp_id: row.referrer_emp_id, referrer_rank: row.referrer_rank, referrer_dc: row.referrer_dc,
    referrer_status: row.referrer_status, referrer_last_day: row.referrer_last_day, disciplinary: row.disciplinary,
    candidate_eligible: row.candidate_eligible, referrer_eligible: row.referrer_eligible, note: row.note,
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const candLocked = row.candidate_state === 'paid_before';
  const refLocked = row.referrer_state === 'paid_before';
  const set = <K extends keyof EditState>(k: K, v: EditState[K]) => setF((o) => ({ ...o, [k]: v }));
  const hint = suggestEligible({ ...row, ...f });

  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      await bonusService.saveReferral(row.record_id, { ...f, referrer_last_day: f.referrer_last_day || null });
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} title="Thông tin Referral" subtitle={<>{row.candidate_code} · {row.full_name} · {row.dc}</>} bodyClassName="space-y-3 p-5">
<fieldset disabled={refLocked} className="grid grid-cols-2 gap-2">
          <Field label="Người giới thiệu"><input className={`${FIELD_SM} w-full`} value={f.referrer_name} onChange={(e) => set('referrer_name', e.target.value)} /></Field>
          <Field label="Mã nhân viên người giới thiệu"><input className={`${FIELD_SM} w-full`} value={f.referrer_emp_id} onChange={(e) => set('referrer_emp_id', e.target.value)} /></Field>
          <Field label="Rank người giới thiệu"><input className={`${FIELD_SM} w-full`} value={f.referrer_rank} onChange={(e) => set('referrer_rank', e.target.value)} /></Field>
          <Field label="DC người giới thiệu"><input className={`${FIELD_SM} w-full`} value={f.referrer_dc} onChange={(e) => set('referrer_dc', e.target.value)} /></Field>
          <Field label="Tình trạng người giới thiệu">
            <select className={`${FIELD_SM} w-full`} value={f.referrer_status} onChange={(e) => set('referrer_status', e.target.value)}>
              <option value="">—</option><option value="Active">Active</option><option value="Resigned">Resigned</option>
            </select>
          </Field>
          <Field label="Ngày làm việc cuối (người giới thiệu)">
            <input type="date" className={`${FIELD_SM} w-full`} value={f.referrer_last_day ?? ''} onChange={(e) => set('referrer_last_day', e.target.value || null)} />
          </Field>
        </fieldset>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Eligible – ứng viên">
            <select className={`${FIELD_SM} w-full`} disabled={candLocked} value={f.candidate_eligible} onChange={(e) => set('candidate_eligible', e.target.value as YesNo)}>
              <option value="">Chưa chọn</option><option value="Yes">Yes</option><option value="No">No</option>
            </select>
          </Field>
          <Field label="Eligible – người giới thiệu">
            <select className={`${FIELD_SM} w-full`} disabled={refLocked} value={f.referrer_eligible} onChange={(e) => set('referrer_eligible', e.target.value as YesNo)}>
              <option value="">Chưa chọn</option><option value="Yes">Yes</option><option value="No">No</option>
            </select>
          </Field>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={f.disciplinary} onChange={(e) => set('disciplinary', e.target.checked)} />
          <span>Có vi phạm kỷ luật</span>
        </label>
        <Field label="Ghi chú (Remark)"><input className={`${FIELD_SM} w-full`} maxLength={500} value={f.note} onChange={(e) => set('note', e.target.value)} /></Field>
        {(hint.candidate === 'No' || hint.referrer === 'No') && (
          <div className="text-xs text-amber-700 flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{hint.candidate === 'No' ? 'Gợi ý: chọn No cho ứng viên.' : 'Gợi ý: chọn No cho người giới thiệu.'}</span>
            <button className={LINK_BTN} onClick={() => setF((o) => ({
              ...o,
              candidate_eligible: !candLocked && hint.candidate === 'No' ? 'No' : o.candidate_eligible,
              referrer_eligible: !refLocked && hint.referrer === 'No' ? 'No' : o.referrer_eligible,
            }))}>Áp dụng gợi ý</button>
          </div>
        )}
        {(candLocked || refLocked) && <div className="text-xs text-slate-500">Phần đã chốt ở kỳ trước không sửa được.</div>}
        {err && <div className="text-xs text-red-600">{err}</div>}
        <div className="flex justify-end gap-2">
          <button className={BTN.outlineSm} onClick={onClose}>Hủy</button>
          <button className={BTN.primary} disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        </div>
</Modal>
  );
};

export const BonusReferralPanel: React.FC<{ isAdmin: boolean; onOpenCandidate?: (id: number) => void }> = ({ isAdmin, onOpenCandidate }) => {
  const today = vnTodayIso();
  const thisPeriod = periodOfDate(today);
  const periodOptions = useMemo(() => [shiftPeriod(thisPeriod, 1), ...recentPeriodKeys(12, thisPeriod)], [thisPeriod]);
  const [period, setPeriod] = useState(thisPeriod);
  const [asof, setAsof] = useState(today);
  const [periods, setPeriods] = useState<BonusPeriod[]>([]);
  const [lines, setLines] = useState<BonusLine[]>([]);
  const [sources, setSources] = useState<ReferralSource[]>([]);
  const [rates, setRates] = useState<ReferralRates>(REFERRAL_DEFAULT_RATES);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [show, setShow] = useState<'period' | 'pending' | 'calc'>('period');
  const [editing, setEditing] = useState<ReferralRow | null>(null);
  const [q, setQ] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const [ps, rt, src] = await Promise.all([
        bonusService.periods('referral'),
        bonusService.referralRates(),
        bonusService.referralSources(periodMonthRange(shiftPeriod(period, -12)).from),
      ]);
      const locked = ps.filter((p) => p.status === 'da_chot');
      setPeriods(ps);
      setRates(rt);
      setSources(src);
      setLines(await bonusService.lines(locked.map((p) => p.id)));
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
  const curLines = useMemo(() => (cur && locked ? lines.filter((l) => l.period_id === cur.id) : []), [cur, locked, lines]);

  const result = useMemo(() => {
    if (locked) {
      const rows = referralRowsFromLines(curLines, period);
      const s = sumLines(curLines);
      const cand = curLines.filter((l) => l.part === 'candidate');
      return {
        rows, pending: [] as ReferralRow[], lines: curLines,
        totals: {
          candidate: sumLines(cand).amount, referrer: s.amount - sumLines(cand).amount, total: s.amount,
          hired: cand.length, eligible: cand.filter((l) => l.amount > 0).length,
        },
      };
    }
    return buildReferralPeriod(sources, bonusService.referralPaid(periods, lines), period, rates);
  }, [locked, curLines, sources, periods, lines, period, rates]);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setNotice(null);
    try {
      setNotice({ ok: true, text: await fn() });
      await reload();
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const lock = async () => {
    if (!isIsoDate(asof)) { setNotice({ ok: false, text: 'Ngày chốt không hợp lệ.' }); return; }
    if (!(await confirmDialog(`Chốt ${periodLabel(period)}: ${result.rows.length} hồ sơ, tổng ${fmtVnd(result.totals.total)} đ?`))) return;
    void run(async () => {
      const r = await bonusService.lock('referral', period, asof, result.lines);
      return `Đã chốt kỳ: ${r.count} khoản, tổng ${fmtVnd(r.total)} đ.`;
    });
  };
  const reopen = async () => {
    const reason = await promptDialog('Lý do mở lại kỳ (bắt buộc):', '', { type: 'multiline' });
    if (reason == null) return;
    void run(async () => { await bonusService.reopen('referral', period, reason); return 'Đã mở lại kỳ.'; });
  };
  const exportXlsx = () => void run(async () => {
    await bonusService.exportReferral(period, result.rows, result.lines, periods, lines);
    return 'Đã tải file Excel.';
  });

  const needle = q.trim().toLowerCase();
  const list = (show === 'period' ? result.rows : result.pending).filter((r) => !needle
    || [r.candidate_code, r.full_name, r.emp_id, r.dc, r.referrer_name, r.referrer_emp_id].some((t) => String(t ?? '').toLowerCase().includes(needle)));

  type ReferralItem = (typeof list)[number];
  const UV = { group: 'UVDGT', groupTitle: 'THÔNG TIN ỨNG VIÊN ĐƯỢC GIỚI THIỆU (UVDGT)' };
  const NV = { group: 'NVGT', groupTitle: 'THÔNG TIN NHÂN VIÊN GIỚI THIỆU (NVGT)' };
  const date = { cellProps: () => ({ className: 'tabular-nums' }) };
  const mono = { cellProps: () => ({ className: 'font-mono' }) };
  const hasRef = (r: ReferralItem) => !!(r.referrer_name || r.referrer_emp_id);
  const cols: DataColumn<ReferralItem>[] = [
    { key: 'no', header: 'STT', cell: (_, i) => i + 1, cellProps: () => ({ className: 'tabular-nums text-slate-500' }) },
    { key: 'region', header: 'Region', sort: (r) => r.region, cell: (r) => r.region },
    { key: 'dc', header: 'Site', sort: (r) => r.dc, cell: (r) => r.dc },
    {
      key: 'c_name', header: 'Họ tên ứng viên', ...UV, pinned: true, sort: (r) => r.full_name,
      cell: (r) => (onOpenCandidate ? <button className={`${LINK_BTN} whitespace-normal text-left`} title={r.candidate_code} onClick={() => onOpenCandidate(r.record_id)}>{r.full_name}</button> : r.full_name),
    },
    { key: 'c_emp', header: 'MSNV', ...UV, ...mono, sort: (r) => r.emp_id, cell: (r) => r.emp_id || '—' },
    { key: 'c_rank', header: 'Rank', ...UV, sort: (r) => r.rank, cell: (r) => r.rank },
    { key: 'c_ob', header: 'Ngày nhận việc', ...UV, ...date, sort: (r) => r.ob_date, cell: (r) => displayDateVn(r.ob_date) },
    { key: 'c_status', header: 'Trạng thái', ...UV, sort: (r) => r.emp_status || 'Active', cell: (r) => r.emp_status || 'Active' },
    { key: 'c_resign', header: 'Xin nghỉ việc', ...UV, cell: (r) => (r.emp_status === 'Resigned' || r.attrition_date ? 'Yes' : 'No') },
    { key: 'c_disc', header: 'Vi phạm kỷ luật', ...UV, cell: (r) => (r.disciplinary ? 'Yes' : 'No') },
    { key: 'c_last', header: 'Ngày nghỉ việc', ...UV, ...date, sort: (r) => r.attrition_date, cell: (r) => displayDateVn(r.attrition_date) },
    { key: 'c_ok', header: 'Đủ điều kiện', ...UV, sort: (r) => r.candidate_eligible, cell: (r) => <EligibleChip v={r.candidate_eligible} /> },
    { key: 'c_amount', header: 'THƯỞNG UVDGT', ...UV, ...NUM, sort: (r) => (r.candidate_state === 'pending' ? null : r.candidate_amount), cell: (r) => (r.candidate_state === 'pending' ? '' : fmtVnd(r.candidate_amount)) },
    { key: 'c_pay', header: 'Tình trạng thanh toán', ...UV, cell: (r) => paymentStatusText(r.candidate_state, r.candidate_period, r.candidate_amount) },
    { key: 'r_name', header: 'Họ tên NGT', ...NV, sort: (r) => r.referrer_name, cell: (r) => r.referrer_name || <span className="text-red-600">Chưa nhập</span> },
    { key: 'r_emp', header: 'MSNV', ...NV, ...mono, sort: (r) => r.referrer_emp_id, cell: (r) => r.referrer_emp_id || '—' },
    { key: 'r_rank', header: 'Rank', ...NV, sort: (r) => r.referrer_rank, cell: (r) => r.referrer_rank },
    { key: 'r_status', header: 'Trạng thái', ...NV, cell: (r) => (hasRef(r) ? (r.referrer_status || 'Active') : '') },
    { key: 'r_resign', header: 'Xin nghỉ việc', ...NV, cell: (r) => (hasRef(r) ? (r.referrer_status === 'Resigned' || r.referrer_last_day ? 'Yes' : 'No') : '') },
    { key: 'r_last', header: 'Ngày nghỉ việc', ...NV, ...date, sort: (r) => r.referrer_last_day, cell: (r) => displayDateVn(r.referrer_last_day) },
    { key: 'r_ok', header: 'Đủ điều kiện', ...NV, sort: (r) => r.referrer_eligible, cell: (r) => <EligibleChip v={r.referrer_eligible} /> },
    { key: 'r_amount', header: 'THƯỞNG NVGT', ...NV, ...NUM, sort: (r) => (r.referrer_state === 'pending' ? null : r.referrer_amount), cell: (r) => (r.referrer_state === 'pending' ? '' : fmtVnd(r.referrer_amount)) },
    { key: 'r_pay', header: 'Tình trạng thanh toán', ...NV, cell: (r) => paymentStatusText(r.referrer_state, r.referrer_period, r.referrer_amount) },
    { key: 'note', header: 'Note', cell: (r) => r.note && <div className="min-w-[160px] whitespace-normal">{r.note}</div> },
    { key: 'warnings', header: 'Lưu ý', cell: (r) => r.warnings.length > 0 && <div className="min-w-[180px] whitespace-normal">{r.warnings.map((w) => REFERRAL_WARNING_LABELS[w]).join('; ')}</div>, cellProps: () => ({ className: 'text-amber-700' }) },
  ];

  return (
    <div className="space-y-3">
      <div className={`${CARD} px-4 pt-5 pb-4 flex flex-wrap items-end gap-x-3 gap-y-5`}>
        <label className="fl block min-w-[11rem]">
          <span>Kỳ lương</span>
          <select className={FIELD_SM} value={period} onChange={(e) => setPeriod(e.target.value)}>
            {periodOptions.map((k) => <option key={k} value={k}>{periodLabel(k)}</option>)}
          </select>
        </label>
        {!locked && (
          <label className="fl block min-w-[11rem]">
            <span>Ngày chốt</span>
            <input type="date" className={FIELD_SM} value={asof} onChange={(e) => setAsof(e.target.value)} />
          </label>
        )}
        <span className={`text-xs px-2 py-1 rounded-sm ${locked ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
          {locked ? `Đã chốt ngày ${displayDateVn(cur?.asof_date)}` : 'Đang mở'}
        </span>
        <div className="flex-1" />
        <button className={BTN.outline} disabled={loading || busy} onClick={() => void reload()}><RefreshCw className="w-4 h-4" /> Tải lại</button>
        <button className={BTN.excel} disabled={loading || busy || !result.rows.length} onClick={exportXlsx}><Download className="w-4 h-4" /> Xuất Excel</button>
        {isAdmin && !locked && (
          <button className={BTN.primary} disabled={loading || busy || !result.lines.length} onClick={lock}><Lock className="w-4 h-4" /> Chốt kỳ</button>
        )}
        {isAdmin && locked && (
          <button className={BTN.outline} disabled={busy} onClick={reopen}><LockOpen className="w-4 h-4" /> Mở lại</button>
        )}
      </div>

      {notice && <Banner tone={notice.ok ? 'success' : 'error'}>{notice.text}</Banner>}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        <Stat label="Hồ sơ vào kỳ" value={String(result.totals.hired)} />
        <Stat label="Eligible" value={String(result.totals.eligible)} />
        <Stat label="Tiền ứng viên" value={fmtVnd(result.totals.candidate)} />
        <Stat label="Tiền người giới thiệu" value={fmtVnd(result.totals.referrer)} />
        <Stat label="Tổng Referral" value={fmtVnd(result.totals.total)} />
      </div>

      <div className="flex items-center gap-2">
        <button className={show === 'period' ? BTN.outlineOnSm : BTN.outlineSm} onClick={() => setShow('period')}>
          {`Vào kỳ (${result.rows.length})`}
        </button>
        <button className={show === 'calc' ? BTN.outlineOnSm : BTN.outlineSm} onClick={() => setShow('calc')}>
          Tính toán
        </button>
        {!locked && (
          <button className={show === 'pending' ? BTN.outlineOnSm : BTN.outlineSm} onClick={() => setShow('pending')}>
            {`Chờ xác nhận Eligible (${result.pending.length})`}
          </button>
        )}
        <input className={`${FIELD_SM} ml-auto w-56`} placeholder="Tìm mã, tên, Emp ID, DC…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {show === 'calc' && <ReferralCalc lines={result.lines} period={period} periods={periods} allLines={lines} />}
      <div className={`${CARD} ${show === 'calc' ? 'hidden' : ''}`}>
        <SortedTable<ReferralItem> id="bonus_referral" rows={list} columns={cols} rowKey={(r) => r.record_id} loading={loading}
          failed={loadFailed ? { title: 'Không tải được dữ liệu bonus', onRetry: () => void reload() } : null}
          empty={{ title: 'Không có hồ sơ.' }} maxHeight="max(360px, calc(100dvh - 140px))"
          actions={isAdmin && !locked ? (r) => [{ label: 'Sửa', icon: <Pencil className="w-3.5 h-3.5" />, quick: true, onClick: () => setEditing(r) }] : undefined}
          actionsLabel={(r) => `Thao tác: ${r.full_name}`} />
      </div>
      <p className="text-xs text-slate-500">
        Danh sách: hồ sơ nguồn Referrals đã Joined trong 12 tháng gần đây. Ứng viên Eligible = Yes được thưởng; người giới thiệu chỉ được khi cả hai Eligible = Yes. Mức tiền đổi ở tab Cấu hình.
      </p>
      {editing && <EditModal row={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
    </div>
  );
};
