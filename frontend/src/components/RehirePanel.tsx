// Task 21: trong hồ sơ ứng viên – trạng thái đề xuất "không tuyển lại" của hồ sơ, cờ khớp danh sách, nút đề xuất.
// TA đề xuất => chờ Admin duyệt; Admin đề xuất => có hiệu lực ngay (chọn 12 tháng / vĩnh viễn).
import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { ApiError } from '../services/candidateService.ts';
import { fmtRehireDate, MATCHED_BY_LABEL, REHIRE_REASON_GROUPS, rehireService, type RehireEntry } from '../services/rehireService.ts';

const STATUS_TEXT: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Đang chờ duyệt', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
  active: { label: 'Đã duyệt', cls: 'bg-red-50 text-red-800 border-red-300' },
  rejected: { label: 'Bị từ chối', cls: 'bg-slate-50 text-slate-600 border-slate-200' },
  removed: { label: 'Đã gỡ khỏi danh sách', cls: 'bg-slate-50 text-slate-600 border-slate-200' },
  expired: { label: 'Hết hiệu lực', cls: 'bg-slate-50 text-slate-600 border-slate-200' },
};

export const RehireProposeModal: React.FC<{
  recordId: number;
  title: string;
  isAdmin: boolean;
  onClose: () => void;
  onDone: (e: RehireEntry) => void;
}> = ({ recordId, title, isAdmin, onClose, onDone }) => {
  const [group, setGroup] = useState('');
  const [note, setNote] = useState('');
  const [permanent, setPermanent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async () => {
    if (!group) return setErr('Chọn nhóm lý do.');
    if (!note.trim()) return setErr('Cần ghi chú sự việc.');
    setBusy(true);
    setErr('');
    try {
      onDone(await rehireService.propose(recordId, group, note.trim(), permanent));
    } catch (e) {
      setErr(e instanceof ApiError || e instanceof Error ? e.message : 'Không gửi được đề xuất.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="w-full max-w-md bg-white rounded-lg shadow-xl overflow-hidden text-xs">
        <div className="flex items-center justify-between px-4 py-3 bg-[#1A2540] text-white">
          <span className="font-bold text-sm">Đề xuất không tuyển lại</span>
          <button type="button" onClick={onClose} disabled={busy} className="p-1 rounded hover:bg-white/10" aria-label="Đóng"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <p className="text-slate-600"><span className="font-semibold text-slate-900" data-no-i18n>{title}</span></p>
          <p className="text-slate-600">
            {isAdmin
              ? 'Bạn là Admin nên ứng viên vào danh sách ngay, không cần duyệt.'
              : 'Đề xuất sẽ được Admin duyệt. Sau khi duyệt, ai nhập lại ứng viên này (trùng SĐT, email hoặc CCCD) sẽ thấy cảnh báo.'}
          </p>
          <label className="block">
            <span className="block font-semibold text-slate-700 mb-1">Nhóm lý do <span className="text-red-600">*</span></span>
            <select value={group} onChange={(e) => setGroup(e.target.value)} className="w-full h-9 px-2 border border-slate-300 rounded-md bg-white">
              <option value="">— Chọn —</option>
              {REHIRE_REASON_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="block font-semibold text-slate-700 mb-1">Ghi chú sự việc <span className="text-red-600">*</span></span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} className="w-full px-2 py-1.5 border border-slate-300 rounded-md" data-no-i18n />
            <span className="block mt-0.5 text-slate-500">Ghi theo sự việc (ngày, việc gì), không nhận xét cá nhân, vì TA khác sẽ đọc.</span>
          </label>
          {isAdmin && (
            <label className="block">
              <span className="block font-semibold text-slate-700 mb-1">Thời hạn</span>
              <select value={permanent ? 'p' : '12'} onChange={(e) => setPermanent(e.target.value === 'p')} className="w-full h-9 px-2 border border-slate-300 rounded-md bg-white">
                <option value="12">12 tháng</option>
                <option value="p">Vĩnh viễn</option>
              </select>
            </label>
          )}
          {err && <p className="text-red-700 font-semibold">{err}</p>}
        </div>
        <div className="flex justify-end gap-2 px-4 py-3 border-t border-slate-200 bg-slate-50">
          <button type="button" onClick={onClose} disabled={busy} className="h-8 px-3 border border-slate-300 rounded-md bg-white hover:bg-slate-50">Hủy</button>
          <button type="button" onClick={submit} disabled={busy} className="h-8 px-3 font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50">
            {busy ? 'Đang gửi...' : isAdmin ? 'Đưa vào danh sách' : 'Gửi đề xuất'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const RehirePanel: React.FC<{ recordId: number; title: string; canPropose: boolean; isAdmin: boolean }> = ({ recordId, title, canPropose, isAdmin }) => {
  const [entry, setEntry] = useState<RehireEntry | null>(null);
  const [flag, setFlag] = useState<{ reason_group: string; matched_by: string[] } | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    rehireService.forRecord(recordId).then(setEntry, () => setEntry(null));
    rehireService.flags([recordId]).then((f) => setFlag(f[String(recordId)] ?? null), () => setFlag(null));
  }, [recordId]);
  useEffect(load, [load]);

  const st = entry ? STATUS_TEXT[entry.status] : null;
  const openEntry = entry && (entry.status === 'pending' || entry.status === 'active');
  // Cờ khớp danh sách do dòng KHÁC (VD hồ sơ cũ của cùng người) – dòng của chính hồ sơ này đã hiện ở trên
  const otherFlag = flag && !(entry && entry.status === 'active');

  if (!entry && !flag && !canPropose) return null;
  return (
    <div className="space-y-2 text-xs">
      {otherFlag && (
        <p className="flex items-start gap-2 px-3 py-2 font-semibold text-red-800 bg-red-50 border border-red-300 rounded">
          <ShieldAlert className="w-4 h-4 shrink-0 text-red-600" />
          <span>
            Ứng viên khớp danh sách không nên tuyển lại: {flag!.reason_group} (khớp theo {flag!.matched_by.map((k) => MATCHED_BY_LABEL[k] || k).join(', ')}).
          </span>
        </p>
      )}
      {entry && st && (
        <div className={`px-3 py-2 border rounded ${st.cls}`}>
          <p className="font-semibold">
            Đề xuất không tuyển lại: {st.label}
            {entry.status === 'active' && (entry.expires_at ? ` (đến ${fmtRehireDate(entry.expires_at)})` : ' (vĩnh viễn)')}
          </p>
          <p className="mt-0.5"><span className="font-semibold">{entry.reason_group}</span> · <span data-no-i18n>{entry.note}</span></p>
          {entry.status === 'rejected' && entry.review_note && <p className="mt-0.5">Lý do của Admin: <span data-no-i18n>{entry.review_note}</span></p>}
          {entry.status === 'removed' && entry.remove_note && <p className="mt-0.5">Lý do gỡ: <span data-no-i18n>{entry.remove_note}</span></p>}
        </div>
      )}
      {canPropose && !openEntry && (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 h-8 px-3 font-semibold text-red-700 bg-white border border-red-300 rounded-md hover:bg-red-50">
          <ShieldAlert className="w-3.5 h-3.5" /> Đề xuất không tuyển lại
        </button>
      )}
      {open && (
        <RehireProposeModal
          recordId={recordId}
          title={title}
          isAdmin={isAdmin}
          onClose={() => setOpen(false)}
          onDone={(e) => { setOpen(false); setEntry(e); load(); }}
        />
      )}
    </div>
  );
};
