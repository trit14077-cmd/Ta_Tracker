// Chọn CTV giới thiệu trong form hồ sơ (task 18, migration 0059). Hiện khi Sub_Source = Freelancer.
// Popup: tìm CTV (TA chỉ thấy CTV của mình), hoặc thêm nhanh CTV mới (tên + SĐT) rồi chọn luôn.
import React, { useEffect, useMemo, useState } from 'react';
import { UserPlus } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { ctvService } from '../services/ctvService.ts';
import { emptyCtv, filterCtv, validateCtv, type Ctv } from '../../../shared/ctv.ts';
import { Modal } from './overlay.tsx';
import { BTN, FIELD_SM } from './ui.tsx';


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
          <button type="button" className={BTN.outlineSm} onClick={() => setOpen(true)}>{value ? 'Đổi CTV' : 'Chọn CTV'}</button>
          {value != null && <button type="button" className={BTN.outlineSm} onClick={() => pick(null)}>Bỏ chọn</button>}
        </>
      )}

      {open && (
        <Modal onClose={() => setOpen(false)} title={adding ? 'Thêm CTV mới' : 'Chọn CTV giới thiệu'} size="sm" bodyClassName="space-y-3 p-5">
{err && <p className="text-xs text-red-700">{err}</p>}
            {adding ? (
              <div className="space-y-2">
                <input className={`${FIELD_SM} w-full`} placeholder="Tên CTV" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                <input className={`${FIELD_SM} w-full`} placeholder="Số điện thoại" value={phone} onChange={(e) => setPhone(e.target.value)} />
                <div className="flex gap-2">
                  <button type="button" className={BTN.primarySm} disabled={busy} onClick={() => void create()}>Lưu và chọn</button>
                  <button type="button" className={BTN.outlineSm} disabled={busy} onClick={() => { setAdding(false); setErr(''); }}>Quay lại</button>
                </div>
              </div>
            ) : (
              <>
                <input className={`${FIELD_SM} w-full`} placeholder="Tìm tên hoặc SĐT" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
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
                <button type="button" className={BTN.outlineSm} onClick={() => { setAdding(true); setErr(''); }}><UserPlus className="w-3.5 h-3.5" /> Thêm CTV mới</button>
              </>
            )}
</Modal>
      )}
    </div>
  );
}
