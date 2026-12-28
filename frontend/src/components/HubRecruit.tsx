// Tab Yêu cầu tuyển (DC gửi, TA duyệt) và Phỏng vấn (ứng viên TA đã gắn vào yêu cầu của kho) trên trang hub.
import React, { useState } from 'react';
import type { DcHubViewData } from '../../../shared/dcHub.ts';
import { dcRequestCode, interviewOf, requestProgress } from '../../../shared/dcHubReport.ts';
import { hubViewService, type DcRequestInput } from '../services/hubViewService.ts';
import { card, num, Table, td, todayVn, viDate } from './HubTable.tsx';
import { BTN, FIELD, FilterField, Banner } from './ui.tsx';
import { confirmDialog } from './overlay.tsx';

const TONE: Record<string, string> = {
  'Chờ duyệt': 'bg-amber-50 text-amber-800', 'Từ chối': 'bg-red-50 text-red-700', 'Quá hạn': 'bg-red-50 text-red-700',
  'Đủ người': 'bg-emerald-50 text-emerald-700', 'Đã nhận việc': 'bg-emerald-50 text-emerald-700',
  'Chờ nhận việc': 'bg-sky-50 text-sky-700', 'Hẹn phỏng vấn': 'bg-indigo-50 text-indigo-700',
};
const Chip: React.FC<{ text: string }> = ({ text }) => (
  <span className={`inline-block rounded-sm px-1.5 py-0.5 whitespace-nowrap ${TONE[text] ?? 'bg-slate-100 text-slate-600'}`}>{text}</span>
);
const EMPTY = { position: '', rank: '', hc: '1', need_by: '', note: '' };

export const HubRequests: React.FC<{ data: DcHubViewData; reload: () => Promise<void> }> = ({ data, reload }) => {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const requests = data.requests ?? [], candidates = data.candidates ?? [];
  const today = todayVn();
  const positions = [...new Map((data.ffm?.positions ?? []).map((p) => [p.position, p.rank])).entries()];
  const set = (k: keyof typeof EMPTY, v: string) => { setForm((f) => ({ ...f, [k]: v })); setMessage(null); };
  const setPosition = (position: string) => {
    const rank = positions.find(([name]) => name === position)?.[1];
    setForm((f) => ({ ...f, position, rank: rank ?? f.rank }));
    setMessage(null);
  };

  const run = async (action: () => Promise<void>, done: string): Promise<boolean> => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      await reload();
      setMessage({ ok: true, text: done });
      return true;
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const input: DcRequestInput = { position: form.position.trim(), rank: form.rank.trim(), hc: Number(form.hc), need_by: form.need_by, note: form.note.trim() };
    if (!input.position) return setMessage({ ok: false, text: 'Chưa nhập vị trí cần tuyển.' });
    if (!Number.isInteger(input.hc) || input.hc < 1 || input.hc > 500) return setMessage({ ok: false, text: 'Số người cần tuyển phải từ 1 đến 500.' });
    if (input.need_by && input.need_by < today) return setMessage({ ok: false, text: 'Ngày cần có người không được ở quá khứ.' });
    if (await run(() => hubViewService.addRequest(input), 'Đã gửi yêu cầu, chờ TA duyệt.')) setForm(EMPTY);
  };
  const withdraw = async (id: number) => {
    if (await confirmDialog('Rút yêu cầu này?')) void run(() => hubViewService.withdrawRequest(id), 'Đã rút yêu cầu.');
  };

  return (
    <>
      <form onSubmit={(e) => void send(e)} className={`${card} p-4 space-y-4`}>
        <div className="text-sm font-bold">Gửi yêu cầu tuyển</div>
        <div className="flex flex-wrap items-end gap-x-3 gap-y-5">
          <FilterField label="Vị trí" className="w-64"><input className={FIELD} list="hub-positions" value={form.position} maxLength={100} onChange={(e) => setPosition(e.target.value)} /></FilterField>
          <datalist id="hub-positions">{positions.map(([name]) => <option key={name} value={name} />)}</datalist>
          <FilterField label="Rank" className="w-24"><input className={FIELD} value={form.rank} maxLength={10} onChange={(e) => set('rank', e.target.value)} /></FilterField>
          <FilterField label="Số người" className="w-24"><input className={FIELD} type="number" min={1} max={500} value={form.hc} onChange={(e) => set('hc', e.target.value)} /></FilterField>
          <FilterField label="Cần trước ngày" className="w-44"><input className={FIELD} type="date" min={today} value={form.need_by} onChange={(e) => set('need_by', e.target.value)} /></FilterField>
          <FilterField label="Ghi chú" className="w-64"><input className={FIELD} value={form.note} maxLength={500} onChange={(e) => set('note', e.target.value)} /></FilterField>
          <button type="submit" className={BTN.primary} disabled={busy}>Gửi TA duyệt</button>
        </div>
        {message && <Banner tone={message.ok ? 'success' : 'error'}>{message.text}</Banner>}
      </form>
      <Table head={['Mã yêu cầu', 'Vị trí', 'Cần tuyển', 'Ứng viên', 'Hẹn PV', 'Chờ OB', 'Đã OB', 'Còn thiếu', 'Ngày gửi', 'Cần trước', 'Trạng thái', '']}
        empty="Chưa có yêu cầu tuyển nào.">
        {requests.map((r) => {
          const p = requestProgress(r, candidates, today);
          return (
            <tr key={r.id}>
              <td className={`${td} font-semibold whitespace-nowrap`} data-no-i18n>{dcRequestCode(data.hub.code, r.id)}</td>
              <td className={td} data-no-i18n>{r.position}</td>
              <td className={num}>{r.hc}</td>
              {[p.cvs, p.scheduled, p.waiting, p.joined, p.gap].map((n, i) => <td key={i} className={num}>{r.status === 'approved' ? n : '—'}</td>)}
              <td className={td}>{viDate(r.created)}</td>
              <td className={td}>{viDate(r.need_by)}</td>
              <td className={td}>
                <Chip text={p.status} />
                {r.status === 'rejected' && r.decision_note && <div className="text-slate-500 mt-0.5" data-no-i18n>{r.decision_note}</div>}
              </td>
              <td className={td}>
                {r.status === 'pending' && <button type="button" className={BTN.outlineSm} disabled={busy} onClick={() => withdraw(r.id)}>Rút</button>}
              </td>
            </tr>
          );
        })}
      </Table>
    </>
  );
};

export const HubInterviews: React.FC<{ data: DcHubViewData }> = ({ data }) => {
  const [result, setResult] = useState('');
  const today = todayVn();
  const requests = new Map((data.requests ?? []).map((r) => [r.id, r]));
  const all = (data.candidates ?? []).map((c) => ({ c, i: interviewOf(c, today) }));
  // Lịch sắp tới xếp trước (gần nhất trước), sau đó tới lịch đã qua (mới nhất trước).
  const list = all.filter((x) => !result || x.i.result === result).sort((a, b) => {
    const da = a.i.date ?? '', db = b.i.date ?? '';
    const fa = da >= today, fb = db >= today;
    return fa !== fb ? (fa ? -1 : 1) : fa ? da.localeCompare(db) : db.localeCompare(da);
  });
  const results = [...new Set(all.map((x) => x.i.result))];
  return (
    <>
      <FilterField label="Kết quả" className="w-56">
        <select className={FIELD} value={result} onChange={(e) => setResult(e.target.value)}>
          <option value="">Mọi kết quả</option>
          {results.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </FilterField>
      <Table head={['Ngày PV', 'Giờ', 'Vòng', 'Ứng viên', 'Vị trí', 'Yêu cầu', 'Nguồn', 'Kết quả']} empty="Chưa có ứng viên nào trong các yêu cầu đã duyệt.">
        {list.map(({ c, i }, index) => (
          <tr key={index}>
            <td className={td}>{viDate(i.date)}</td>
            <td className={td} data-no-i18n>{i.time || '—'}</td>
            <td className={td} data-no-i18n>{i.round}</td>
            <td className={`${td} font-semibold`} data-no-i18n>{c.name}</td>
            <td className={td} data-no-i18n>{requests.get(c.request)?.position ?? ''}</td>
            <td className={`${td} whitespace-nowrap`} data-no-i18n>{dcRequestCode(data.hub.code, c.request)}</td>
            <td className={td} data-no-i18n>{c.source || '—'}</td>
            <td className={td}><Chip text={i.result} /></td>
          </tr>
        ))}
      </Table>
    </>
  );
};
