// Làm thay TA nghỉ phép (0119): Admin cho một TA xem và điền hồ sơ của TA đang nghỉ, bật / tắt bằng tay.
import React, { useCallback, useEffect, useState } from 'react';
import { userAdminService, type TaCover } from '../services/userAdminService.ts';
import type { UserProfile } from '../services/authService.ts';
import { confirmDialog, toast } from './overlay.tsx';
import { BTN, CARD_PAD, FIELD, H, LABEL } from './ui.tsx';

export const TaCoverCard: React.FC<{ users: UserProfile[]; pics: string[] }> = ({ users, pics }) => {
  const [rows, setRows] = useState<TaCover[]>([]);
  const [away, setAway] = useState('');
  const [cover, setCover] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const covers = [...new Set(users.filter((u) => u.role === 'pic' && u.active && u.pic_code).map((u) => u.pic_code as string))];

  const load = useCallback(async () => {
    try {
      setRows(await userAdminService.listCovers());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách làm thay.');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async (r: TaCover, on: boolean) => {
    setBusy(true);
    setError('');
    try {
      await userAdminService.setCover(r, on);
      toast(on ? 'Đã chuyển quyền làm thay.' : 'Đã tắt quyền làm thay.');
      if (on) { setAway(''); setCover(''); }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được quyền làm thay.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={CARD_PAD}>
      <h3 className={H.group}>Làm thay khi TA nghỉ phép</h3>
      <p className="mt-1 text-xs text-slate-600">
        TA làm thay xem và điền được hồ sơ của TA nghỉ. Ứng viên vẫn đứng tên TA nghỉ. Hết phép thì bấm Tắt quyền.
      </p>
      <form
        className="mt-3 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => { e.preventDefault(); void save({ away, cover }, true); }}
      >
        <label className="block">
          <span className={LABEL}>TA nghỉ</span>
          <select value={away} onChange={(e) => setAway(e.target.value)} className={FIELD} required>
            <option value="">-- Chọn TA --</option>
            {pics.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>TA làm thay</span>
          <select value={cover} onChange={(e) => setCover(e.target.value)} className={FIELD} required>
            <option value="">-- Chọn TA --</option>
            {covers.filter((p) => p !== away).map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <button type="submit" disabled={busy || !away || !cover || away === cover} className={BTN.primary}>Chuyển quyền</button>
      </form>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
      {rows.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-200 text-xs">
          {rows.map((r) => (
            <li key={`${r.away}|${r.cover}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><b data-no-i18n>{r.cover}</b> đang làm thay <b data-no-i18n>{r.away}</b></span>
              <button
                type="button"
                disabled={busy}
                className={BTN.outlineSm}
                onClick={async () => { if (await confirmDialog(`Tắt quyền làm thay: ${r.cover} sẽ không còn xem và điền được hồ sơ của ${r.away}?`)) void save(r, false); }}
              >
                Tắt quyền
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
