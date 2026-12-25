import React from 'react';
import { AlertTriangle, Check, RefreshCw } from 'lucide-react';
import { FIELD_CATALOG } from '../../../shared/fieldCatalog.ts';
import type { CandidateRecord } from '../services/candidateService.ts';
import { Modal } from './overlay.tsx';
import { BTN } from './ui.tsx';

interface ConflictResolutionModalProps {
  serverRow: CandidateRecord;
  localDraft: Record<string, unknown>;
  onAcceptServerVersion: (serverRow: CandidateRecord) => void;
  onForceSaveLocalVersion: (latestRowVersion: number) => void;
  onClose: () => void;
}

export const ConflictResolutionModal: React.FC<ConflictResolutionModalProps> = ({
  serverRow,
  localDraft,
  onAcceptServerVersion,
  onForceSaveLocalVersion,
  onClose,
}) => {
  const diffs = FIELD_CATALOG.filter((f) => {
    if (f.type === 'readonly_timestamp' || f.type === 'readonly_computed') return false;
    const sVal = String(serverRow[f.key] ?? '').trim();
    const lVal = String(localDraft[f.key] ?? '').trim();
    return sVal !== lVal;
  });

  return (
    <Modal
      onClose={onClose}
      size="lg"
      dismissable={false}
      scroll={false}
      title={<span className="inline-flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" /> Hồ sơ vừa được người khác sửa</span>}
      subtitle={<>
        Hồ sơ <span className="font-mono-tabular font-semibold">{String(serverRow.candidate_code)}</span> đã được cập nhật lên phiên bản{' '}
        <span className="font-mono-tabular font-semibold">v{serverRow.row_version}</span> bởi người dùng khác trong lúc bạn đang chỉnh sửa.
      </>}
    >
        <div className="p-6 overflow-y-auto space-y-4">
          <p className="text-sm text-slate-700">
            Dưới đây là bảng so sánh giữa <strong>dữ liệu hiện tại trên máy chủ (v{serverRow.row_version})</strong> và{' '}
            <strong>dữ liệu bạn đang nhập</strong>. Vui lòng chọn cách xử lý:
          </p>

          {diffs.length === 0 ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-sm text-sm text-slate-600">
              Nội dung các trường bạn nhập giống với dữ liệu hiện tại trên máy chủ (chỉ khác số phiên bản).
            </div>
          ) : (
            <div className="border border-slate-200 rounded-md overflow-x-auto">
              <table className="tbl w-full min-w-[420px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
                    <th className="py-2.5 px-3 w-1/3">Trường thông tin</th>
                    <th className="py-2.5 px-3 w-1/3">Giá trị trên Máy chủ (v{serverRow.row_version})</th>
                    <th className="py-2.5 px-3 w-1/3">Giá trị của Bạn đang sửa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {diffs.map((field) => {
                    const sVal = String(serverRow[field.key] ?? '');
                    const lVal = String(localDraft[field.key] ?? '');
                    return (
                      <tr key={field.key} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-medium text-slate-800">{field.label}</td>
                        <td className="py-2 px-3 text-emerald-800 bg-emerald-50/40 font-mono-tabular">
                          {sVal || <span className="text-slate-500 italic">(Trống)</span>}
                        </td>
                        <td className="py-2 px-3 text-blue-800 bg-blue-50/40 font-mono-tabular">
                          {lVal || <span className="text-slate-500 italic">(Trống)</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onAcceptServerVersion(serverRow)}
            className={BTN.outline}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Tải lại bản trên Máy chủ (Hủy sửa của tôi)</span>
          </button>
          <button
            type="button"
            onClick={() => onForceSaveLocalVersion(serverRow.row_version)}
            className={BTN.primary}
          >
            <Check className="w-3.5 h-3.5" />
            <span>Ghi đè bằng bản của tôi (Lưu lên v{serverRow.row_version + 1})</span>
          </button>
        </div>
    </Modal>
  );
};
