// TA tự đăng ký ngày Onsite của mình theo tháng (0102). Admin thấy ngay ở Bonus > Onsite, kiểm và chốt kỳ.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { BTN, FIELD_BASE, CARD_PAD, Banner } from './ui.tsx';
import { bonusService } from '../services/bonusService.ts';
import { vnTodayIso } from '../../../shared/cnbRules.ts';
import { periodOfDate, periodShort, shiftPeriod } from '../../../shared/bonus/period.ts';
import { isWeekend, monthDays } from '../../../shared/bonus/onsite.ts';
import { confirmDialog } from './overlay.tsx';

const WEEK = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
/** Số ô trống trước ngày 1 (tuần bắt đầu Thứ Hai). */
const leadBlanks = (first: string) => (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;

export const OnsiteRegisterPanel: React.FC<{ pic: string }> = ({ pic }) => {
  const today = vnTodayIso();
  const cur = periodOfDate(today);
  const months = useMemo(() => [shiftPeriod(cur, 1), cur, shiftPeriod(cur, -1), shiftPeriod(cur, -2)], [cur]);
  const [month, setMonth] = useState(cur);
  const [saved, setSaved] = useState<string[]>([]);
  const [days, setDays] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const mine = (await bonusService.onsiteDays(month)).filter((d) => d.pic === pic).map((d) => d.day).sort();
      setSaved(mine);
      setDays(new Set(mine));
    } catch (e) {
      // Không giữ ngày của tháng trước khi tháng mới tải lỗi.
      setSaved([]);
      setDays(new Set());
      setNotice({ ok: false, text: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }, [month, pic]);
  useEffect(() => { void load(); }, [load]);

  const list = [...days].sort();
  const dirty = list.join() !== saved.join();
  const grid = monthDays(month);
  const toggle = (d: string) => setDays((s) => { const n = new Set(s); if (n.has(d)) n.delete(d); else n.add(d); return n; });
  const save = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const n = await bonusService.registerOnsite(month, list);
      setSaved(list);
      setNotice({ ok: true, text: `Đã đăng ký ${n} ngày onsite. Admin sẽ kiểm khi chốt kỳ.` });
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  if (!pic) return <div className="text-xs text-slate-600">Tài khoản chưa gắn mã PIC nên không đăng ký onsite được.</div>;
  return (
    <div className={`${CARD_PAD} space-y-3 max-w-xl`}>
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Tháng" className={FIELD_BASE} value={month} disabled={busy}
          onChange={async (e) => {
            const next = e.target.value; // đọc trước khi chờ hộp hỏi: ô chọn tự về giá trị cũ
            if (dirty && !(await confirmDialog('Có ngày chưa lưu. Chuyển tháng?'))) return;
            setNotice(null);
            setMonth(next);
          }}>
          {months.map((m) => <option key={m} value={m}>{periodShort(m)}</option>)}
        </select>
        <span className="text-sm text-slate-700">{`Đã chọn ${days.size} ngày`}</span>
        <button type="button" className={`${BTN.primary} ml-auto`} disabled={!dirty || busy || loading} onClick={() => void save()}>
          <Save className="w-4 h-4" /> Lưu đăng ký
        </button>
      </div>
      {notice && <Banner tone={notice.ok ? 'success' : 'error'}>{notice.text}</Banner>}
      <p className="text-xs text-slate-600">Bấm vào ngày bạn làm onsite, rồi Lưu đăng ký.</p>
      <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
        {WEEK.map((w) => <div key={w} className="font-semibold text-slate-500 py-1">{w}</div>)}
        {Array.from({ length: leadBlanks(grid[0]) }, (_, i) => <span key={`b${i}`} />)}
        {grid.map((d) => {
          const on = days.has(d);
          return (
            <button key={d} type="button" aria-pressed={on} disabled={loading || busy} onClick={() => toggle(d)}
              className={`h-11 rounded-lg border text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-300 ${
                on ? 'bg-brand border-brand text-white font-semibold'
                  : `${isWeekend(d) ? 'bg-slate-50 text-slate-500' : 'bg-white text-slate-800'} border-slate-200 hover:border-blue-300`
              } ${d === today && !on ? 'border-blue-500' : ''}`}>
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
};
