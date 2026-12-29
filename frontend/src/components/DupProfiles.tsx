// Hồ sơ trùng (0118): danh sách hồ sơ trùng SĐT / email / CCCD và cửa sổ xem đầy đủ, chỉ xem, kể cả hồ sơ của TA khác.
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { normalizeAndValidatePhone } from '../../../shared/validation.ts';
import { BOARD_COLS } from '../../../shared/pipelineRules.ts';
import type { UserProfile } from '../services/authService.ts';
import { candidateService, type DupKey, type DupProfile, type DupRow } from '../services/candidateService.ts';
import { CandidateDetailModal } from './CandidateDetailModal.tsx';
import { Modal } from './overlay.tsx';
import { H, LINK_BTN, Loading } from './ui.tsx';

const errText = (e: unknown) => (e instanceof Error ? e.message : 'Không mở được hồ sơ trùng.');
const fmt = (iso: string) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
const colLabel = (k: string) => BOARD_COLS.find((c) => c.key === k)?.label ?? k;

export const DupProfileModal: React.FC<{ row: DupRow; dupKey: DupKey; user: UserProfile; onClose: () => void }> = ({ row, dupKey, user, onClose }) => {
  const [data, setData] = useState<DupProfile | null>(null);
  const [error, setError] = useState('');
  const { phone, email, via } = dupKey;

  useEffect(() => {
    let live = true;
    // Số trong form có thể chưa chuẩn hóa (người dùng vừa gõ), server so khớp theo số đã chuẩn hóa.
    const p = phone ? normalizeAndValidatePhone(phone).normalized || phone : undefined;
    candidateService.openDuplicate(row.id, { phone: p, email, via })
      .then((d) => { if (live) setData(d); })
      .catch((e) => { if (live) setError(errText(e)); });
    return () => { live = false; };
  }, [row.id, phone, email, via]);

  // Đưa ra body: nơi gọi nằm trong khung cảnh báo / danh sách, cửa sổ không được thừa hưởng chữ đậm, gạch đầu dòng.
  if (!data) {
    return createPortal(
      <Modal onClose={onClose} size="sm" title={<span data-no-i18n>{row.candidate_code}</span>}>
        {error ? <p role="alert" className="text-xs text-red-700">{error}</p> : <Loading />}
      </Modal>,
      document.body,
    );
  }
  return createPortal(
    <CandidateDetailModal
      viewOnly
      candidate={data.candidate}
      user={user}
      canEdit={false}
      onEdit={() => undefined}
      onClose={onClose}
      extra={
        <>
          {data.taOff && (
            <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-sm px-3 py-2">
              TA phụ trách hồ sơ này đã nghỉ. Cần nhận lại ứng viên thì liên hệ Admin.
            </p>
          )}
          {data.history.length > 0 && (
            <section>
              <h3 className={`${H.group} mb-2 pb-1 border-b border-slate-200`}>Lịch sử chuyển vòng</h3>
              <ul className="space-y-1 text-xs text-slate-700">
                {data.history.map((h) => (
                  <li key={h.id}>
                    <span className="font-mono-tabular">{fmt(h.at)}</span>: {h.from_box ? colLabel(h.from_box) : '—'} → <b>{h.to_box ? colLabel(h.to_box) : '—'}</b>
                    {h.actor_username && <span data-no-i18n> ({h.actor_username})</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {data.comments.length > 0 && (
            <section>
              <h3 className={`${H.group} mb-2 pb-1 border-b border-slate-200`}>Bình luận</h3>
              <ul className="space-y-2 text-xs text-slate-700">
                {data.comments.map((c) => (
                  <li key={c.id} data-no-i18n>
                    <b>{c.author}</b> <span className="font-mono-tabular text-slate-500">{fmt(c.at)}</span>
                    <p className="whitespace-pre-wrap break-words">{c.body}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      }
    />,
    document.body,
  );
};

export const DupList: React.FC<{ rows: DupRow[]; dupKey: DupKey; user: UserProfile }> = ({ rows, dupKey, user }) => {
  // Giữ khóa lúc bấm: form có thể bị xóa trắng sau khi lưu trong lúc cửa sổ đang mở.
  const [open, setOpen] = useState<{ row: DupRow; key: DupKey } | null>(null);
  return (
    <>
      <ul className="mt-1 space-y-0.5 list-disc list-inside">
        {rows.map((d, i) => (
          <li key={`${d.id}-${i}`}>
            Mã UV: <span className="font-mono-tabular font-semibold">{d.candidate_code}</span> — {d.full_name}
            {d.pic && <> (PIC: {d.pic})</>}
            {d.ta_off && <b> · TA đã nghỉ</b>}
            {d.id > 0 && (
              <button type="button" className={`${LINK_BTN} ml-2`} onClick={() => setOpen({ row: d, key: dupKey })}>Xem hồ sơ</button>
            )}
          </li>
        ))}
      </ul>
      {open && <DupProfileModal row={open.row} dupKey={open.key} user={user} onClose={() => setOpen(null)} />}
    </>
  );
};

/** Danh sách hồ sơ trùng của một hồ sơ mình xem được (dùng trong cửa sổ chi tiết). */
export const DupOfRecord: React.FC<{ recordId: number; user: UserProfile }> = ({ recordId, user }) => {
  const [rows, setRows] = useState<DupRow[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setRows([]);
    setError('');
    candidateService.listDuplicatesOf(recordId)
      .then((r) => { if (live) setRows(r); })
      .catch((e) => { if (live) setError(errText(e)); });
    return () => { live = false; };
  }, [recordId]);
  if (error) return <p className="mt-1">{error}</p>;
  return rows.length ? <DupList rows={rows} dupKey={{ via: recordId }} user={user} /> : null;
};

/** Hộp thư ứng tuyển: bấm mới tra hồ sơ trùng theo SĐT của đơn. */
export const DupByPhone: React.FC<{ phone: string; user: UserProfile }> = ({ phone, user }) => {
  const [rows, setRows] = useState<DupRow[] | null>(null);
  const [error, setError] = useState('');
  const load = async () => {
    setError('');
    const r = await candidateService.checkPhoneDuplicate(phone).catch(() => null);
    if (!r || r.checkFailed) setError('Không tải được danh sách hồ sơ trùng.');
    else setRows(r.duplicates);
  };
  if (rows) return <DupList rows={rows} dupKey={{ phone }} user={user} />;
  return (
    <>
      <button type="button" className={`${LINK_BTN} ml-2`} onClick={() => void load()}>Xem hồ sơ trùng</button>
      {error && <span className="ml-2">{error}</span>}
    </>
  );
};
