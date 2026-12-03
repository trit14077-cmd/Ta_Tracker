// Task 21: khung cảnh báo đỏ khi SĐT / email / CCCD khớp danh sách không nên tuyển lại.
// Có onAck => hiện ô tick "Đã xem cảnh báo" (form ứng viên: thiếu tick thì không lưu được, server kiểm lại).
import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { fmtRehireDate, MATCHED_BY_LABEL, type RehireMatch } from '../services/rehireService.ts';

export const RehireWarningBox: React.FC<{
  matches: RehireMatch[];
  ack?: boolean;
  onAck?: (v: boolean) => void;
  compact?: boolean;
}> = ({ matches, ack = false, onAck, compact = false }) => {
  if (!matches.length) return null;
  return (
    <div className={`${compact ? 'mt-1.5 p-2.5' : 'p-3.5'} bg-red-50 border-2 border-red-400 rounded-lg text-xs text-red-900`} role="alert">
      <div className="flex items-start gap-2.5">
        <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-sm text-red-800">Ứng viên có trong danh sách không nên tuyển lại</p>
          <ul className="mt-1.5 space-y-1.5">
            {matches.map((m) => (
              <li key={m.id} className="border-l-2 border-red-300 pl-2">
                <span className="font-semibold" data-no-i18n>{m.full_name}</span>
                {m.candidate_code ? <span className="font-mono-tabular text-red-700" data-no-i18n> ({m.candidate_code})</span> : null}
                {' · '}<span className="font-semibold">{m.reason_group}</span>
                <span className="block text-red-800" data-no-i18n>{m.note}</span>
                <span className="block text-red-700">
                  Khớp theo: {m.matched_by.map((k) => MATCHED_BY_LABEL[k] || k).join(', ')}
                  {m.approved_at ? ` · Duyệt ngày ${fmtRehireDate(m.approved_at)}` : ''}
                  {m.expires_at ? ` · Hiệu lực đến ${fmtRehireDate(m.expires_at)}` : ' · Vĩnh viễn'}
                </span>
              </li>
            ))}
          </ul>
          {onAck && (
            <label className="mt-2 inline-flex items-center gap-2 font-semibold cursor-pointer select-none">
              <input type="checkbox" checked={ack} onChange={(e) => onAck(e.target.checked)} className="w-4 h-4 accent-red-600" />
              Đã xem cảnh báo
            </label>
          )}
          {onAck && <p className="mt-0.5 text-red-700">Hệ thống vẫn cho lưu sau khi tick. Quyết định cuối cùng là của TA và quản lý.</p>}
        </div>
      </div>
    </div>
  );
};
