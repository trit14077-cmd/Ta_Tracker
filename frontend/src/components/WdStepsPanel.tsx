import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, Loader2, Scissors } from 'lucide-react';
import { wdService } from '../services/wdService.ts';
import {
  WD_STAGES, WD_STEPS, WD_STEP_STATUSES, summarizeWd,
  type WdStepRow, type WdStepStatus, type WdSummary,
} from '../../../shared/wdFlow.ts';

/**
 * Checklist quy trình Workday của một ứng viên: mỗi bước có 3 trạng thái In-Progress / Done / Cut-off.
 * Bấm lại trạng thái đang chọn = bỏ về "Chưa bắt đầu". Chỉ TA chủ hồ sơ sửa được (canEdit); Admin chỉ xem.
 * Mỗi lần lưu, cột WD cũ của hồ sơ được server tự tính lại; onSummary báo kết quả để màn cha cập nhật dòng đang hiện.
 */
const STATUS_STYLE: Record<WdStepStatus, { on: string; icon: React.ReactNode }> = {
  'In-Progress': { on: 'bg-sky-600 text-white border-sky-600', icon: <Loader2 className="w-3.5 h-3.5" /> },
  Done: { on: 'bg-emerald-600 text-white border-emerald-600', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  'Cut-off': { on: 'bg-slate-600 text-white border-slate-600', icon: <Scissors className="w-3.5 h-3.5" /> },
};
const STAGE_BORDER: Record<number, string> = { 1: 'border-l-orange-400', 2: 'border-l-violet-500', 3: 'border-l-teal-500', 4: 'border-l-indigo-500' };

export const WdStepsPanel: React.FC<{
  candidateId: number;
  canEdit: boolean;
  onSummary?: (s: WdSummary) => void;
}> = ({ candidateId, canEdit, onSummary }) => {
  const [rows, setRows] = useState<Record<string, WdStepRow>>({});
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const summaryCb = useRef(onSummary);
  summaryCb.current = onSummary;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await wdService.listSteps(candidateId);
      setRows(Object.fromEntries(list.map((r) => [r.step_key, r])));
      summaryCb.current?.(summarizeWd(list));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được checklist WD.');
    } finally {
      setLoading(false);
    }
  }, [candidateId]);

  useEffect(() => {
    load();
  }, [load]);

  // Gợi ý tên người đã gõ trước đó (vẫn gõ được tên mới).
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    wdService.pendingNames().then((n) => alive && setNames(n)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const summary = useMemo(() => summarizeWd(Object.values(rows)), [rows]);

  const apply = (next: Record<string, WdStepRow>) => {
    setRows(next);
    summaryCb.current?.(summarizeWd(Object.values(next)));
  };

  const setStatus = async (stepKey: string, status: WdStepStatus) => {
    if (!canEdit || busyKey) return;
    setBusyKey(stepKey);
    setError('');
    try {
      const cur = rows[stepKey];
      if (cur?.status === status) {
        await wdService.clearStep(candidateId, stepKey);
        const rest = { ...rows };
        delete rest[stepKey];
        apply(rest);
      } else {
        // Vướng ở bước này: các bước đứng trước mà chưa đánh dấu thì coi như đã xong (hỏi trước, không đè bước đã có trạng thái).
        // Chỉ tính trong cùng giai đoạn với bước này.
        const me = WD_STEPS.find((d) => d.key === stepKey);
        const prev = status === 'In-Progress' && me ? WD_STEPS.filter((d) => d.stage === me.stage && d.ord < me.ord && !rows[d.key]).map((d) => d.key) : [];
        let next = rows;
        if (prev.length && window.confirm(`Có ${prev.length} bước đứng trước chưa đánh dấu. Đặt các bước đó là Done luôn?`)) {
          const done = await wdService.saveSteps(candidateId, prev, 'Done');
          next = { ...next, ...Object.fromEntries(done.map((r) => [r.step_key, r])) };
        }
        const saved = await wdService.saveStep(candidateId, stepKey, { status });
        apply({ ...next, [stepKey]: saved });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được bước WD.');
    } finally {
      setBusyKey('');
    }
  };

  /** Đánh dấu Done cả giai đoạn: bỏ qua bước đã Done hoặc Cut-off (không xoá, không đè). */
  const doneStage = async (stageId: number, stageName: string) => {
    if (!canEdit || busyKey) return;
    const keys = WD_STEPS.filter((d) => d.stage === stageId && rows[d.key]?.status !== 'Done' && rows[d.key]?.status !== 'Cut-off').map((d) => d.key);
    if (!keys.length) return;
    if (!window.confirm(`Đánh dấu Done ${keys.length} bước của giai đoạn "${stageName}"? Bước đã Done hoặc Cut-off được giữ nguyên.`)) return;
    setBusyKey(`stage:${stageId}`);
    setError('');
    try {
      const saved = await wdService.saveSteps(candidateId, keys, 'Done');
      apply({ ...rows, ...Object.fromEntries(saved.map((r) => [r.step_key, r])) });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được bước WD.');
    } finally {
      setBusyKey('');
    }
  };

  const setText = async (stepKey: string, field: 'pending_at' | 'note', value: string) => {
    const cur = rows[stepKey];
    if (!canEdit || !cur || (cur[field] || '') === value.trim()) return;
    setError('');
    try {
      const saved = await wdService.saveStep(candidateId, stepKey, { status: cur.status, [field]: value });
      apply({ ...rows, [stepKey]: saved });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được bước WD.');
    }
  };

  const finished = summary.done + summary.cutOff;
  const pct = Math.round((finished / summary.total) * 100);

  return (
    <section className="border border-slate-200 rounded-xl bg-white">
      <header className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center gap-3">
        <h3 className="text-sm font-extrabold text-slate-900">Checklist Workday (WD)</h3>
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <div className="w-28 h-2 rounded-full bg-slate-200 overflow-hidden">
            <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
          </div>
          <span className="font-mono-tabular">{finished}/{summary.total}</span>
        </div>
        {summary.status && (
          <span className="text-xs text-slate-700">
            <strong>{summary.status}</strong>
            {summary.step ? ` · ${summary.step}` : ''}
            {summary.pending_at ? ` · ${summary.pending_at}` : ''}
          </span>
        )}
        {loading && <span className="text-xs text-slate-400">Đang tải checklist WD...</span>}
      </header>
      <datalist id="wd-step-names">
        {names.map((n) => <option key={n} value={n} />)}
      </datalist>

      {error && (
        <div className="m-3 p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}
      <p className="px-4 pt-3 text-xs text-slate-500">
        {canEdit
          ? 'Bấm trạng thái để đánh dấu bước. Bấm lại trạng thái đang chọn để đưa về "Chưa bắt đầu". Các bước có thể chạy song song.'
          : 'Chỉ TA phụ trách hồ sơ mới sửa được checklist WD.'}
      </p>

      <div className="p-3 space-y-4">
        {WD_STAGES.map((stage) => (
          <div key={stage.id}>
            <div className="mb-1.5 flex items-start justify-between gap-2">
              <div>
                <div className="text-[13px] font-extrabold text-slate-800">{stage.id}. {stage.name}</div>
                <div className="text-[11px] text-slate-500">{stage.hint}</div>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => doneStage(stage.id, stage.name)}
                  disabled={Boolean(busyKey) || WD_STEPS.every((d) => d.stage !== stage.id || rows[d.key]?.status === 'Done' || rows[d.key]?.status === 'Cut-off')}
                  className="shrink-0 px-2.5 py-1 text-[12px] font-semibold rounded-lg border border-emerald-300 text-emerald-700 bg-white hover:bg-emerald-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Done cả giai đoạn
                </button>
              )}
            </div>
            <ul className="space-y-1.5">
              {WD_STEPS.filter((s) => s.stage === stage.id).map((def) => {
                const row = rows[def.key];
                return (
                  <li key={def.key} className={`border border-slate-200 border-l-4 ${STAGE_BORDER[stage.id]} rounded-lg px-3 py-2 ${row ? 'bg-white' : 'bg-slate-50/60'}`}>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <div className="min-w-[220px] flex-1">
                        <div className="text-[13px] font-semibold text-slate-900 leading-snug">{def.step}</div>
                        <div className="text-[11px] text-slate-500">{def.owner}{def.core ? ' · Bước chính' : ''}</div>
                      </div>
                      <div className="inline-flex gap-1">
                        {WD_STEP_STATUSES.map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={!canEdit || Boolean(busyKey)}
                            onClick={() => setStatus(def.key, st)}
                            className={`inline-flex items-center gap-1 h-7 px-2 text-[11px] font-bold rounded-full border disabled:cursor-default ${
                              row?.status === st ? STATUS_STYLE[st].on : 'bg-white text-slate-500 border-slate-300 hover:bg-slate-100 disabled:hover:bg-white'
                            }`}
                          >
                            {STATUS_STYLE[st].icon}
                            {st}
                          </button>
                        ))}
                        {!row && <span className="inline-flex items-center gap-1 h-7 px-2 text-[11px] text-slate-400"><CircleDashed className="w-3.5 h-3.5" /> Chưa bắt đầu</span>}
                      </div>
                    </div>
                    {row && (
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {row.status === 'In-Progress' && (
                          <input
                            key={`${def.key}-p-${row.updated_at}`}
                            defaultValue={row.pending_at}
                            list="wd-step-names"
                            disabled={!canEdit}
                            placeholder="Tên người xử lý, ví dụ: Nguyễn Thị Lan"
                            title="Gõ tên người đang giữ việc này (không gõ tên bộ phận)"
                            maxLength={200}
                            onBlur={(e) => setText(def.key, 'pending_at', e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                            className="h-7 w-64 px-2 text-xs border border-slate-300 rounded-md disabled:bg-transparent disabled:border-transparent"
                          />
                        )}
                        <input
                          key={`${def.key}-n-${row.updated_at}`}
                          defaultValue={row.note}
                          disabled={!canEdit}
                          placeholder="Ghi chú"
                          maxLength={1000}
                          onBlur={(e) => setText(def.key, 'note', e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                          className="h-7 flex-1 min-w-[160px] px-2 text-xs border border-slate-300 rounded-md disabled:bg-transparent disabled:border-transparent"
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
};
