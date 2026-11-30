// Task #8 – Referral bonus theo kỳ lương. Thay file "Referral Payment_<Mon>'<YYYY>.xlsx".
// Kỳ đang mở: tính từ hồ sơ + thông tin người giới thiệu (shared/bonus/referral.ts). Kỳ đã chốt: hiện ảnh chụp đã lưu.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download, Lock, LockOpen, Pencil, RefreshCw, X } from 'lucide-react';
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

const btn = 'inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md border disabled:opacity-40';
const input = 'w-full border border-slate-300 rounded px-2 py-1 text-xs';

const EligibleChip: React.FC<{ v: YesNo }> = ({ v }) => (
  <span className={`px-1.5 rounded text-[11px] ${v === 'Yes' ? 'bg-emerald-50 text-emerald-700' : v === 'No' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'}`}>
    {v || 'Chưa chọn'}
  </span>
);

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block space-y-1"><span className="text-[11px] text-slate-500">{label}</span>{children}</label>
);

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="bg-white border border-slate-200 rounded-lg px-3 py-2"><div className="text-[11px] text-slate-500">{label}</div><div className="text-sm font-semibold tabular-nums">{value}</div></div>
);

type EditState = Pick<ReferralSource, 'referrer_name' | 'referrer_emp_id' | 'referrer_rank' | 'referrer_dc' | 'referrer_status' | 'referrer_last_day'
  | 'disciplinary' | 'candidate_eligible' | 'referrer_eligible' | 'note'>;

const th = 'px-3 py-2 font-medium whitespace-nowrap bg-slate-50 text-slate-600';
const box = 'bg-white border border-slate-200 rounded-lg overflow-auto';

type PersonRow = { emp: string; name: string; dc: string; amount: number };
const People: React.FC<{ title: string; head: string; nameHead: string; rows: PersonRow[]; total: number }> = ({ title, head, nameHead, rows, total }) => (
  <div className={box}>
    <div className="px-3 py-2 text-xs font-semibold">{title}</div>
    <table className="min-w-full text-xs">
      <thead><tr>{['No', 'Employee ID', nameHead, 'DC', head].map((h, i) => <th key={i} className={`${th} ${i === 4 ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
      <tbody>
        <tr className="border-t border-slate-200 bg-slate-50 font-semibold"><td colSpan={4} className="px-3 py-1.5 text-right">Total</td><td className="px-3 py-1.5 text-right tabular-nums">{fmtVnd(total)}</td></tr>
        {!rows.length && <tr><td colSpan={5} className="px-3 py-4 text-center text-slate-500">Không có khoản nào.</td></tr>}
        {rows.map((g, i) => (
          <tr key={i} className="border-t border-slate-100">
            <td className="px-3 py-1.5 tabular-nums text-slate-500">{i + 1}</td>
            <td className="px-3 py-1.5 font-mono">{g.emp || '—'}</td>
            <td className="px-3 py-1.5 whitespace-nowrap">{g.name}</td>
            <td className="px-3 py-1.5 whitespace-nowrap">{g.dc}</td>
            <td className="px-3 py-1.5 text-right tabular-nums">{fmtVnd(g.amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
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
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        <People title="2. TOTAL BONUS (For referred candidate)" head="BONUS (For referred candidate)" nameHead="REFERRED CANDIDATE Name" rows={cand} total={tc} />
        <People title="3. TOTAL BONUS (For referring employee)" head="BONUS (For referring employee)" nameHead="REFERRING EMPLOYEE Name" rows={ref} total={tr} />
      </div>
      <div className={`${box} max-w-md`}>
        <table className="min-w-full text-xs"><tbody>
          <tr><td className="px-3 py-1.5">TOTAL BONUS (For referred candidate)</td><td className="px-3 py-1.5 text-right tabular-nums">{fmtVnd(tc)}</td></tr>
          <tr className="border-t border-slate-100"><td className="px-3 py-1.5">TOTAL BONUS (For referring employee)</td><td className="px-3 py-1.5 text-right tabular-nums">{fmtVnd(tr)}</td></tr>
          <tr className="border-t border-slate-200 bg-slate-50 font-semibold"><td className="px-3 py-1.5">{`TOTAL REFFERRAL BONUS - ${periodLabel(period)}`}</td><td className="px-3 py-1.5 text-right tabular-nums">{fmtVnd(tc + tr)}</td></tr>
        </tbody></table>
      </div>
      <div className="text-xs font-semibold pt-2">4. MoM_Referral Performance</div>
      <div className={`${box} max-w-2xl`}>
        <table className="min-w-full text-xs">
          <thead><tr>{['Month', 'Hired', 'Eligible for payment', '% Eligible', 'Referral Bonus'].map((h, i) => <th key={i} className={`${th} ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
          <tbody>
            {mom.map((r) => (
              <tr key={r.period} className="border-t border-slate-100">
                <td className="px-3 py-1.5">{periodShort(r.period)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{r.hired}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{r.eligible}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{`${Math.round(r.pctEligible * 100)}%`}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{fmtVnd(r.total)}</td>
              </tr>
            ))}
            <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
              <td className="px-3 py-1.5">Total Referral</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{mt.hired}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{mt.eligible}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{`${mt.hired ? Math.round((mt.eligible / mt.hired) * 100) : 0}%`}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{fmtVnd(mt.total)}</td>
            </tr>
          </tbody>
        </table>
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
    <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-lg shadow-xl w-full max-w-xl p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <div>
            <div className="text-sm font-semibold">Thông tin Referral</div>
            <div className="text-xs text-slate-500">{row.candidate_code} · {row.full_name} · {row.dc}</div>
          </div>
          <button className="p-1 text-slate-400 hover:text-slate-700" onClick={onClose} aria-label="Đóng"><X className="w-4 h-4" /></button>
        </div>
        <fieldset disabled={refLocked} className="grid grid-cols-2 gap-2">
          <Field label="Người giới thiệu"><input className={input} value={f.referrer_name} onChange={(e) => set('referrer_name', e.target.value)} /></Field>
          <Field label="Mã nhân viên người giới thiệu"><input className={input} value={f.referrer_emp_id} onChange={(e) => set('referrer_emp_id', e.target.value)} /></Field>
          <Field label="Rank người giới thiệu"><input className={input} value={f.referrer_rank} onChange={(e) => set('referrer_rank', e.target.value)} /></Field>
          <Field label="DC người giới thiệu"><input className={input} value={f.referrer_dc} onChange={(e) => set('referrer_dc', e.target.value)} /></Field>
          <Field label="Tình trạng người giới thiệu">
            <select className={input} value={f.referrer_status} onChange={(e) => set('referrer_status', e.target.value)}>
              <option value="">—</option><option value="Active">Active</option><option value="Resigned">Resigned</option>
            </select>
          </Field>
          <Field label="Ngày làm việc cuối (người giới thiệu)">
            <input type="date" className={input} value={f.referrer_last_day ?? ''} onChange={(e) => set('referrer_last_day', e.target.value || null)} />
          </Field>
        </fieldset>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Eligible – ứng viên">
            <select className={input} disabled={candLocked} value={f.candidate_eligible} onChange={(e) => set('candidate_eligible', e.target.value as YesNo)}>
              <option value="">Chưa chọn</option><option value="Yes">Yes</option><option value="No">No</option>
            </select>
          </Field>
          <Field label="Eligible – người giới thiệu">
            <select className={input} disabled={refLocked} value={f.referrer_eligible} onChange={(e) => set('referrer_eligible', e.target.value as YesNo)}>
              <option value="">Chưa chọn</option><option value="Yes">Yes</option><option value="No">No</option>
            </select>
          </Field>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={f.disciplinary} onChange={(e) => set('disciplinary', e.target.checked)} />
          <span>Có vi phạm kỷ luật</span>
        </label>
        <Field label="Ghi chú (Remark)"><input className={input} maxLength={500} value={f.note} onChange={(e) => set('note', e.target.value)} /></Field>
        {(hint.candidate === 'No' || hint.referrer === 'No') && (
          <div className="text-xs text-amber-700 flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{hint.candidate === 'No' ? 'Gợi ý: chọn No cho ứng viên.' : 'Gợi ý: chọn No cho người giới thiệu.'}</span>
            <button className="underline" onClick={() => setF((o) => ({
              ...o,
              candidate_eligible: !candLocked && hint.candidate === 'No' ? 'No' : o.candidate_eligible,
              referrer_eligible: !refLocked && hint.referrer === 'No' ? 'No' : o.referrer_eligible,
            }))}>Áp dụng gợi ý</button>
          </div>
        )}
        {(candLocked || refLocked) && <div className="text-xs text-slate-500">Phần đã chốt ở kỳ trước không sửa được.</div>}
        {err && <div className="text-xs text-red-600">{err}</div>}
        <div className="flex justify-end gap-2">
          <button className={`${btn} border-slate-300`} onClick={onClose}>Hủy</button>
          <button className={`${btn} border-[#0B5FFF] bg-[#0B5FFF] text-white`} disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        </div>
      </div>
    </div>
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
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [show, setShow] = useState<'period' | 'pending' | 'calc'>('period');
  const [editing, setEditing] = useState<ReferralRow | null>(null);
  const [q, setQ] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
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

  const lock = () => {
    if (!isIsoDate(asof)) { setNotice({ ok: false, text: 'Ngày chốt không hợp lệ.' }); return; }
    if (!window.confirm(`Chốt ${periodLabel(period)}: ${result.rows.length} hồ sơ, tổng ${fmtVnd(result.totals.total)} đ?`)) return;
    void run(async () => {
      const r = await bonusService.lock('referral', period, asof, result.lines);
      return `Đã chốt kỳ: ${r.count} khoản, tổng ${fmtVnd(r.total)} đ.`;
    });
  };
  const reopen = () => {
    const reason = window.prompt('Lý do mở lại kỳ (bắt buộc):', '');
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

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs space-y-1 block">
          <span className="text-slate-500 block">Kỳ lương</span>
          <select className="border border-slate-300 rounded px-2 py-1 text-xs" value={period} onChange={(e) => setPeriod(e.target.value)}>
            {periodOptions.map((k) => <option key={k} value={k}>{periodLabel(k)}</option>)}
          </select>
        </label>
        {!locked && (
          <label className="text-xs space-y-1 block">
            <span className="text-slate-500 block">Ngày chốt</span>
            <input type="date" className="border border-slate-300 rounded px-2 py-1 text-xs" value={asof} onChange={(e) => setAsof(e.target.value)} />
          </label>
        )}
        <span className={`text-xs px-2 py-1 rounded ${locked ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
          {locked ? `Đã chốt ngày ${displayDateVn(cur?.asof_date)}` : 'Đang mở'}
        </span>
        <div className="flex-1" />
        <button className={`${btn} border-slate-300`} disabled={loading || busy} onClick={() => void reload()}><RefreshCw className="w-3.5 h-3.5" /> Tải lại</button>
        <button className={`${btn} border-slate-300`} disabled={loading || busy || !result.rows.length} onClick={exportXlsx}><Download className="w-3.5 h-3.5" /> Xuất Excel</button>
        {isAdmin && !locked && (
          <button className={`${btn} border-[#0B5FFF] bg-[#0B5FFF] text-white`} disabled={loading || busy || !result.lines.length} onClick={lock}><Lock className="w-3.5 h-3.5" /> Chốt kỳ</button>
        )}
        {isAdmin && locked && (
          <button className={`${btn} border-slate-300`} disabled={busy} onClick={reopen}><LockOpen className="w-3.5 h-3.5" /> Mở lại</button>
        )}
      </div>

      {notice && <div className={`text-xs px-3 py-2 rounded ${notice.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{notice.text}</div>}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        <Stat label="Hồ sơ vào kỳ" value={String(result.totals.hired)} />
        <Stat label="Eligible" value={String(result.totals.eligible)} />
        <Stat label="Tiền ứng viên" value={fmtVnd(result.totals.candidate)} />
        <Stat label="Tiền người giới thiệu" value={fmtVnd(result.totals.referrer)} />
        <Stat label="Tổng Referral" value={fmtVnd(result.totals.total)} />
      </div>

      <div className="flex items-center gap-2">
        <button className={`${btn} ${show === 'period' ? 'border-[#0B5FFF] text-[#0B5FFF]' : 'border-slate-300'}`} onClick={() => setShow('period')}>
          {`Vào kỳ (${result.rows.length})`}
        </button>
        <button className={`${btn} ${show === 'calc' ? 'border-[#0B5FFF] text-[#0B5FFF]' : 'border-slate-300'}`} onClick={() => setShow('calc')}>
          Tính toán
        </button>
        {!locked && (
          <button className={`${btn} ${show === 'pending' ? 'border-[#0B5FFF] text-[#0B5FFF]' : 'border-slate-300'}`} onClick={() => setShow('pending')}>
            {`Chờ xác nhận Eligible (${result.pending.length})`}
          </button>
        )}
        <input className="ml-auto border border-slate-300 rounded px-2 py-1 text-xs w-56" placeholder="Tìm mã, tên, Emp ID, DC…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {show === 'calc' && <ReferralCalc lines={result.lines} period={period} periods={periods} allLines={lines} />}
      <div className={`bg-white border border-slate-200 rounded-lg overflow-auto ${show === 'calc' ? 'hidden' : ''}`}>
        <table className="min-w-full text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr className="border-b border-slate-200">
              <th colSpan={3} className="px-3 py-1.5" />
              <th colSpan={11} className="px-3 py-1.5 text-center font-semibold bg-sky-50 border-l border-slate-200">THÔNG TIN ỨNG VIÊN ĐƯỢC GIỚI THIỆU (UVDGT)</th>
              <th colSpan={9} className="px-3 py-1.5 text-center font-semibold bg-amber-50 border-l border-slate-200">THÔNG TIN NHÂN VIÊN GIỚI THIỆU (NVGT)</th>
              <th colSpan={3} className="px-3 py-1.5" />
            </tr>
            <tr>
              {['STT', 'Region', 'Site',
                'Họ tên ứng viên', 'MSNV', 'Rank', 'Ngày nhận việc', 'Trạng thái', 'Xin nghỉ việc', 'Vi phạm kỷ luật', 'Ngày nghỉ việc', 'Đủ điều kiện', 'THƯỞNG UVDGT', 'Tình trạng thanh toán',
                'Họ tên NGT', 'MSNV', 'Rank', 'Trạng thái', 'Xin nghỉ việc', 'Ngày nghỉ việc', 'Đủ điều kiện', 'THƯỞNG NVGT', 'Tình trạng thanh toán',
                'Note', 'Lưu ý', '']
                .map((h, i) => <th key={i} className={`px-3 py-2 text-left font-medium whitespace-nowrap ${i === 3 || i === 14 ? 'border-l border-slate-200' : ''} ${h.startsWith('THƯỞNG') ? 'text-right' : ''}`}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={26} className="px-3 py-6 text-center text-slate-500">Đang tải…</td></tr>}
            {!loading && !list.length && <tr><td colSpan={26} className="px-3 py-6 text-center text-slate-500">Không có hồ sơ.</td></tr>}
            {!loading && list.map((r, idx) => {
              const candResigned = r.emp_status === 'Resigned' || !!r.attrition_date;
              const refResigned = r.referrer_status === 'Resigned' || !!r.referrer_last_day;
              const hasRef = !!(r.referrer_name || r.referrer_emp_id);
              return (
                <tr key={r.record_id} className="border-t border-slate-100">
                  <td className="px-3 py-1.5 tabular-nums text-slate-500">{idx + 1}</td>
                  <td className="px-3 py-1.5 whitespace-nowrap">{r.region}</td>
                  <td className="px-3 py-1.5 whitespace-nowrap">{r.dc}</td>
                  <td className="px-3 py-1.5 whitespace-nowrap border-l border-slate-100">
                    {onOpenCandidate ? <button className="text-[#0B5FFF] hover:underline" title={r.candidate_code} onClick={() => onOpenCandidate(r.record_id)}>{r.full_name}</button> : r.full_name}
                  </td>
                  <td className="px-3 py-1.5 font-mono">{r.emp_id || '—'}</td>
                  <td className="px-3 py-1.5 whitespace-nowrap">{r.rank}</td>
                  <td className="px-3 py-1.5 tabular-nums whitespace-nowrap">{displayDateVn(r.ob_date)}</td>
                  <td className="px-3 py-1.5">{r.emp_status || 'Active'}</td>
                  <td className="px-3 py-1.5">{candResigned ? 'Yes' : 'No'}</td>
                  <td className="px-3 py-1.5">{r.disciplinary ? 'Yes' : 'No'}</td>
                  <td className="px-3 py-1.5 tabular-nums whitespace-nowrap">{displayDateVn(r.attrition_date)}</td>
                  <td className="px-3 py-1.5"><EligibleChip v={r.candidate_eligible} /></td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{r.candidate_state === 'pending' ? '' : fmtVnd(r.candidate_amount)}</td>
                  <td className="px-3 py-1.5 whitespace-nowrap">{paymentStatusText(r.candidate_state, r.candidate_period, r.candidate_amount)}</td>
                  <td className="px-3 py-1.5 whitespace-nowrap border-l border-slate-100">{r.referrer_name || <span className="text-red-600">Chưa nhập</span>}</td>
                  <td className="px-3 py-1.5 font-mono">{r.referrer_emp_id || '—'}</td>
                  <td className="px-3 py-1.5 whitespace-nowrap">{r.referrer_rank}</td>
                  <td className="px-3 py-1.5">{hasRef ? (r.referrer_status || 'Active') : ''}</td>
                  <td className="px-3 py-1.5">{hasRef ? (refResigned ? 'Yes' : 'No') : ''}</td>
                  <td className="px-3 py-1.5 tabular-nums whitespace-nowrap">{displayDateVn(r.referrer_last_day)}</td>
                  <td className="px-3 py-1.5"><EligibleChip v={r.referrer_eligible} /></td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{r.referrer_state === 'pending' ? '' : fmtVnd(r.referrer_amount)}</td>
                  <td className="px-3 py-1.5 whitespace-nowrap">{paymentStatusText(r.referrer_state, r.referrer_period, r.referrer_amount)}</td>
                  <td className="px-3 py-1.5">{r.note}</td>
                  <td className="px-3 py-1.5 text-amber-700">{r.warnings.map((w) => REFERRAL_WARNING_LABELS[w]).join('; ')}</td>
                  <td className="px-3 py-1.5">
                    {isAdmin && !locked && <button className="p-1 text-slate-500 hover:text-[#0B5FFF]" title="Sửa" onClick={() => setEditing(r)}><Pencil className="w-3.5 h-3.5" /></button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-slate-500">
        Danh sách: hồ sơ nguồn Referrals đã Joined trong 12 tháng gần đây. Ứng viên Eligible = Yes được thưởng; người giới thiệu chỉ được khi cả hai Eligible = Yes. Mức tiền đổi ở tab Cấu hình.
      </p>
      {editing && <EditModal row={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
    </div>
  );
};
