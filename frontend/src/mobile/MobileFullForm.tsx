// Form đầy đủ trên điện thoại: dùng lại đúng form của bản máy tính (đủ 8 mục, đủ vòng, đủ trường),
// xếp một cột. Lưu cùng nơi, cùng quy tắc với bản máy tính.
import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { candidateService, type CandidateRecord, type DropdownDataResponse } from '../services/candidateService.ts';
import { TopBar } from './MobileShell.tsx';
import { CandidateFormView } from '../components/CandidateFormView.tsx';
import { confirmDialog } from '../components/overlay.tsx';

interface Props {
  user: UserProfile;
  /** null = nhập hồ sơ mới */
  id: number | null;
  onClose: () => void;
  /** đã lưu xong (mở hồ sơ vừa lưu) */
  onSaved: (candidate: CandidateRecord) => void;
  /** Nằm trong mục Thêm (có thanh dưới, ảnh đại diện) thay vì phủ toàn màn hình. */
  inline?: { onOpenAccount: () => void; onBack?: () => void };
}

export const MobileFullForm: React.FC<Props> = ({ user, id, onClose, onSaved, inline }) => {
  const [dropdowns, setDropdowns] = useState<DropdownDataResponse | null>(null);
  const [candidate, setCandidate] = useState<CandidateRecord | null>(null);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);

  const loadDropdowns = useCallback(async () => {
    try {
      setDropdowns(await candidateService.getDropdowns());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được dữ liệu.');
    }
  }, []);
  const load = useCallback(async () => {
    setError('');
    await loadDropdowns();
    if (id !== null) {
      try {
        setCandidate(await candidateService.getCandidate(id));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Không tìm thấy hồ sơ ứng viên.');
      }
    }
  }, [id, loadDropdowns]);
  useEffect(() => {
    load();
  }, [load]);

  const close = async () => {
    if (dirty && !(await confirmDialog('Bạn chưa lưu thay đổi. Thoát không lưu?'))) return;
    onClose();
  };
  const ready = dropdowns && (id === null || candidate);

  return (
    <div className={inline ? undefined : 'fixed inset-0 z-50 overflow-y-auto bg-ice text-slate-900'}>
      {inline ? (
        <TopBar title="Thêm ứng viên" sub="Điền theo từng mục, mục sau mở khi xong mục trước" user={user} onOpenAccount={inline.onOpenAccount} onBack={inline.onBack} />
      ) : (
      <header className="sticky top-0 z-20 flex items-center gap-2 bg-brand pb-3 pl-1.5 pr-[18px] text-white" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
        <button type="button" onClick={close} aria-label="Quay lại" className="flex h-11 w-11 shrink-0 items-center justify-center"><ArrowLeft className="h-[22px] w-[22px]" /></button>
        <h1 className="min-w-0 flex-1 truncate text-lg font-bold leading-tight">{id === null ? 'Nhập đầy đủ hồ sơ' : 'Sửa đủ các trường'}</h1>
      </header>
      )}
      <div className="p-3 pb-[max(24px,env(safe-area-inset-bottom))]">
        {error ? (
          <div className="flex items-center gap-2 rounded-[14px] border border-red-200 bg-red-50 p-3.5 text-sm text-red-800" role="alert">
            <span className="flex-1">{error}</span>
            <button type="button" onClick={load} className="flex h-11 shrink-0 items-center gap-1 px-2 font-semibold"><RefreshCw className="h-4 w-4" />Thử lại</button>
          </div>
        ) : !ready ? (
          <div className="h-[240px] animate-pulse rounded-[14px] bg-white" aria-hidden="true" />
        ) : (
          <CandidateFormView
            user={user}
            dropdowns={dropdowns}
            editingCandidate={candidate}
            onDirtyChange={setDirty}
            onSaved={(c, stayForNext) => {
              setDirty(false);
              if (!stayForNext) onSaved(c);
            }}
            onCancel={close}
            onRefreshDropdowns={loadDropdowns}
          />
        )}
      </div>
    </div>
  );
};
