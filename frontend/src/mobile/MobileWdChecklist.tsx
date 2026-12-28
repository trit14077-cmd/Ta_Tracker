// Task 37 (bổ sung): Checklist WD của một hồ sơ trên điện thoại – 4 giai đoạn gập/mở, mỗi bước 3 nút
// Đang làm / Xong / Cut-off (bấm lại nút đang chọn = bỏ), ô "Chờ ai" cho bước đang làm, "Xong cả giai đoạn".
// Quy tắc lưu giống WdStepsPanel bản máy tính. Chỉ TA chủ hồ sơ sửa; Admin chỉ xem.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { candidateService, type CandidateRecord } from '../services/candidateService.ts';
import { wdService } from '../services/wdService.ts';
import { useLang } from '../i18n.tsx';
import { WD_STEPS, WD_STEP_BY_KEY, summarizeWd, wdStepsToDoneBefore, type WdStepRow, type WdStepStatus } from '../../../shared/wdFlow.ts';
import { defaultOpenStage, stageViews, waitDays, waitLabel, wdCanEdit, WD_LATE_DAYS } from './wdLogic.ts';
import { confirmDialog } from '../components/overlay.tsx';

interface Props {
  id: number;
  user: UserProfile;
  onBack: () => void;
  /** đã lưu ít nhất một bước (để màn trước tải lại) */
  onChanged: () => void;
}

const BTN: { status: WdStepStatus; label: string; on: string }[] = [
  { status: 'In-Progress', label: 'Đang làm', on: 'border-steel bg-steel text-white' },
  { status: 'Done', label: 'Xong', on: 'border-[#16A34A] bg-[#16A34A] text-white' },
  { status: 'Cut-off', label: 'Cut-off', on: 'border-ink-soft bg-ink-soft text-white' },
];
const s = (v: unknown) => String(v ?? '').trim();
const dm = (iso: string) => (iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');

export const MobileWdChecklist: React.FC<Props> = ({ id, user, onBack, onChanged }) => {
  const { t } = useLang();
  const [c, setC] = useState<CandidateRecord | null>(null);
  const [rows, setRows] = useState<Record<string, WdStepRow> | null>(null);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [names, setNames] = useState<string[]>([]);

  const load = useCallback(async () => {
    setError('');
    try {
      const [cand, list] = await Promise.all([candidateService.getCandidate(id), wdService.listSteps(id)]);
      const map = Object.fromEntries(list.map((r) => [r.step_key, r]));
      setC(cand);
      setRows(map);
      setOpen((o) => o ?? defaultOpenStage(stageViews(map)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được checklist WD.');
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let alive = true;
    wdService.pendingNames().then((n) => alive && setNames(n)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const canEdit = c ? wdCanEdit(user, c) : false;
  const views = useMemo(() => (rows ? stageViews(rows) : []), [rows]);
  const sum = useMemo(() => summarizeWd(rows ? Object.values(rows) : []), [rows]);

  const run = async (key: string, fn: () => Promise<Record<string, WdStepRow>>) => {
    if (!canEdit || busy || !rows) return;
    setBusy(key);
    setSaveError('');
    try {
      setRows(await fn());
      onChanged();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : t('Không lưu được bước WD.'));
    } finally {
      setBusy('');
    }
  };

  const setStatus = (stepKey: string, status: WdStepStatus) =>
    run(stepKey, async () => {
      const cur = rows!;
      if (cur[stepKey]?.status === status) {
        await wdService.clearStep(id, stepKey);
        const rest = { ...cur };
        delete rest[stepKey];
        return rest;
      }
      const prev = status === 'Cut-off' ? [] : wdStepsToDoneBefore(cur, stepKey);
      let next = cur;
      if (prev.length) {
        const done = await wdService.saveSteps(id, prev, 'Done');
        next = { ...next, ...Object.fromEntries(done.map((r) => [r.step_key, r])) };
      }
      const saved = await wdService.saveStep(id, stepKey, { status });
      return { ...next, [stepKey]: saved };
    });

  const doneStage = async (stageId: number, todo: string[]) => {
    if (!todo.length || !(await confirmDialog(t(`Đánh dấu Xong ${todo.length} bước còn lại của giai đoạn ${stageId}? Bước đã Xong hoặc Cut-off được giữ nguyên.`)))) return;
    run(`stage:${stageId}`, async () => {
      // Kèm cả bước còn sót của các giai đoạn phía trên.
      const keys = WD_STEPS.filter((d) => d.stage <= stageId && rows![d.key]?.status !== 'Done' && rows![d.key]?.status !== 'Cut-off').map((d) => d.key);
      const saved = await wdService.saveSteps(id, keys, 'Done');
      return { ...rows!, ...Object.fromEntries(saved.map((r) => [r.step_key, r])) };
    });
  };

  const setPending = (stepKey: string, value: string) => {
    const cur = rows?.[stepKey];
    if (!cur || (cur.pending_at || '') === value.trim()) return;
    run(`pending:${stepKey}`, async () => {
      const saved = await wdService.saveStep(id, stepKey, { status: cur.status, pending_at: value });
      return { ...rows!, [stepKey]: saved };
    });
  };

  const finished = sum.done + sum.cutOff;
  const pct = Math.round((finished / sum.total) * 100);
  const openRow = sum.status === 'In-Progress' ? Object.values(rows || {}).filter((r) => r.status === 'In-Progress').sort((a, b) => WD_STEP_BY_KEY[a.step_key].ord - WD_STEP_BY_KEY[b.step_key].ord)[0] : undefined;
  const days = openRow ? waitDays(openRow.started_at, new Date()) : null;
  const sub = c ? [s(c.full_name), s(c.emp_id) || s(c.candidate_code), dm(s(c.ob_date)) && `OB ${dm(s(c.ob_date))}`].filter(Boolean).join(' · ') : '';

  return (
    <>
      <header className="sticky top-0 z-20 flex items-center gap-1 bg-brand pb-3 pl-1.5 pr-[18px] text-white" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
        <button type="button" onClick={onBack} aria-label="Quay lại" className="flex h-11 w-11 shrink-0 items-center justify-center"><ArrowLeft className="h-[22px] w-[22px]" /></button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold leading-tight">Checklist WD</h1>
          {sub && <p className="mt-0.5 truncate text-xs text-line-strong" data-no-i18n>{sub}</p>}
        </div>
      </header>

      {error ? (
        <div className="p-4">
          <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
            <span>{error}</span>
            <button type="button" onClick={load} className="flex h-11 shrink-0 items-center gap-1 px-2 font-semibold"><RefreshCw className="h-4 w-4" />Thử lại</button>
          </div>
        </div>
      ) : !rows || !c ? (
        <div className="flex flex-col gap-3 p-4" aria-hidden="true">{[0, 1, 2, 3].map((i) => <div key={i} className="h-[64px] animate-pulse rounded-[14px] bg-white" />)}</div>
      ) : (
        <div className="flex flex-col gap-2.5 p-4">
          <section className="rounded-[14px] border border-line bg-white px-3.5 py-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-[13px] font-bold">Tiến độ</h2>
              <span className="text-[13px] font-bold">{`${finished}/${sum.total} bước`}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-2 bg-[#16A34A]" style={{ width: `${pct}%` }} /></div>
            {openRow ? (
              <p className="mt-2 text-[12.5px] text-slate-600">
                Đang làm: <b className="text-slate-900">{WD_STEP_BY_KEY[openRow.step_key].step}</b>
                {(openRow.pending_at || days !== null) && (
                  <> · chờ <b className={days !== null && days > WD_LATE_DAYS ? 'text-[#C2410C]' : 'text-slate-900'}><span data-no-i18n>{openRow.pending_at}</span>{openRow.pending_at && days !== null ? ' ' : ''}{t(waitLabel(days))}</b></>
                )}
              </p>
            ) : (
              <p className="mt-2 text-[12.5px] text-slate-600">{sum.status ? 'Không còn bước đang làm.' : 'Chưa đánh dấu bước nào.'}</p>
            )}
          </section>

          {saveError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">{saveError}</div>}

          {views.map((v) => {
            const expanded = open === v.id;
            return (
              <section key={v.id} className="overflow-hidden rounded-[14px] border border-line bg-white">
                <button type="button" onClick={() => setOpen(expanded ? null : v.id)} aria-expanded={expanded} className={`flex min-h-[52px] w-full items-center gap-2.5 px-3.5 text-left ${expanded ? 'border-b border-line' : ''}`}>
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${v.complete ? 'bg-[#DCFCE7] text-[#15803D]' : v.inProgress ? 'bg-tint text-brand' : 'bg-slate-100 text-slate-600'}`}>
                    {v.complete ? <Check className="h-4 w-4" /> : v.id}
                  </span>
                  <span className="min-w-0 flex-1 text-[14px] font-bold">{v.name}</span>
                  <span className={`text-[12.5px] font-semibold ${v.complete ? 'text-[#15803D]' : 'text-slate-600'}`}>{`${v.finished}/${v.total}`}</span>
                  {expanded ? <ChevronUp className="h-[18px] w-[18px] text-slate-400" /> : <ChevronDown className="h-[18px] w-[18px] text-slate-400" />}
                </button>
                {expanded && (
                  <>
                    <ul>
                      {WD_STEPS.filter((d) => d.stage === v.id).map((d, i) => {
                        const row = rows[d.key];
                        return (
                          <li key={d.key} className={`px-3.5 pb-3 pt-2.5 ${i ? 'border-t border-slate-100' : ''} ${row?.status === 'In-Progress' ? 'bg-ice' : ''}`}>
                            <div className="text-[13.5px] font-semibold">{d.step}</div>
                            <div className="text-xs text-slate-600">{t('Bên xử lý')}: <span data-no-i18n>{d.owner}</span></div>
                            <div className="mt-2 flex gap-1.5">
                              {BTN.map((b) => {
                                const on = row?.status === b.status;
                                return (
                                  <button
                                    key={b.status}
                                    type="button"
                                    disabled={!canEdit || Boolean(busy)}
                                    aria-pressed={on}
                                    onClick={() => setStatus(d.key, b.status)}
                                    className={`flex h-11 flex-1 items-center justify-center gap-1 rounded-[10px] border text-[13px] font-semibold ${on ? b.on : 'border-line bg-white text-slate-700'} ${canEdit ? 'disabled:opacity-60' : 'cursor-default'}`}
                                  >
                                    {on && b.status === 'Done' && <Check className="h-4 w-4" />}
                                    {b.label}
                                  </button>
                                );
                              })}
                            </div>
                            {row?.status === 'In-Progress' && (
                              <label className="mt-2 flex h-11 items-center gap-1.5 rounded-[10px] border border-line bg-white px-2.5 text-[13.5px]">
                                <span className="shrink-0 text-slate-600">Chờ ai:</span>
                                <input
                                  key={row.pending_at}
                                  defaultValue={row.pending_at}
                                  list="m-wd-names"
                                  readOnly={!canEdit}
                                  maxLength={200}
                                  onBlur={(e) => canEdit && setPending(d.key, e.target.value)}
                                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                                  placeholder={canEdit ? t('VD: BU HRD') : ''}
                                  className="min-w-0 flex-1 bg-transparent focus:outline-none"
                                />
                              </label>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {canEdit && !v.complete && (
                      <div className="px-3.5 pb-3 pt-2">
                        <button type="button" disabled={Boolean(busy)} onClick={() => doneStage(v.id, v.todo)} className="h-11 w-full rounded-xl border border-[#86EFAC] bg-white text-[14px] font-semibold text-[#15803D] disabled:opacity-60">
                          {`Xong cả giai đoạn ${v.id}`}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </section>
            );
          })}
          <datalist id="m-wd-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
          <p className="px-0.5 text-xs text-slate-600">
            {canEdit ? 'Bấm lại nút đang chọn để bỏ. Các bước có thể chạy song song.' : 'Chỉ TA phụ trách hồ sơ mới sửa được checklist WD.'}
          </p>
        </div>
      )}
    </>
  );
};
