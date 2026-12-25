import React, { useCallback, useEffect, useState } from 'react';
import { ListChecks } from 'lucide-react';
import { WdStepsPanel } from './WdStepsPanel.tsx';
import { wdService } from '../services/wdService.ts';
import { WD_STAGES, WD_STEP_BY_KEY, WD_STEPS, summarizeWd, type WdStepRow, type WdSummary } from '../../../shared/wdFlow.ts';
import { waitDays } from '../../../shared/wdTracking.ts';
import { Modal } from './overlay.tsx';
import { BTN } from './ui.tsx';

/**
 * Tóm tắt trạng thái Workday của ứng viên ngay trên trang (đang ở bước nào, chờ ai, chờ bao lâu, còn bước nào đang mở)
 * và nút mở checklist đầy đủ trong popup. Chỉ TA chủ hồ sơ sửa (canEdit), và Admin khi cần sửa khẩn.
 */
const CHIP: Record<string, string> = {
  'In-Progress': 'bg-sky-100 text-sky-800',
  Done: 'bg-emerald-100 text-emerald-800',
  'Cut-off': 'bg-slate-200 text-slate-700',
};

export const WdChecklistButton: React.FC<{
  candidateId: number;
  title: string;
  subtitle?: string;
  canEdit: boolean;
  onSummary?: (s: WdSummary) => void;
}> = ({ candidateId, title, subtitle, canEdit, onSummary }) => {
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<WdStepRow[] | null>(null); // null = đang tải

  const reload = useCallback(async () => {
    try {
      setSteps(await wdService.listSteps(candidateId));
    } catch {
      setSteps([]);
    }
  }, [candidateId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const handleSummary = useCallback(
    (sum: WdSummary) => {
      onSummary?.(sum);
    },
    [onSummary],
  );

  const close = () => {
    setOpen(false);
    reload(); // cập nhật phần tóm tắt theo những gì vừa sửa trong popup
  };

  const sum = steps && steps.length ? summarizeWd(steps) : null;
  const now = new Date();
  const openRows = (steps || [])
    .filter((r) => r.status === 'In-Progress' && WD_STEP_BY_KEY[r.step_key])
    .sort((a, b) => WD_STEP_BY_KEY[a.step_key].ord - WD_STEP_BY_KEY[b.step_key].ord);
  const stage = sum?.stage ? WD_STAGES.find((g) => g.id === sum.stage) : undefined;

  return (
    <>
      <div className="w-full border border-sky-200 bg-sky-50/60 rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-extrabold text-slate-800">Workday (WD)</span>
          {sum ? (
            <>
              <span className={`inline-flex px-3 py-1 rounded-full text-xs font-bold ${CHIP[sum.status] || CHIP['Cut-off']}`}>{sum.status}</span>
              <span className="text-xs text-slate-600 font-mono-tabular">{sum.done + sum.cutOff}/{WD_STEPS.length} bước</span>
            </>
          ) : steps === null ? (
            <span className="text-xs text-slate-500">Đang tải...</span>
          ) : (
            <span className="text-xs text-slate-500">Chưa có bước nào được đánh dấu</span>
          )}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={`${BTN.outline} ml-auto`}
          >
            <ListChecks className="w-4 h-4" />
            Mở checklist
          </button>
        </div>

        {sum && sum.status !== 'Done' && sum.status !== 'Cut-off' && (
          <div className="mt-2 text-sm text-slate-800 space-y-1">
            {openRows.length > 0 ? (
              <>
                <div className="font-semibold">Đang vướng ở:</div>
                <ul className="space-y-0.5">
                  {openRows.map((r) => {
                    const def = WD_STEP_BY_KEY[r.step_key];
                    const days = waitDays(r.started_at, now);
                    return (
                      <li key={r.step_key} className="flex flex-wrap gap-x-2">
                        <span className="font-medium">{def.step}</span>
                        <span className="text-slate-600">
                          · Chờ: <strong>{r.pending_at || 'chưa ghi tên người xử lý'}</strong>
                          {days !== null && days > 0 ? ` · ${days} ngày` : ''}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <div>
                Chưa có bước nào đang mở, bước chính kế tiếp: <strong>{sum.step}</strong>
              </div>
            )}
            {stage && <div className="text-xs text-slate-500">Giai đoạn {stage.id}: {stage.name}</div>}
          </div>
        )}
        {sum && (sum.status === 'Done' || sum.status === 'Cut-off') && (
          <div className="mt-2 text-xs text-slate-500">Các bước chính đã xong, không còn bước nào đang chờ.</div>
        )}
      </div>

      {open && (
        <Modal onClose={close} title={title} subtitle={subtitle} size="lg" align="top" bodyClassName="p-4" className="!bg-ice">
<WdStepsPanel candidateId={candidateId} canEdit={canEdit} onSummary={handleSummary} />
</Modal>
      )}
    </>
  );
};
