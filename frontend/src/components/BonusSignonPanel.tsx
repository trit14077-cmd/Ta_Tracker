// Task #9 – Sign-on bonus theo kỳ lương. Thay file "Sign-on Bonus Payment _ <Mon>'<YY> Pay Period.xlsx".
// Kỳ đang mở: tính từ hồ sơ + scheme + cờ sửa tay (shared/bonus/signon.ts) theo NGÀY CHỐT. Kỳ đã chốt: ảnh chụp đã lưu.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Lock, LockOpen, Pencil, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { bonusService, type BonusLine, type BonusPeriod } from '../services/bonusService.ts';
import { vnTodayIso } from '../../../shared/cnbRules.ts';
import {
  addDays, daysBetween, displayDateVn, fmtVnd, isIsoDate, periodLabel, periodOfDate, periodShort, recentPeriodKeys, shiftPeriod, sumLines,
} from '../../../shared/bonus/period.ts';
import {
  SIGNON_WARNING_LABELS,
  buildSignonPeriod,
  autoScheme,
  cleanSignonScheme,
  inSignonScope,
  signonRowsFromLines,
  type SignonFlag,
  type SignonMilestoneRow,
  type SignonPeriodResult,
  type SignonRow,
  type SignonScheme,
  type SignonSource,
} from '../../../shared/bonus/signon.ts';

const btn = 'inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md border disabled:opacity-40';
const input = 'w-full border border-slate-300 rounded px-2 py-1 text-xs';

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block space-y-1"><span className="text-[11px] text-slate-500">{label}</span>{children}</label>
);

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="bg-white border border-slate-200 rounded-lg px-3 py-2"><div className="text-[11px] text-slate-500">{label}</div><div className="text-sm font-semibold tabular-nums">{value}</div></div>
);

// Bốn cột của mỗi mốc, theo đúng tên cột trong sheet Sign-on.
const eligibleText = (m: SignonMilestoneRow): string => {
  if (m.state === 'na') return 'Not Applicable';
  if (m.state === 'future') return '—';
  if (m.state === 'hold') return 'Hold';
  if (m.state === 'paid_before' || m.flag === 'Passed') return 'Yes';
  return 'No';
};
const paymentText = (m: SignonMilestoneRow): string => {
  if (m.state === 'na') return '—';
  if (m.state === 'future') return 'Chưa đến';
  if (m.state === 'hold') return 'Hold';
  if (m.state === 'paid_before') return `Đã trả ${periodShort(m.period)}`;
  return `${m.flag}${m.overridden ? '*' : ''}`;
};
const MilestoneCells: React.FC<{ m: SignonMilestoneRow | undefined }> = ({ m }) => {
  const cls = 'px-3 py-1.5 whitespace-nowrap border-l border-slate-100';
  if (!m) return <><td className={cls}>—</td><td className={cls}>—</td><td className={cls}>—</td><td className={cls}>—</td></>;
  const paid = m.state === 'due' || m.state === 'paid_before';
  return (
    <>
      <td className={`${cls} tabular-nums`}>{displayDateVn(m.date)}</td>
      <td className={cls}>{eligibleText(m)}</td>
      <td className={`${cls} text-right tabular-nums`}>{paid ? fmtVnd(m.bonus) : '—'}</td>
      <td className={cls}>{paymentText(m)}</td>
    </>
  );
};

// Khu "Tính thưởng kỳ lương": giống sheet, mỗi kỳ một cột tháng, cộng tổng và Remark.
interface CalcPerson { record_id: number; candidate_code: string; full_name: string; dc: string; note: string; amounts: Record<string, number>; sum: number }
const CalcTable: React.FC<{ keys: string[]; people: CalcPerson[]; totals: Record<string, number>; grand: number }> = ({ keys, people, totals, grand }) => {
  const sorted = [...people].sort((a, b) => a.dc.localeCompare(b.dc, 'vi') || a.full_name.localeCompare(b.full_name, 'vi'));
  const th = 'px-3 py-2 text-left font-medium whitespace-nowrap';
  const thR = `${th} text-right`;
  const td = 'px-3 py-1.5 whitespace-nowrap';
  const tdR = 'px-3 py-1.5 text-right tabular-nums whitespace-nowrap';
  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-auto">
      <table className="min-w-full text-xs">
        <thead className="bg-slate-50 text-slate-600">
          <tr>
            <th className={th}>Mã UV</th>
            <th className={th}>Họ tên</th>
            <th className={th}>DC</th>
            {keys.map((k) => <th key={k} className={`${thR} border-l border-slate-200`}>{periodShort(k)}</th>)}
            <th className={`${thR} border-l border-slate-200`}>Tổng</th>
            <th className={`${th} border-l border-slate-200`}>Ghi chú (Remark)</th>
          </tr>
        </thead>
        <tbody>
          {!sorted.length && <tr><td colSpan={keys.length + 5} className="px-3 py-6 text-center text-slate-500">Không có khoản nào.</td></tr>}
          {sorted.map((p) => (
            <tr key={p.record_id} className="border-t border-slate-100">
              <td className={td}>{p.candidate_code}</td>
              <td className={td}>{p.full_name}</td>
              <td className={td}>{p.dc}</td>
              {keys.map((k) => <td key={k} className={`${tdR} border-l border-slate-100`}>{p.amounts[k] ? fmtVnd(p.amounts[k]) : '—'}</td>)}
              <td className={`${tdR} font-medium border-l border-slate-200`}>{fmtVnd(p.sum)}</td>
              <td className={`${td} text-slate-600 border-l border-slate-200`}>{p.note}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-slate-50 font-semibold">
          <tr>
            <td colSpan={3} className="px-3 py-2">Tổng</td>
            {keys.map((k) => <td key={k} className="px-3 py-2 text-right tabular-nums border-l border-slate-200">{fmtVnd(totals[k] ?? 0)}</td>)}
            <td className="px-3 py-2 text-right tabular-nums border-l border-slate-200">{fmtVnd(grand)}</td>
            <td className="border-l border-slate-200" />
          </tr>
        </tfoot>
      </table>
    </div>
  );
};

interface MomRow { key: string; hired: number; eligible: number; retained: number; bonus: number | null; remark: string }
interface MomDcRow { dc: string; hired: number; eligible: number; retained: number; bonus: number; byKey: Record<string, number> }

const pctOf = (a: number, b: number): string => `${Math.round((b ? a / b : 0) * 100)}%`;
const th = 'px-3 py-2 text-left font-medium whitespace-nowrap';
const thR = `${th} text-right`;
const td = 'px-3 py-1.5 whitespace-nowrap';
const tdR = 'px-3 py-1.5 text-right tabular-nums whitespace-nowrap';

// Mũi tên so với tháng trước (▲ cao hơn, ▼ thấp hơn, ► bằng nhau hoặc tháng đầu).
const trendOf = (cur: number, prev: number | null): { sym: string; cls: string } => {
  if (prev === null) return { sym: '►', cls: 'text-slate-500' };
  if (cur > prev) return { sym: '▲', cls: 'text-emerald-600' };
  if (cur < prev) return { sym: '▼', cls: 'text-red-600' };
  return { sym: '►', cls: 'text-slate-500' };
};

const MomTable: React.FC<{ rows: MomRow[] }> = ({ rows }) => {
  const sum = (f: (r: MomRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  const hired = sum((r) => r.hired);
  const eligible = sum((r) => r.eligible);
  const retained = sum((r) => r.retained);
  const bonus = sum((r) => r.bonus ?? 0);
  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-auto">
      <table className="min-w-full text-xs">
        <thead className="bg-slate-50 text-slate-600">
          <tr>
            <th className={th}>Tháng</th><th className={thR}>Hired</th><th className={thR}>Eligible for payment</th>
            <th className={thR}>% Eligible</th><th className={thR}>% Retention</th><th className={thR}>Sign-on Bonus</th><th className={th}>Remark</th>
          </tr>
        </thead>
        <tbody>
          {!rows.length && <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">Không có hồ sơ.</td></tr>}
          {rows.map((r, i) => {
            const pct = r.hired ? r.eligible / r.hired : 0;
            const prev = i === 0 ? null : (rows[i - 1].hired ? rows[i - 1].eligible / rows[i - 1].hired : 0);
            const tr = trendOf(pct, prev);
            return (
              <tr key={r.key} className="border-t border-slate-100">
                <td className={td}>{periodShort(r.key)}</td>
                <td className={tdR}>{r.hired}</td>
                <td className={tdR}>{r.eligible}</td>
                <td className={`${tdR} font-medium`}><span className={tr.cls}>{tr.sym}</span> {pctOf(r.eligible, r.hired)}</td>
                <td className={tdR}>{`${pctOf(r.retained, r.hired)} (${r.retained}/${r.hired})`}</td>
                <td className={tdR}>{r.bonus === null ? '' : fmtVnd(r.bonus)}</td>
                <td className={`${td} italic text-slate-500`}>{r.remark}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="bg-slate-50 font-semibold">
          <tr>
            <td className={td}>Total Sign-on</td>
            <td className={tdR}>{hired}</td>
            <td className={tdR}>{eligible}</td>
            <td className={tdR}>{pctOf(eligible, hired)}</td>
            <td className={tdR}>{`${pctOf(retained, hired)} (${retained}/${hired})`}</td>
            <td className={tdR}>{fmtVnd(bonus)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
};

const MomDcTable: React.FC<{ keys: string[]; rows: MomDcRow[] }> = ({ keys, rows }) => {
  const sum = (f: (r: MomDcRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  const hired = sum((r) => r.hired);
  const eligible = sum((r) => r.eligible);
  const retained = sum((r) => r.retained);
  const bonus = sum((r) => r.bonus);
  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-auto">
      <table className="min-w-full text-xs">
        <thead className="bg-slate-50 text-slate-600">
          <tr>
            <th className={th}>DC</th><th className={thR}>Hired</th><th className={thR}>Eligible for payment</th>
            <th className={thR}>% Eligible</th><th className={thR}>% Retention</th><th className={thR}>Sign-on Bonus</th>
            {keys.map((k) => <th key={k} className={`${thR} border-l border-slate-200`}>{periodShort(k)}</th>)}
          </tr>
        </thead>
        <tbody>
          {!rows.length && <tr><td colSpan={6 + keys.length} className="px-3 py-6 text-center text-slate-500">Không có hồ sơ.</td></tr>}
          {rows.map((r) => (
            <tr key={r.dc} className="border-t border-slate-100">
              <td className={td}>{r.dc}</td>
              <td className={tdR}>{r.hired}</td>
              <td className={tdR}>{r.eligible}</td>
              <td className={tdR}>{pctOf(r.eligible, r.hired)}</td>
              <td className={tdR}>{`${pctOf(r.retained, r.hired)} (${r.retained}/${r.hired})`}</td>
              <td className={tdR}>{fmtVnd(r.bonus)}</td>
              {keys.map((k) => <td key={k} className={`${tdR} border-l border-slate-100`}>{r.byKey[k] ? fmtVnd(r.byKey[k]) : '—'}</td>)}
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-slate-50 font-semibold">
          <tr>
            <td className={td}>Total Sign-on</td>
            <td className={tdR}>{hired}</td>
            <td className={tdR}>{eligible}</td>
            <td className={tdR}>{pctOf(eligible, hired)}</td>
            <td className={tdR}>{`${pctOf(retained, hired)} (${retained}/${hired})`}</td>
            <td className={tdR}>{fmtVnd(bonus)}</td>
            {keys.map((k) => <td key={k} className={`${tdR} border-l border-slate-200`}>{fmtVnd(rows.reduce((s, r) => s + (r.byKey[k] ?? 0), 0))}</td>)}
          </tr>
        </tfoot>
      </table>
    </div>
  );
};

const FLAG_OPTIONS: SignonFlag[] = ['Passed', 'Failed', 'Hold'];

const EditModal: React.FC<{ row: SignonRow; schemes: SignonScheme[]; onClose: () => void; onSaved: () => void }> = ({ row, schemes, onClose, onSaved }) => {
  const [scheme, setScheme] = useState(row.scheme_code);
  const [flags, setFlags] = useState<Record<string, SignonFlag>>({ ...row.flags });
  const [note, setNote] = useState(row.note);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const anyPaid = row.milestones.some((m) => m.state === 'paid_before');

  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      const all: Record<string, SignonFlag> = {};
      for (const m of row.milestones) if (m.state !== 'paid_before') all[m.part] = flags[m.part] ?? '';
      await bonusService.saveSignon(row.record_id, { ...(anyPaid ? {} : { scheme_code: scheme }), flags: all, note });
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
            <div className="text-sm font-semibold">Thông tin Sign-on</div>
            <div className="text-xs text-slate-500">{`${row.candidate_code} · ${row.full_name} · ${row.dc} · ${displayDateVn(row.ob_date)}`}</div>
          </div>
          <button className="p-1 text-slate-400 hover:text-slate-700" onClick={onClose} aria-label="Đóng"><X className="w-4 h-4" /></button>
        </div>
        <Field label="Scheme">
          <select className={input} disabled={anyPaid} value={scheme} onChange={(e) => setScheme(e.target.value)}>
            <option value="">{`Tự gán: ${row.scheme_auto || '—'}`}</option>
            {schemes.map((s) => <option key={s.code} value={s.code}>{s.code}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          {row.milestones.map((m, i) => (
            <Field key={m.part} label={`Mốc ${i + 1} (+${m.days} ngày) · ${displayDateVn(m.date)}`}>
              <select className={input} disabled={m.state === 'paid_before' || m.state === 'na'} value={flags[m.part] ?? ''}
                onChange={(e) => setFlags((o) => ({ ...o, [m.part]: e.target.value as SignonFlag }))}>
                <option value="">{`Theo gợi ý: ${m.suggested}`}</option>
                {FLAG_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </Field>
          ))}
        </div>
        <Field label="Ghi chú (Remark)"><input className={input} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="text-[11px] text-slate-500">Gợi ý: nghỉ việc trước hoặc đúng ngày mốc (chưa làm đủ số ngày) → Failed. Hold = chưa xét, để kỳ sau.</div>
        {anyPaid && <div className="text-xs text-slate-500">Mốc đã chốt ở kỳ trước không sửa được; scheme chỉ đổi được khi chưa có mốc nào chốt.</div>}
        {err && <div className="text-xs text-red-600">{err}</div>}
        <div className="flex justify-end gap-2">
          <button className={`${btn} border-slate-300`} onClick={onClose}>Hủy</button>
          <button className={`${btn} border-[#0B5FFF] bg-[#0B5FFF] text-white`} disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        </div>
      </div>
    </div>
  );
};

/** Danh sách kỳ từ `from` đến `to` (gồm cả hai đầu). */
function monthsBetween(from: string, to: string): string[] {
  if (from > to) return [to];
  const out: string[] = [];
  for (let k = from; out.length < 36; k = shiftPeriod(k, 1)) {
    out.push(k);
    if (k === to) break;
  }
  return out;
}

/** Ngày chốt mặc định của kỳ P: kỳ P trả mốc từ 26 tháng trước đến 25 tháng P, nên chốt ngày 25 của P.
 *  Kỳ hiện tại chưa tới 25 → lấy hôm nay (xem trước). */
function defaultCutoff(period: string, today: string): string {
  const onThe25 = `${period}-25`;
  return periodOfDate(today) === period && today <= onThe25 ? today : onThe25;
}

type Show = 'period' | 'all' | 'unassigned';

export const BonusSignonPanel: React.FC<{ isAdmin: boolean; onOpenCandidate?: (id: number) => void }> = ({ isAdmin, onOpenCandidate }) => {
  const today = vnTodayIso();
  const thisPeriod = periodOfDate(today);
  const periodOptions = useMemo(() => [shiftPeriod(thisPeriod, 1), ...recentPeriodKeys(12, thisPeriod)], [thisPeriod]);
  const [period, setPeriod] = useState(thisPeriod);
  const [asof, setAsof] = useState(today);
  const [periods, setPeriods] = useState<BonusPeriod[]>([]);
  const [lines, setLines] = useState<BonusLine[]>([]);
  const [sources, setSources] = useState<SignonSource[]>([]);
  const [schemes, setSchemes] = useState<SignonScheme[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [show, setShow] = useState<Show>('period');
  const [sub, setSub] = useState<'data' | 'calc'>('data');
  const [editing, setEditing] = useState<SignonRow | null>(null);
  const [q, setQ] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [ps, sc] = await Promise.all([bonusService.periods('signon'), bonusService.signonSchemes()]);
      const active = sc.filter((s) => s.active);
      const from = active.length ? addDays(active.map((s) => s.effective_from).sort()[0], -31) : today;
      const sites = [...new Set(active.flatMap((s) => s.sites))];
      const locked = ps.filter((p) => p.status === 'da_chot');
      const [src, ls] = await Promise.all([bonusService.signonSources(from, sites), bonusService.lines(locked.map((p) => p.id))]);
      setPeriods(ps);
      setSchemes(sc);
      setSources(src);
      setLines(ls);
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => { void reload(); }, [reload]);

  const cur = periods.find((p) => p.period_key === period) ?? null;
  const locked = cur?.status === 'da_chot';
  const curLines = useMemo(() => (cur && locked ? lines.filter((l) => l.period_id === cur.id) : []), [cur, locked, lines]);

  const result = useMemo((): SignonPeriodResult | null => {
    if (locked) {
      const rows = signonRowsFromLines(curLines, period);
      const byPart: Record<string, number> = {};
      for (const l of curLines) byPart[l.part] = (byPart[l.part] ?? 0) + l.amount;
      return {
        rows, all: rows, unassigned: [], lines: curLines,
        totals: { total: sumLines(curLines).amount, people: rows.filter((r) => r.period_amount > 0).length, lines: curLines.length, byPart },
      };
    }
    if (!isIsoDate(asof)) return null;
    return buildSignonPeriod(sources, bonusService.signonPaid(periods, lines), period, asof, schemes);
  }, [locked, curLines, sources, periods, lines, period, asof, schemes]);

  // Các cột tháng giống sheet: cố định từ Jul'26 (tháng bắt đầu bonus) đến kỳ hiện tại.
  const monthKeys = useMemo((): string[] => {
    const keys: string[] = [];
    for (let k = periodOfDate('2026-07-01'); keys.length < 24; k = shiftPeriod(k, 1)) {
      keys.push(k);
      if (k === thisPeriod) break;
    }
    return keys;
  }, [thisPeriod]);

  // Tiền vào từng kỳ của từng người: kỳ đã chốt lấy bản đã lưu, kỳ đang mở tính lại.
  const monthly = useMemo(() => {
    const paid = bonusService.signonPaid(periods, lines);
    const info = new Map<number, SignonRow>();
    const byRec = new Map<number, Record<string, number>>();
    const totals: Record<string, number> = {};
    for (const k of monthKeys) {
      const p = periods.find((x) => x.period_key === k);
      let rows: SignonRow[];
      if (p?.status === 'da_chot') {
        rows = signonRowsFromLines(lines.filter((l) => l.period_id === p.id), k);
      } else {
        // Kỳ chưa chốt: tính lần lượt từ cũ đến mới, mốc đã vào kỳ trước thì không tính lại ở kỳ sau (tránh cộng dồn trùng).
        const cutoff = k === period && isIsoDate(asof) ? asof : defaultCutoff(k, today);
        const res = buildSignonPeriod(sources, paid, k, cutoff, schemes);
        rows = res.rows;
        for (const l of res.lines) {
          if (l.record_id != null) paid.set(l.record_id, { ...(paid.get(l.record_id) ?? {}), [l.part]: { period: k, amount: l.amount } });
        }
      }
      totals[k] = 0;
      for (const r of rows) {
        if (!(r.period_amount > 0)) continue;
        totals[k] += r.period_amount;
        if (!info.has(r.record_id)) info.set(r.record_id, r);
        const amounts = byRec.get(r.record_id) ?? {};
        amounts[k] = (amounts[k] ?? 0) + r.period_amount;
        byRec.set(r.record_id, amounts);
      }
    }
    const people = [...byRec.entries()].map(([id, amounts]) => {
      const r = info.get(id)!;
      return { record_id: id, candidate_code: r.candidate_code, full_name: r.full_name, dc: r.dc, note: r.note, amounts, sum: Object.values(amounts).reduce((s, v) => s + v, 0) };
    });
    return { people, totals, grand: Object.values(totals).reduce((s, v) => s + v, 0) };
  }, [monthKeys, periods, lines, period, asof, sources, schemes, today]);

  // Bảng MoM (sheet MoM_Sign-on Performance): theo tháng vào làm và theo DC.
  const mom = useMemo(() => {
    const sumByRec = new Map(monthly.people.map((p) => [p.record_id, p.sum]));
    const eligible = (s: SignonSource) => (sumByRec.get(s.record_id) ?? 0) > 0;
    const retained = (s: SignonSource) => s.emp_status === 'Active'
      || (s.emp_status === 'Resigned' && !!s.ob_date && !!s.attrition_date && daysBetween(s.ob_date, s.attrition_date) >= 60);
    // Như sheet: chỉ tính người có scheme hiệu lực tại ngày vào (hoặc được chọn scheme tay), không phải ai ở site đó cũng được.
    const scoped = sources.filter((s) => inSignonScope(s, schemes) && (s.scheme_code || autoScheme(s.dc, s.ob_date, schemes)));
    const dates = scoped.map((s) => s.ob_date).filter((d): d is string => !!d).sort();
    const first = dates.length ? periodOfDate(dates[0]) : thisPeriod;
    const payFrom = monthKeys[0];
    const rows: MomRow[] = monthsBetween(first, thisPeriod).map((k) => {
      const ss = scoped.filter((s) => periodOfDate(s.ob_date) === k);
      return {
        key: k, hired: ss.length, eligible: ss.filter(eligible).length, retained: ss.filter(retained).length,
        bonus: monthly.totals[k] ?? null, remark: k < payFrom ? `Paid in ${periodShort(payFrom)} Period` : '',
      };
    });
    const dcs = [...new Set(scoped.map((s) => s.dc))].sort((a, b) => a.localeCompare(b, 'vi'));
    const dcRows: MomDcRow[] = dcs.map((dc) => {
      const ss = scoped.filter((s) => s.dc === dc);
      const people = monthly.people.filter((p) => p.dc === dc);
      const byKey: Record<string, number> = {};
      for (const k of monthKeys) byKey[k] = people.reduce((s, p) => s + (p.amounts[k] ?? 0), 0);
      return {
        dc, hired: ss.length, eligible: ss.filter(eligible).length, retained: ss.filter(retained).length,
        bonus: people.reduce((s, p) => s + p.sum, 0), byKey,
      };
    });
    return { rows, dcRows };
  }, [sources, schemes, monthly, monthKeys, thisPeriod]);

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
    if (!result || !isIsoDate(asof)) { setNotice({ ok: false, text: 'Ngày chốt không hợp lệ.' }); return; }
    if (!window.confirm(`Chốt ${periodLabel(period)} (ngày chốt ${displayDateVn(asof)}): ${result.totals.people} người, tổng ${fmtVnd(result.totals.total)} đ?`)) return;
    void run(async () => {
      const r = await bonusService.lock('signon', period, asof, result.lines);
      return `Đã chốt kỳ: ${r.count} khoản, tổng ${fmtVnd(r.total)} đ.`;
    });
  };
  const reopen = () => {
    const reason = window.prompt('Lý do mở lại kỳ (bắt buộc):', '');
    if (reason == null) return;
    void run(async () => { await bonusService.reopen('signon', period, reason); return 'Đã mở lại kỳ.'; });
  };
  const exportXlsx = () => void run(async () => {
    if (result) await bonusService.exportSignon(period, result.rows, result.all, periods, lines);
    return 'Đã tải file Excel.';
  });

  const n = Math.max(4, ...(result?.all ?? []).map((r) => r.milestones.length));
  // Ngày mốc "đã qua" tính đến ngày chốt đang xem (kỳ đã chốt thì dùng ngày chốt đã lưu).
  const dayRef = (locked && cur?.asof_date) || asof;
  const needle = q.trim().toLowerCase();
  const base = !result ? [] : show === 'period' ? result.rows : show === 'all' ? result.all : result.unassigned;
  const list = base.filter((r) => !needle
    || [r.candidate_code, r.full_name, r.emp_id, r.dc, r.scheme].some((t) => String(t ?? '').toLowerCase().includes(needle)));
  const tab = (id: Show, label: string) => (
    <button className={`${btn} ${show === id ? 'border-[#0B5FFF] text-[#0B5FFF]' : 'border-slate-300'}`} onClick={() => setShow(id)}>{label}</button>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs space-y-1 block">
          <span className="text-slate-500 block">Kỳ lương</span>
          <select className="border border-slate-300 rounded px-2 py-1 text-xs" value={period}
            onChange={(e) => { setPeriod(e.target.value); setAsof(defaultCutoff(e.target.value, today)); }}>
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
        <button className={`${btn} border-slate-300`} disabled={loading || busy || !result?.rows.length} onClick={exportXlsx}><Download className="w-3.5 h-3.5" /> Xuất Excel</button>
        {isAdmin && !locked && (
          <button className={`${btn} border-[#0B5FFF] bg-[#0B5FFF] text-white`} disabled={loading || busy || !result?.lines.length} onClick={lock}><Lock className="w-3.5 h-3.5" /> Chốt kỳ</button>
        )}
        {isAdmin && locked && (
          <button className={`${btn} border-slate-300`} disabled={busy} onClick={reopen}><LockOpen className="w-3.5 h-3.5" /> Mở lại</button>
        )}
      </div>

      {notice && <div className={`text-xs px-3 py-2 rounded ${notice.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{notice.text}</div>}
      {!result && <div className="text-xs px-3 py-2 rounded bg-red-50 text-red-700">Ngày chốt không hợp lệ.</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Stat label="Người được trả" value={String(result?.totals.people ?? 0)} />
        <Stat label="Mốc vào kỳ" value={String(result?.totals.lines ?? 0)} />
        <Stat label="Theo mốc" value={Object.entries(result?.totals.byPart ?? {}).sort().map(([k, v]) => `${k.toUpperCase()} ${fmtVnd(v)}`).join(' · ') || '—'} />
        <Stat label="Tổng Sign-on" value={fmtVnd(result?.totals.total ?? 0)} />
      </div>

      <div className="flex items-center gap-2">
        {tab('period', `Vào kỳ (${result?.rows.length ?? 0})`)}
        {!locked && tab('all', `Tất cả trong phạm vi (${result?.all.length ?? 0})`)}
        {!locked && tab('unassigned', `Chưa có scheme (${result?.unassigned.length ?? 0})`)}
        <input className="ml-auto border border-slate-300 rounded px-2 py-1 text-xs w-56" placeholder="Tìm mã, tên, Emp ID, DC, scheme…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="space-y-6">
      <div className="flex gap-2">
        {([['data', 'Ghi dữ liệu'], ['calc', 'Tính toán']] as const).map(([id, label]) => (
          <button key={id} className={`${btn} ${sub === id ? 'border-[#0B5FFF] text-[#0B5FFF]' : 'border-slate-300'}`} onClick={() => setSub(id)}>{label}</button>
        ))}
      </div>
      {sub === 'data' && <section className="min-w-0 w-full space-y-2">
      <div className="bg-white border border-slate-200 rounded-lg overflow-auto">
        <table className="min-w-full text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr className="border-b border-slate-200">
              <th colSpan={8} className="px-3 py-2 text-left font-semibold text-slate-800">Hồ sơ</th>
              {Array.from({ length: n }, (_, i) => <th key={`g${i}`} colSpan={4} className="px-3 py-2 text-left font-semibold text-slate-800 border-l border-slate-200">{`Mốc ${i + 1}`}</th>)}
              <th colSpan={2} className="px-3 py-2 text-left font-semibold text-slate-800 border-l border-slate-200">Ghi chú</th>
            </tr>
            <tr>
              {['Mã UV', 'Họ tên', 'Emp ID', 'DC', 'Ngày vào', 'Đã qua (ngày)', 'Ngày nghỉ', 'Scheme'].map((h) => <th key={h} className="px-3 py-2 text-left font-medium whitespace-nowrap">{h}</th>)}
              {Array.from({ length: n }, (_, i) => ['Ngày đạt', 'Eligible for payment', 'Bonus', 'Payment Status'].map((h) => (
                <th key={`m${i}${h}`} className={`px-3 py-2 text-left font-medium whitespace-nowrap ${h === 'Ngày đạt' ? 'border-l border-slate-200' : 'border-l border-slate-100'}`}>{h}</th>
              )))}
              {['Lưu ý', ''].map((h, i) => <th key={`t${i}`} className={`px-3 py-2 text-left font-medium whitespace-nowrap ${i === 0 ? 'border-l border-slate-200' : ''}`}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={10 + 4 * n} className="px-3 py-6 text-center text-slate-500">Đang tải…</td></tr>}
            {!loading && !list.length && <tr><td colSpan={10 + 4 * n} className="px-3 py-6 text-center text-slate-500">Không có hồ sơ.</td></tr>}
            {!loading && list.map((r) => (
              <tr key={r.record_id} className="border-t border-slate-100 align-top">
                <td className="px-3 py-1.5 whitespace-nowrap">
                  {onOpenCandidate ? <button className="text-[#0B5FFF] hover:underline" onClick={() => onOpenCandidate(r.record_id)}>{r.candidate_code}</button> : r.candidate_code}
                </td>
                <td className="px-3 py-1.5 whitespace-nowrap">{r.full_name}</td>
                <td className="px-3 py-1.5 font-mono">{r.emp_id || '—'}</td>
                <td className="px-3 py-1.5 whitespace-nowrap">{r.dc}</td>
                <td className="px-3 py-1.5 tabular-nums">{displayDateVn(r.ob_date)}</td>
                <td className="px-3 py-1.5 tabular-nums text-right">{r.ob_date && dayRef ? daysBetween(r.ob_date, dayRef) : '—'}</td>
                <td className="px-3 py-1.5 tabular-nums">{displayDateVn(r.attrition_date)}</td>
                <td className="px-3 py-1.5 whitespace-nowrap">{r.scheme || <span className="text-red-600">—</span>}</td>
                {Array.from({ length: n }, (_, i) => <MilestoneCells key={i} m={r.milestones[i]} />)}
                <td className="px-3 py-1.5 text-amber-700 border-l border-slate-200">{r.warnings.map((w) => SIGNON_WARNING_LABELS[w]).join('; ')}</td>
                <td className="px-3 py-1.5">
                  {isAdmin && !locked && <button className="p-1 text-slate-500 hover:text-[#0B5FFF]" title="Sửa" onClick={() => setEditing(r)}><Pencil className="w-3.5 h-3.5" /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </section>}
      {sub === 'calc' && <section className="min-w-0 w-full space-y-2">
        <CalcTable keys={monthKeys} people={monthly.people} totals={monthly.totals} grand={monthly.grand} />
        <h3 className="text-sm font-semibold text-slate-800 pt-2">MoM_Sign-on Performance</h3>
        <MomTable rows={mom.rows} />
        <h3 className="text-sm font-semibold text-slate-800 pt-2">MoM_Sign-on Performance by DC</h3>
        <MomDcTable keys={monthKeys} rows={mom.dcRows} />
      </section>}
      </div>
      <p className="text-[11px] text-slate-500">
        Phạm vi: Rank 6 đã Joined tại site có scheme. Mốc = ngày vào + số ngày lịch của scheme. Kỳ P trả các mốc từ ngày 26 tháng trước đến ngày 25 tháng P, chưa trả ở kỳ trước. * = cờ admin sửa tay. Scheme đổi ở tab Cấu hình.
      </p>
      {editing && <EditModal row={editing} schemes={schemes} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
    </div>
  );
};

// ---------------- Cấu hình scheme (tab Cấu hình) ----------------
interface SchemeForm {
  isNew: boolean;
  code: string;
  sites: string;
  effective_from: string;
  effective_to: string;
  milestones: { days: string; amount: string }[];
  active: boolean;
  note: string;
}

const toForm = (s: SignonScheme | null): SchemeForm => (s
  ? {
    isNew: false, code: s.code, sites: s.sites.join(', '), effective_from: s.effective_from, effective_to: s.effective_to ?? '',
    milestones: s.milestones.map((m) => ({ days: String(m.days), amount: m.amount == null ? '' : String(m.amount) })), active: s.active, note: s.note,
  }
  : {
    isNew: true, code: '', sites: '', effective_from: '', effective_to: '',
    milestones: [{ days: '6', amount: '500000' }, { days: '14', amount: '500000' }, { days: '29', amount: '1000000' }, { days: '59', amount: '1000000' }],
    active: true, note: '',
  });

const SchemeEditor: React.FC<{ form: SchemeForm; onCancel: () => void; onSaved: () => void }> = ({ form, onCancel, onSaved }) => {
  const [f, setF] = useState<SchemeForm>(form);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const setM = (i: number, k: 'days' | 'amount', v: string) => setF((o) => ({ ...o, milestones: o.milestones.map((m, j) => (j === i ? { ...m, [k]: v } : m)) }));

  const save = async () => {
    const { scheme, error } = cleanSignonScheme({
      code: f.code, sites: f.sites.split(','), effective_from: f.effective_from, effective_to: f.effective_to || null,
      milestones: f.milestones.map((m) => ({ days: m.days.trim() === '' ? NaN : Number(m.days), amount: m.amount.trim() === '' ? null : Number(m.amount.replace(/[.,\s]/g, '')) })),
      active: f.active, note: f.note,
    });
    if (!scheme) { setErr(error); return; }
    setBusy(true);
    setErr('');
    try {
      await bonusService.saveSignonScheme(scheme);
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border border-slate-200 rounded-lg p-3 space-y-2 bg-slate-50">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Mã scheme"><input className={input} disabled={!f.isNew} value={f.code} onChange={(e) => setF((o) => ({ ...o, code: e.target.value }))} /></Field>
        <Field label="Site (cách nhau bằng dấu phẩy)"><input className={input} value={f.sites} onChange={(e) => setF((o) => ({ ...o, sites: e.target.value }))} /></Field>
        <Field label="Hiệu lực từ ngày vào"><input type="date" className={input} value={f.effective_from} onChange={(e) => setF((o) => ({ ...o, effective_from: e.target.value }))} /></Field>
        <Field label="Hết hiệu lực (không bắt buộc)"><input type="date" className={input} value={f.effective_to} onChange={(e) => setF((o) => ({ ...o, effective_to: e.target.value }))} /></Field>
      </div>
      <div className="text-[11px] text-slate-500">Các mốc: số ngày lịch tính từ ngày vào, mức tiền (để trống = Not Applicable).</div>
      {f.milestones.map((m, i) => (
        <div key={i} className="flex items-center gap-2 text-xs">
          <span className="w-14">{`Mốc ${i + 1}`}</span>
          <input className={`${input} w-20`} value={m.days} onChange={(e) => setM(i, 'days', e.target.value)} />
          <span>ngày</span>
          <input className={`${input} w-32`} value={m.amount} placeholder="N/A" onChange={(e) => setM(i, 'amount', e.target.value)} />
          <span>đ</span>
          <button className="p-1 text-slate-400 hover:text-red-600" title="Xóa" onClick={() => setF((o) => ({ ...o, milestones: o.milestones.filter((_, j) => j !== i) }))}><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      ))}
      <button className={`${btn} border-slate-300`} disabled={f.milestones.length >= 6} onClick={() => setF((o) => ({ ...o, milestones: [...o.milestones, { days: '', amount: '' }] }))}>
        <Plus className="w-3.5 h-3.5" /> Thêm mốc
      </button>
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={f.active} onChange={(e) => setF((o) => ({ ...o, active: e.target.checked }))} />
        <span>Đang áp dụng</span>
      </label>
      <Field label="Ghi chú"><input className={input} maxLength={500} value={f.note} onChange={(e) => setF((o) => ({ ...o, note: e.target.value }))} /></Field>
      {err && <div className="text-xs text-red-600">{err}</div>}
      <div className="flex justify-end gap-2">
        <button className={`${btn} border-slate-300`} onClick={onCancel}>Hủy</button>
        <button className={`${btn} border-[#0B5FFF] bg-[#0B5FFF] text-white`} disabled={busy} onClick={save}><Save className="w-3.5 h-3.5" /> Lưu</button>
      </div>
    </div>
  );
};

export const SignonSchemeSettings: React.FC = () => {
  const [schemes, setSchemes] = useState<SignonScheme[]>([]);
  const [form, setForm] = useState<SchemeForm | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => {
    bonusService.signonSchemes().then(setSchemes).catch((e: Error) => setNotice({ ok: false, text: e.message }));
  }, []);
  useEffect(load, [load]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-lg font-semibold text-slate-900">Sign-on – chương trình thưởng ký hợp đồng</div>
          <div className="text-sm text-slate-600">Mỗi chương trình (scheme) áp dụng cho một số site trong một khoảng thời gian, gồm các mốc thưởng tính từ ngày vào làm.</div>
        </div>
        {!form && <button className={`${btn} border-slate-300`} onClick={() => setForm(toForm(null))}><Plus className="w-3.5 h-3.5" /> Thêm scheme</button>}
      </div>
      <div className="overflow-x-auto"><table className="min-w-full text-xs">
        <thead className="text-slate-500">
          <tr>{['Tên chương trình', 'Áp dụng cho site', 'Hiệu lực', 'Tiền thưởng theo mốc', ''].map((h, i) => <th key={i} className="px-2 py-1 text-left font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {schemes.map((s) => (
            <tr key={s.code} className={`border-t border-slate-100 ${s.active ? '' : 'text-slate-400'}`}>
              <td className="px-2 py-1.5 whitespace-nowrap">{s.code}</td>
              <td className="px-2 py-1.5">{s.sites.join(', ')}</td>
              <td className="px-2 py-1.5 whitespace-nowrap tabular-nums">{`${displayDateVn(s.effective_from)} → ${s.effective_to ? displayDateVn(s.effective_to) : '…'}`}</td>
              <td className="px-2 py-1.5 tabular-nums">{s.milestones.map((m) => `Ngày +${m.days}: ${m.amount == null ? 'không áp dụng' : fmtVnd(m.amount)}`).join(' · ')}</td>
              <td className="px-2 py-1.5">
                <button className="p-1 text-slate-500 hover:text-[#0B5FFF]" title="Sửa" onClick={() => setForm(toForm(s))}><Pencil className="w-3.5 h-3.5" /></button>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {form && (
        <SchemeEditor key={form.code || 'new'} form={form} onCancel={() => setForm(null)}
          onSaved={() => { setForm(null); setNotice({ ok: true, text: 'Đã lưu scheme. Kỳ đã chốt giữ số tiền cũ.' }); load(); }} />
      )}
      {notice && <div className={`text-xs ${notice.ok ? 'text-emerald-700' : 'text-red-600'}`}>{notice.text}</div>}
    </div>
  );
};
