import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { candidateService, type DropdownDataResponse } from '../services/candidateService.ts';
import { Modal } from './overlay.tsx';
import { LABEL, FIELD, AREA, BTN } from './ui.tsx';

interface ProposeDropdownModalProps {
  initialListKey?: string;
  dropdowns: DropdownDataResponse;
  onClose: () => void;
  onSuccess: () => void;
}

export const ProposeDropdownModal: React.FC<ProposeDropdownModalProps> = ({
  initialListKey = 'sub_source',
  dropdowns,
  onClose,
  onSuccess,
}) => {
  const [listKey, setListKey] = useState(initialListKey);
  const [proposedValue, setProposedValue] = useState('');
  const [parentValue, setParentValue] = useState('');
  const [mappedSource, setMappedSource] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const regions = (dropdowns.lists.region || []).filter((r) => r.active).map((r) => r.value);
  const locations = (dropdowns.lists.location || []).filter((l) => l.active).map((l) => l.value);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!proposedValue.trim()) {
      setError('Vui lòng nhập giá trị đề xuất mới.');
      return;
    }
    if (listKey === 'location' && !parentValue) {
      setError('Vui lòng chọn Vùng/Miền (Region) cha cho Tỉnh/Thành mới.');
      return;
    }
    if (listKey === 'site' && !parentValue) {
      setError('Vui lòng chọn Tỉnh/Thành (Location) cha cho Điểm làm việc mới.');
      return;
    }
    if (listKey === 'sub_source' && !mappedSource.trim()) {
      setError('Vui lòng nhập Nguồn chính (Source) tương ứng cho Sub_Source mới.');
      return;
    }

    setSubmitting(true);
    try {
      await candidateService.submitDropdownRequest({
        listKey,
        proposedValue: proposedValue.trim(),
        parentValue: parentValue.trim(),
        mappedSource: mappedSource.trim(),
        reason: reason.trim(),
      });
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể gửi đề xuất.');
    } finally {
      setSubmitting(false);
    }
  };

  const listMeta = dropdowns.listMeta || [
    { listKey: 'sub_source', label: 'Nguồn chi tiết (Sub_Source)' },
    { listKey: 'position', label: 'Vị trí tuyển dụng (Position)' },
    { listKey: 'site', label: 'Điểm làm việc (Site / Kho)' },
    { listKey: 'location', label: 'Tỉnh / Thành phố (Location)' },
    { listKey: 'region', label: 'Vùng / Miền (Region)' },
  ];

  return (
    <Modal onClose={onClose} title="Đề xuất thêm giá trị mới vào Drop-list" size="sm" dismissable={false} bodyClassName="">
<form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-sm text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className={LABEL}>
              Danh mục cần bổ sung
            </label>
            <select
              value={listKey}
              onChange={(e) => {
                setListKey(e.target.value);
                setParentValue('');
              }}
              className={FIELD}
            >
              {listMeta.map((m) => (
                <option key={m.listKey} value={m.listKey}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={LABEL}>
              Giá trị đề xuất thêm mới *
            </label>
            <input
              type="text"
              value={proposedValue}
              onChange={(e) => setProposedValue(e.target.value)}
              placeholder="Nhập tên tùy chọn muốn bổ sung..."
              className={FIELD}
            />
          </div>

          {listKey === 'location' && (
            <div>
              <label className={LABEL}>
                Thuộc Vùng / Miền (Region) *
              </label>
              <select
                value={parentValue}
                onChange={(e) => setParentValue(e.target.value)}
                className={FIELD}
              >
                <option value="">-- Chọn Vùng/Miền --</option>
                {regions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          )}

          {listKey === 'site' && (
            <div>
              <label className={LABEL}>
                Thuộc Tỉnh / Thành (Location) *
              </label>
              <select
                value={parentValue}
                onChange={(e) => setParentValue(e.target.value)}
                className={FIELD}
              >
                <option value="">-- Chọn Tỉnh/Thành --</option>
                {locations.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          )}

          {listKey === 'sub_source' && (
            <div>
              <label className={LABEL}>
                Ánh xạ sang Nguồn chính (Source) *
              </label>
              <input
                type="text"
                value={mappedSource}
                onChange={(e) => setMappedSource(e.target.value)}
                placeholder="Ví dụ: Social Media, Job Board, Campus & Event..."
                className={FIELD}
              />
            </div>
          )}

          <div>
            <label className={LABEL}>
              Lý do / Ghi chú gửi Admin
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ví dụ: Mở thêm cơ sở mới hoặc kênh tuyển dụng mới..."
              className={AREA}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className={BTN.outline}
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={BTN.primary}
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Đang gửi...' : 'Gửi đề xuất'}</span>
            </button>
          </div>
        </form>
</Modal>
  );
};
