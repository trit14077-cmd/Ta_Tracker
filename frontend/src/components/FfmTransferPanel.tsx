// Tab FFM: nhập và xem các ca thuyên chuyển nội bộ (admin). Mỗi ca nhập một lần, app trừ bên đi và cộng bên đến.
import React, { useMemo, useState } from 'react';
import { ffmService } from '../services/ffmService.ts';
import { availableToMove, unmatchedTransfers, type FfmPosKey, type FfmTransfer } from '../../../shared/ffmTransfer.ts';
import { isoWeek, type FfmPosition } from '../../../shared/ffm.ts';
import { BTN, FIELD_SM, LINK_DANGER, CARD } from './ui.tsx';
import { confirmDialog } from './overlay.tsx';

const label = (k: FfmPosKey) => `${k.site || k.region} · ${k.position} (${k.dept})`;
/** Giá trị ô chọn cho đầu nằm ngoài bảng FFM. */
const OUTSIDE = 'outside';
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

function PositionSelect({ title, value, onChange, positions }: {
  title: string; value: string; onChange: (v: string) => void; positions: FfmPosition[];
}) {
  const groups = useMemo(() => {
    const m = new Map<string, FfmPosition[]>();
    for (const p of positions) m.set(p.dept, [...(m.get(p.dept) ?? []), p]);
    return [...m.entries()];
  }, [positions]);
  return (
    <label className="text-xs text-slate-700">{title}
      <select className={`${FIELD_SM} w-full mt-1`} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Chọn vị trí…</option>
        <option value={OUTSIDE}>Ngoài bảng FFM</option>
        {groups.map(([dept, list]) => (
          <optgroup key={dept} label={dept}>
            {list.map((p) => <option key={p.id} value={String(p.id)}>{p.region} · {p.site} · {p.position}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

export function FfmTransferPanel({ positions, transfers, onChanged }: {
  positions: FfmPosition[]; transfers: FfmTransfer[]; onChanged: () => Promise<void>;
}) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [qty, setQty] = useState('1');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const lost = useMemo(() => new Set(unmatchedTransfers(positions, transfers).map((t) => t.id)), [positions, transfers]);

  const run = async (job: () => Promise<void>, done: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await job();
      await onChanged();
      setMsg(done);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    const n = Number(qty);
    if (!from || !to) { setMsg('Chọn nơi đi và nơi đến.'); return; }
    if (from === to) { setMsg('Nơi đi và nơi đến phải khác nhau.'); return; }
    if (!Number.isInteger(n) || n < 1) { setMsg('Số người phải là số nguyên từ 1.'); return; }
    if (!date || date > today()) { setMsg('Chỉ ghi khi đã nhận việc: ngày hiệu lực không được sau hôm nay.'); return; }
    const id = (v: string) => (v === OUTSIDE ? null : Number(v));
    const source = positions.find((p) => p.id === id(from));
    const left = source ? availableToMove(positions, transfers, source, isoWeek(new Date(`${date}T00:00:00`))) : null;
    if (left !== null && n > left) { setMsg(`Nơi đi chỉ còn ${left} người, không chuyển ${n} người được.`); return; }
    void run(async () => {
      await ffmService.addTransfer({ from: id(from), to: id(to), qty: n, date, note: note.trim() });
      setFrom(''); setTo(''); setQty('1'); setNote('');
    }, 'Đã lưu ca thuyên chuyển.');
  };

  return (
    <div className={`${CARD} p-3 space-y-2`}>
      <div className="grid md:grid-cols-2 gap-2">
        <PositionSelect title="Đi từ" value={from} onChange={setFrom} positions={positions} />
        <PositionSelect title="Đến" value={to} onChange={setTo} positions={positions} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-[90px_160px_1fr_auto] gap-2 items-end">
        <label className="text-xs text-slate-700">Số người
          <input type="number" min={1} className={`${FIELD_SM} w-full mt-1`} value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        <label className="text-xs text-slate-700">Ngày hiệu lực
          <input type="date" max={today()} className={`${FIELD_SM} w-full mt-1`} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="text-xs text-slate-700">Ghi chú (tùy chọn)
          <input className={`${FIELD_SM} w-full mt-1`} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button type="button" className={BTN.primary} disabled={busy} onClick={submit}>Lưu ca chuyển</button>
      </div>
      {msg && <div role="status" className="text-xs text-slate-700">{msg}</div>}
      {transfers.length > 0 && (
        <div className="overflow-auto max-h-56">
          <table className="tbl min-w-full text-slate-800">
            <thead>
              <tr className="text-left text-slate-500">
                {['Ngày hiệu lực', 'Tuần', 'Đi từ', 'Đến', 'Số người', 'Ghi chú', ''].map((h) => <th key={h} className="px-2 py-1">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {transfers.map((t) => (
                <tr key={t.id} className="border-t border-slate-100">
                  <td className="px-2 py-1 whitespace-nowrap">{t.effective_date.split('-').reverse().join('/')}</td>
                  <td className="px-2 py-1">{t.week}</td>
                  <td className="px-2 py-1">{t.from ? label(t.from) : 'Ngoài bảng FFM'}</td>
                  <td className="px-2 py-1">{t.to ? label(t.to) : 'Ngoài bảng FFM'}</td>
                  <td className="px-2 py-1">{t.qty}</td>
                  <td className="px-2 py-1">
                    {t.note}
                    {lost.has(t.id) && <span className="text-red-700"> Không khớp vị trí nào, hãy xóa và nhập lại.</span>}
                  </td>
                  <td className="px-2 py-1">
                    <button type="button" className={LINK_DANGER} disabled={busy}
                      onClick={async () => { if (await confirmDialog('Xóa ca thuyên chuyển này?')) void run(() => ffmService.deleteTransfer(t.id), 'Đã xóa.'); }}>
                      Xóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
