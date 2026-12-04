// Task 37 (phần 2): khung trượt từ dưới lên "Cập nhật kết quả vòng". Cùng quy tắc với form bản máy tính:
// lý do bắt buộc khi rớt (Failed / Canceled / Noshow / Không liên lạc được), "Lý do cá nhân khác" cần ghi chú.
// Lưu qua records-save (kiểm phiên bản, quyền, nhật ký như bản máy tính).
import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { ApiError, candidateService, type CandidateRecord } from '../services/candidateService.ts';
import { allowedReasons, NOTE_REQUIRED_REASON, type ReasonRound } from '../../../shared/reasonRules.ts';
import { changeStatus, draftChanges, draftError, draftFrom, reasonRequired, roundStatuses, type RoundDraft } from './candidateLogic.ts';
import { useLang } from '../i18n.tsx';

interface Props {
  candidate: CandidateRecord;
  round: ReasonRound;
  onClose: () => void;
  onSaved: (c: CandidateRecord) => void;
}

const ROUND_NAME: Record<ReasonRound, string> = { r1: 'R1', r2: 'R2', ob: 'OB' };

export const ChangeRoundSheet: React.FC<Props> = ({ candidate, round, onClose, onSaved }) => {
  const { t } = useLang();
  const [base, setBase] = useState<CandidateRecord>(candidate);
  const [d, setD] = useState<RoundDraft>(() => draftFrom(round, candidate));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [rehire, setRehire] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !saving && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const reasons = allowedReasons(round, d.status) || [];
  const needReason = reasonRequired(round, d.status);
  const problem = draftError(round, d);
  const changes = draftChanges(round, base, d);
  const nothing = Object.keys(changes).length === 0;

  const save = async (ack = false) => {
    setTried(true);
    if (problem || nothing) return;
    setSaving(true);
    setError('');
    try {
      const res = await candidateService.updateCandidate(base.id, { row_version: base.row_version, ...changes }, ack);
      onSaved(res.candidate);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.code === 'ROW_CONFLICT' && e.currentRow) {
        setBase(e.currentRow);
        setError(t('Hồ sơ vừa được sửa ở nơi khác. Đã tải bản mới nhất, kiểm tra lại rồi bấm Lưu.'));
      } else if (e instanceof ApiError && e.code === 'REHIRE_WARNING') {
        setRehire(true);
        setError(e.message);
      } else if (e instanceof ApiError && e.code === 'VALIDATION_FAILED' && e.fields) {
        setError(Object.values(e.fields).join(' '));
      } else {
        setError(e instanceof Error ? e.message : t('Không lưu được hồ sơ.'));
      }
    } finally {
      setSaving(false);
    }
  };

  const title = `Kết quả ${ROUND_NAME[round]}`;
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end bg-slate-900/40" onClick={() => !saving && onClose()}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[92dvh] overflow-y-auto rounded-t-[22px] bg-white px-4 pt-2"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-slate-300" />
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-bold">{title}</h2>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Đóng" className="flex h-11 w-11 items-center justify-center text-slate-500"><X className="h-5 w-5" /></button>
        </div>

        <fieldset className="mt-1">
          <legend className="sr-only">{title}</legend>
          <div className="grid grid-cols-2 gap-2">
            {roundStatuses(round).map((st) => (
              <label
                key={st}
                className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 text-[14px] font-semibold ${d.status === st ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]' : 'border-[#E2E8F0] text-slate-700'} ${st.length > 12 ? 'col-span-2' : ''}`}
              >
                <input type="radio" name="round-status" value={st} checked={d.status === st} onChange={() => setD((x) => changeStatus(round, x, st))} className="h-[18px] w-[18px] accent-[#2563EB]" />
                <span data-no-i18n>{st}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {reasons.length > 0 && (
          <label className="mt-4 block">
            <span className="block text-[13px] font-semibold">Lý do</span>
            {needReason && <span className="block text-xs text-slate-500">Bắt buộc với kết quả này</span>}
            <select
              value={d.reason}
              onChange={(e) => setD((x) => ({ ...x, reason: e.target.value }))}
              aria-invalid={tried && needReason && !d.reason}
              className={`mt-1.5 h-12 w-full rounded-xl border bg-white px-3 text-[15px] ${tried && needReason && !d.reason ? 'border-red-400' : 'border-[#E2E8F0]'}`}
            >
              <option value="">— Chọn lý do —</option>
              {reasons.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
        )}

        <label className="mt-4 block">
          <span className="block text-[13px] font-semibold">Ghi chú</span>
          {d.reason === NOTE_REQUIRED_REASON && <span className="block text-xs text-slate-500">Bắt buộc với lý do này</span>}
          <textarea
            value={d.note}
            onChange={(e) => setD((x) => ({ ...x, note: e.target.value }))}
            rows={3}
            placeholder="Thêm ghi chú (không bắt buộc)"
            className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-[15px]"
          />
        </label>

        {(error || (tried && problem)) && (
          <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error || t(problem)}</span>
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} disabled={saving} className="h-12 flex-1 rounded-xl border border-[#E2E8F0] text-[15px] font-semibold text-slate-700">Hủy</button>
          {rehire ? (
            <button type="button" onClick={() => save(true)} disabled={saving} className="h-12 flex-[2] rounded-xl bg-[#C2410C] text-[15px] font-bold text-white disabled:opacity-60">
              {saving ? 'Đang lưu...' : 'Đã xem cảnh báo, vẫn lưu'}
            </button>
          ) : (
            <button type="button" onClick={() => save(false)} disabled={saving || nothing} className="h-12 flex-[2] rounded-xl bg-[#2563EB] text-[15px] font-bold text-white disabled:opacity-50">
              {saving ? 'Đang lưu...' : 'Lưu kết quả'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
