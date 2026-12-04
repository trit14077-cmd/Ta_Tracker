// Chọn CTV giới thiệu trong form hồ sơ (task 18, migration 0059). Hiện khi Sub_Source = Freelancer.
// Popup: tìm CTV (TA chỉ thấy CTV của mình), hoặc thêm nhanh CTV mới (tên + SĐT) rồi chọn luôn.
import React, { useEffect, useMemo, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { ctvService } from '../services/ctvService.ts';
import { emptyCtv, filterCtv, validateCtv, type Ctv } from '../../../shared/ctv.ts';

const btn = 'inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md border disabled:opacity-40';
const btnGhost = `${btn} border-slate-300 text-slate-700 hover:bg-slate-50`;
const btnPrimary = `${btn} border-[#10205E] bg-[#10205E] text-white hover:bg-[#1B2F7A]`;
const input = 'w-full border border-slate-300 rounded-md px-2 py-1 text-xs';

interface Props {
  user: UserProfile;
  /** CTV đang chọn (null = chưa chọn). */
  value: number | null;
  disabled?: boolean;
  onChange: (id: number | null) => void;
}

export function CtvPicker({ user, value, disabled, onChange }: Props) {
  const [rows, setRows] = useState<Ctv[]>([]);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = () => ctvService.list().then(setRows).catch((e: Error) => setErr(e.message));
  useEffect(() => { void load(); }, []);

  const current = rows.find((r) => r.id === value) ?? null;
  const shown = useMemo(() => filterCtv(rows, { text, pic: '', region: '', activeOnly: true }), [rows, text]);

  const pick = (id: number | null) => { onChange(id); setOpen(false); setAdding(false); setText(''); setErr(''); };

  const create = async () => {
    const draft = { ...emptyCtv(user.role === 'pic' ? user.pic_code ?? '' : ''), name: name.trim(), phone: phone.trim() };
    const bad = validateCtv(draft);
    if (bad) { setErr(bad); return; }
    setBusy(true);
    try {
      const id = await ctvService.save(draft);
      await load();
      setName(''); setPhone('');
      pick(id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="col-span-full flex flex-wrap items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2">
      <span className="text-xs font-semibold text-slate-700">CTV giới thiệu</span>
      <span className="text-xs text-slate-800">{current ? `${current.name}${current.phone ? ` · ${current.phone}` : ''}` : value ? `CTV #${value}` : 'Chưa chọn CTV'}</span>
      {!disabled && (
        <>
          <button type="button" className={btnGhost} onClick={() => setOpen(true)}>{value ? 'Đổi CTV' : 'Chọn CTV'}</button>
          {value != null && <button type="button" className={btnGhost} onClick={() => pick(null)}>Bỏ chọn</button>}
        </>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md rounded-lg bg-white p-4 space-y-3 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-slate-800">{adding ? 'Thêm CTV mới' : 'Chọn CTV giới thiệu'}</div>
              <button type="button" className="p-1 text-slate-500 hover:text-slate-800" onClick={() => setOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            {err && <p className="text-xs text-red-700">{err}</p>}
            {adding ? (
              <div className="space-y-2">
                <input className={input} placeholder="Tên CTV" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                <input className={input} placeholder="Số điện thoại" value={phone} onChange={(e) => setPhone(e.target.value)} />
                <div className="flex gap-2">
                  <button type="button" className={btnPrimary} disabled={busy} onClick={() => void create()}>Lưu và chọn</button>
                  <button type="button" className={btnGhost} disabled={busy} onClick={() => { setAdding(false); setErr(''); }}>Quay lại</button>
                </div>
              </div>
            ) : (
              <>
                <input className={input} placeholder="Tìm tên hoặc SĐT" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
                <ul className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-md text-xs">
                  {shown.length === 0 ? (
                    <li className="px-2 py-3 text-slate-500 italic">Không có CTV phù hợp.</li>
                  ) : shown.map((c) => (
                    <li key={c.id}>
                      <button type="button" className={`w-full text-left px-2 py-1.5 hover:bg-slate-50 ${c.id === value ? 'bg-blue-50' : ''}`} onClick={() => pick(c.id)}>
                        <span className="font-medium">{c.name}</span>{c.phone ? ` · ${c.phone}` : ''}{c.pic ? ` · ${c.pic}` : ''}
                      </button>
                    </li>
                  ))}
                </ul>
                <button type="button" className={btnGhost} onClick={() => { setAdding(true); setErr(''); }}><UserPlus className="w-3.5 h-3.5" /> Thêm CTV mới</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
