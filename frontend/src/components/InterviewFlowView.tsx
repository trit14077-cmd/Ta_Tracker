// Tab "Interview Flow" (task 16, migrations 0052 + 0054).
//  - Màn đầu: chọn luồng VH hoặc BO.
//  - Trong một luồng: "Quy trình" (sơ đồ swimlane + khung chi tiết bước) và "Interview Matrix" (ma trận của luồng đó).
// Mọi tài khoản xem được; chỉ admin sửa (thêm, sửa, ẩn, xóa, đổi thứ tự bước; thêm/sửa/xóa/dán ma trận từ Google Sheets).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ClipboardPaste, ExternalLink, EyeOff, Link2, Paperclip, Pencil, Lock, Plus, Table2, Trash2, Upload, UserCog, Workflow, X } from 'lucide-react';
import { EmptyState } from './EmptyState.tsx';
import type { UserProfile } from '../services/authService.ts';
import { interviewFlowService, type FlowStepInput } from '../services/interviewFlowService.ts';
import {
  FLOW_LABELS,
  LANE_KEYS,
  LANE_LABELS,
  MATRIX_COLUMNS,
  MATRIX_LABELS,
  METRIC_KEYS,
  METRIC_LABELS,
  PHASE_KEYS,
  type PhaseKey,
  PHASE_LABELS,
  emptyMatrixInput,
  filterMatrix,
  listAssessors,
  nextStepNo,
  parseMatrixPaste,
  planAssessorReplace,
  splitForms,
  type AssessorKey,
  type FlowEdge,
  type FlowStep,
  type MatrixInput,
  type MatrixRow,
} from '../../../shared/interviewFlow.ts';
import { FILE_ACCEPT, countByStep, formatSize, type FlowFile } from '../../../shared/interviewFiles.ts';
import { countLinksByStep, suggestTitle, validateLinkUrl, type FlowLink } from '../../../shared/interviewLinks.ts';
import { flowCounts, layoutFlow, metricText, LANE_COLORS } from '../../../shared/interviewSwimlane.ts';
import { InterviewSwimlane } from './InterviewSwimlane.tsx';

type Tab = 'flow' | 'matrix';
type Notice = { ok: boolean; text: string } | null;
interface FlowData { steps: FlowStep[]; edges: FlowEdge[]; matrix: MatrixRow[]; files: FlowFile[]; links: FlowLink[] }

const btn = 'inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md border disabled:opacity-40';
const btnGhost = `${btn} border-slate-300 text-slate-700 hover:bg-slate-50`;
const btnPrimary = `${btn} border-[#10205E] bg-[#10205E] text-white hover:bg-[#1B2F7A]`;
const input = 'w-full border border-slate-300 rounded-md px-2 py-1 text-xs';

const NoticeBar: React.FC<{ n: Notice }> = ({ n }) =>
  n ? <div className={`text-xs rounded-md px-3 py-2 ${n.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{n.text}</div> : null;

// ------------------------------------------------------------------ Màn chọn luồng
const FLOW_ACCENT: Record<string, string> = { VH: '#1034A6', BO: '#EA6A12' };

const FlowHome: React.FC<{ data: FlowData; onOpen: (flow: string, tab: Tab) => void }> = ({ data, onOpen }) => (
  <div className="max-w-4xl mx-auto space-y-5 py-2">
    <p className="text-sm text-slate-600">Chọn luồng để xem sơ đồ quy trình tuyển dụng và ma trận phỏng vấn.</p>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {Object.entries(FLOW_LABELS).map(([code, label]) => {
        const steps = data.steps.filter((s) => s.flow === code && s.active);
        const nSteps = steps.length;
        const nRows = data.matrix.filter((r) => r.flow === code && r.active).length;
        const accent = FLOW_ACCENT[code] ?? '#475569';
        const phases = ([...PHASE_KEYS, ''] as PhaseKey[])
          .map((k) => ({ k, n: steps.filter((s) => s.phase === k).length }))
          .filter((p) => p.n > 0);
        return (
          <section key={code} className="bg-white border border-slate-200 rounded-lg p-5 hover:border-slate-300 transition-colors">
            <div className="flex items-center gap-3">
              <span className="px-2 py-1 rounded text-xs font-semibold text-white" style={{ background: accent }}>{code}</span>
              <h2 className="text-sm font-semibold text-slate-900">{label}</h2>
            </div>
            <dl className="mt-4 flex gap-8">
              <div><dd className="text-2xl font-semibold text-slate-900 leading-none">{nSteps}</dd><dt className="mt-1 text-xs text-slate-500">Bước</dt></div>
              <div><dd className="text-2xl font-semibold text-slate-900 leading-none">{nRows}</dd><dt className="mt-1 text-xs text-slate-500">Vị trí</dt></div>
            </dl>
            {phases.length > 0 && (
              <div className="mt-4">
                <div className="flex gap-0.5" role="img" aria-label={phases.map((p) => `${PHASE_LABELS[p.k]}: ${p.n}`).join(', ')}>
                  {phases.map((p) => (
                    <div key={p.k || 'none'} title={`${PHASE_LABELS[p.k]}: ${p.n}`} className="h-1.5 first:rounded-l last:rounded-r" style={{ flex: p.n, background: accent }} />
                  ))}
                </div>
                <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                  <span>{PHASE_LABELS[phases[0].k]}</span>
                  <span>{PHASE_LABELS[phases[phases.length - 1].k]}</span>
                </div>
              </div>
            )}
            <div className="mt-5 flex items-center gap-3">
              <button data-tour="flow-open" className={`${btnPrimary} justify-center px-4`} onClick={() => onOpen(code, 'flow')}>Xem sơ đồ</button>
              <button className="text-xs font-medium text-slate-700 hover:text-slate-900 hover:underline" onClick={() => onOpen(code, 'matrix')}>Interview Matrix</button>
            </div>
          </section>
        );
      })}
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-3 border-t border-slate-200 pt-4 gap-4 sm:gap-0 sm:divide-x sm:divide-slate-200">
      <div className="sm:pr-5 flex gap-2.5">
        <Workflow size={16} className="mt-0.5 text-slate-400 shrink-0" />
        <div><h3 className="text-xs font-semibold text-slate-800">Sơ đồ quy trình</h3><p className="mt-1 text-xs text-slate-500 leading-relaxed">Xem các bước theo từng làn. Bấm vào một bước để xem chi tiết.</p></div>
      </div>
      <div className="sm:px-5 flex gap-2.5">
        <Table2 size={16} className="mt-0.5 text-slate-400 shrink-0" />
        <div><h3 className="text-xs font-semibold text-slate-800">Interview Matrix</h3><p className="mt-1 text-xs text-slate-500 leading-relaxed">Bảng các vị trí và vòng phỏng vấn tương ứng.</p></div>
      </div>
      <div className="sm:pl-5 flex gap-2.5">
        <Lock size={16} className="mt-0.5 text-slate-400 shrink-0" />
        <div><h3 className="text-xs font-semibold text-slate-800">Quyền chỉnh sửa</h3><p className="mt-1 text-xs text-slate-500 leading-relaxed">Chỉ Admin được sửa. Các vai trò khác chỉ xem.</p></div>
      </div>
    </div>
  </div>
);

// ------------------------------------------------------------------ Quy trình
const emptyStep = (flow: string, steps: FlowStep[]): FlowStepInput => ({
  flow, step_no: nextStepNo(steps), name: '', short_name: '', owner: '', detail: '', sla: '', forms: '', note: '',
  lane: 'recruitment', phase: '', metric: '', attach_count: 0,
});
const stepInput = (s: FlowStep): FlowStepInput => ({
  flow: s.flow, step_no: s.step_no, name: s.name, short_name: s.short_name, owner: s.owner, detail: s.detail, sla: s.sla, forms: s.forms,
  note: s.note, lane: s.lane, phase: s.phase, metric: s.metric, attach_count: s.attach_count,
});

const StepForm: React.FC<{
  init: FlowStepInput;
  busy: boolean;
  onCancel: () => void;
  onSave: (v: FlowStepInput) => void;
}> = ({ init, busy, onCancel, onSave }) => {
  const [v, setV] = useState<FlowStepInput>(init);
  const set = (k: keyof FlowStepInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setV((s) => ({ ...s, [k]: k === 'step_no' ? Math.max(0, Number(e.target.value) || 0) : e.target.value }));
  const valid = v.name.trim().length > 0 && v.step_no > 0;
  return (
    <div className="border border-blue-200 bg-blue-50/40 rounded-lg p-3 space-y-2">
      <div className="grid grid-cols-1 sm:grid-cols-[80px_1fr_1fr_220px] gap-2">
        <label className="block"><span className="block text-xs text-slate-600 mb-0.5">Bước số *</span>
          <input type="number" min={1} className={input} value={v.step_no} onChange={set('step_no')} /></label>
        <label className="block"><span className="block text-xs text-slate-600 mb-0.5">Tên bước *</span>
          <input className={input} value={v.name} onChange={set('name')} /></label>
        <label className="block"><span className="block text-xs text-slate-600 mb-0.5">Tên ngắn trên sơ đồ</span>
          <input className={input} value={v.short_name} onChange={set('short_name')} /></label>
        <label className="block"><span className="block text-xs text-slate-600 mb-0.5">Người làm</span>
          <input className={input} value={v.owner} onChange={set('owner')} placeholder="TA, HRD, Admin..." /></label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <label className="block"><span className="block text-xs text-slate-600 mb-0.5">Làn trên sơ đồ</span>
          <select className={input} value={v.lane} onChange={set('lane')}>
            {LANE_KEYS.map((k) => <option key={k} value={k}>{LANE_LABELS[k]}</option>)}
          </select></label>
        <label className="block"><span className="block text-xs text-slate-600 mb-0.5">Giai đoạn</span>
          <select className={input} value={v.phase} onChange={set('phase')}>
            <option value="">{PHASE_LABELS['']}</option>
            {PHASE_KEYS.map((k) => <option key={k} value={k}>{PHASE_LABELS[k]}</option>)}
          </select></label>
        <label className="block"><span className="block text-xs text-slate-600 mb-0.5">Số liệu từ ma trận</span>
          <select className={input} value={v.metric} onChange={set('metric')}>
            {METRIC_KEYS.map((k) => <option key={k} value={k}>{METRIC_LABELS[k]}</option>)}
          </select></label>
      </div>
      <label className="block"><span className="block text-xs text-slate-600 mb-0.5">Mô tả công việc</span>
        <textarea rows={4} className={input} value={v.detail} onChange={set('detail')} /></label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label className="block"><span className="block text-xs text-slate-600 mb-0.5">SLA (thời gian)</span>
          <input className={input} value={v.sla} onChange={set('sla')} placeholder="VD: Rank 6 tối đa 4h" /></label>
        <label className="block"><span className="block text-xs text-slate-600 mb-0.5">Biểu mẫu / email (cách nhau bằng dấu ;)</span>
          <input className={input} value={v.forms} onChange={set('forms')} /></label>
      </div>
      <label className="block"><span className="block text-xs text-slate-600 mb-0.5">Ghi chú tracking</span>
        <textarea rows={2} className={input} value={v.note} onChange={set('note')} /></label>
      <div className="flex gap-2 justify-end">
        <button type="button" className={btnGhost} onClick={onCancel}>Hủy</button>
        <button type="button" disabled={!valid || busy} className={btnPrimary} onClick={() => onSave(v)}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
      </div>
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <div className="text-xs font-medium text-slate-500">{label}</div>
    <div className="text-xs text-slate-800">{children}</div>
  </div>
);

const FlowTab: React.FC<{
  flow: string;
  isAdmin: boolean;
  data: FlowData;
  onChanged: () => Promise<void>;
  onOpenMatrix: () => void;
}> = ({ flow, isAdmin, data, onChanged, onOpenMatrix }) => {
  const [selected, setSelected] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const steps = useMemo(() => data.steps.filter((s) => s.flow === flow), [data.steps, flow]);
  const edges = useMemo(() => {
    const ids = new Set(steps.map((s) => s.id));
    return data.edges.filter((e) => ids.has(e.from_id) && ids.has(e.to_id));
  }, [data.edges, steps]);
  const counts = useMemo(() => flowCounts(data.matrix, flow), [data.matrix, flow]);
  const fileCounts = useMemo(() => countByStep(data.files), [data.files]);
  const linkCounts = useMemo(() => countLinksByStep(data.links), [data.links]);
  const layout = useMemo(
    () => layoutFlow(steps.map((s) => ({ ...s, attach_count: (fileCounts.get(s.id) ?? 0) + (linkCounts.get(s.id) ?? 0) })), edges, counts),
    [steps, edges, counts, fileCounts, linkCounts],
  );
  const selFiles = useMemo(() => data.files.filter((f) => f.step_id === selected), [data.files, selected]);
  const selLinks = useMemo(() => data.links.filter((l) => l.step_id === selected), [data.links, selected]);
  const askLink = (stepId: number, cur?: FlowLink) => {
    const raw = window.prompt('Dán link (Google Docs, Sheets, Drive...)', cur?.url ?? '');
    if (raw === null) return;
    const bad = validateLinkUrl(raw);
    if (bad) { setNotice({ ok: false, text: bad }); return; }
    const title = window.prompt('Tên hiển thị', cur?.title ?? suggestTitle(raw))?.trim();
    if (!title) return;
    void run(async () => {
      if (cur) { await interviewFlowService.updateLink(cur.id, title, raw); return 'Đã sửa link.'; }
      await interviewFlowService.addLink(stepId, title, raw);
      return 'Đã thêm link.';
    });
  };
  const fileInput = React.useRef<HTMLInputElement>(null);

  const sel = steps.find((s) => s.id === selected) ?? null;
  const shown = isAdmin ? steps : steps.filter((s) => s.active);
  const hidden = steps.filter((s) => !s.active);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setNotice(null);
    try { setNotice({ ok: true, text: await fn() }); setEditing(null); await onChanged(); }
    catch (e) { setNotice({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };

  const move = (s: FlowStep, dir: -1 | 1) => {
    const i = shown.findIndex((x) => x.id === s.id);
    const other = shown[i + dir];
    if (!other) return;
    void run(async () => {
      // Hai bước trùng số thứ tự thì hoán đổi không đổi được gì: đẩy bước kia lệch một đơn vị theo hướng di chuyển.
      if (s.step_no === other.step_no) await interviewFlowService.updateStep(s.id, { step_no: Math.max(1, s.step_no + dir) });
      else await interviewFlowService.swapSteps(s, other);
      return 'Đã đổi thứ tự.';
    });
  };

  const toggleActive = (s: FlowStep) =>
    void run(async () => { await interviewFlowService.updateStep(s.id, { active: !s.active }); return s.active ? 'Đã ẩn bước.' : 'Đã hiện lại bước.'; });

  const remove = (s: FlowStep) => {
    if (!window.confirm(`Xóa hẳn bước ${s.step_no}. ${s.name}? (Muốn giữ lại thì dùng nút Ẩn.)`)) return;
    void run(async () => { await interviewFlowService.removeStep(s.id); setSelected(null); return 'Đã xóa bước.'; });
  };

  const forms = sel ? splitForms(sel.forms) : [];
  const metric = sel ? metricText(sel.metric, counts) : '';
  const hasContent = !!sel && !!(sel.detail || sel.sla || forms.length || sel.note);
  const idx = sel ? shown.findIndex((x) => x.id === sel.id) : -1;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-600">
          Bấm vào một bước trên sơ đồ để xem người làm, SLA, biểu mẫu. Thời gian (SLA) tính từ lúc bắt đầu bước tương ứng.
        </p>
        {isAdmin && editing === null && (
          <button data-tour="flow-add" className={btnPrimary} onClick={() => setEditing('new')}><Plus className="w-3.5 h-3.5" /> Thêm bước</button>
        )}
      </div>
      <NoticeBar n={notice} />
      {editing === 'new' && (
        <StepForm init={emptyStep(flow, steps)} busy={busy} onCancel={() => setEditing(null)}
          onSave={(v) => void run(async () => { await interviewFlowService.addStep(v); return 'Đã thêm bước.'; })} />
      )}
      {typeof editing === 'number' && sel && editing === sel.id && (
        <StepForm init={stepInput(sel)} busy={busy} onCancel={() => setEditing(null)}
          onSave={(v) => void run(async () => { await interviewFlowService.updateStep(sel.id, v); return 'Đã lưu bước.'; })} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-3 items-start">
        <div className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm p-2 overflow-x-auto">
          {layout.nodes.length === 0
            ? <div className="text-xs text-slate-500 p-4">Luồng này chưa có bước nào.</div>
            : <InterviewSwimlane layout={layout} selectedId={selected} onSelect={setSelected} />}
        </div>

        <aside data-tour="flow-aside" className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm p-3 space-y-3 lg:sticky lg:top-2">
          {!sel ? (
            <div className="text-xs text-slate-500">Chọn một bước trên sơ đồ để xem chi tiết.</div>
          ) : (
            <>
              <div className="flex items-start gap-2">
                <div className="shrink-0 w-7 h-7 rounded-full text-white text-xs font-semibold flex items-center justify-center" style={{ background: LANE_COLORS[sel.lane] }}>{sel.step_no}</div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-800">{sel.name}</div>
                  {!sel.active && <div className="text-xs text-slate-500">(đang ẩn)</div>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Làn">{LANE_LABELS[sel.lane]}</Field>
                <Field label="Giai đoạn">{PHASE_LABELS[sel.phase]}</Field>
                <Field label="Người làm">{sel.owner || '-'}</Field>
              </div>
              {metric && (
                <div className="flex items-center justify-between gap-2 text-xs bg-blue-50 border border-blue-200 rounded px-2 py-1.5">
                  <span className="text-blue-800 font-medium">{metric}</span>
                  <button className="inline-flex items-center gap-1 text-blue-700 hover:underline" onClick={onOpenMatrix}>Interview Matrix <ArrowRight className="w-3 h-3" /></button>
                </div>
              )}
              {sel.sla && <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">SLA: {sel.sla}</div>}
              {sel.detail && <p className="text-xs text-slate-700 whitespace-pre-line">{sel.detail}</p>}
              {forms.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {forms.map((f) => <span key={f} className="text-xs px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50 text-blue-800">{f}</span>)}
                </div>
              )}
              {sel.note && <p className="text-xs text-slate-500 whitespace-pre-line">Tracking: {sel.note}</p>}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-medium text-slate-500">File đính kèm</div>
                  {isAdmin && (
                    <>
                      <input ref={fileInput} type="file" multiple accept={FILE_ACCEPT} className="hidden"
                        onChange={(e) => {
                          const list = Array.from(e.target.files ?? []);
                          e.target.value = '';
                          if (list.length === 0) return;
                          void run(async () => {
                            for (const f of list) await interviewFlowService.uploadFile(sel.id, f);
                            return list.length === 1 ? 'Đã tải file lên.' : `Đã tải ${list.length} file lên.`;
                          });
                        }} />
                      <button className={btnGhost} disabled={busy} onClick={() => fileInput.current?.click()}><Upload className="w-3.5 h-3.5" /> Tải file lên</button>
                    </>
                  )}
                </div>
                {selFiles.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">Chưa có file đính kèm.</p>
                ) : (
                  <ul className="space-y-1">
                    {selFiles.map((f) => (
                      <li key={f.id} className="flex items-center gap-2 text-xs border border-slate-200 rounded-md px-2 py-1.5">
                        <Paperclip className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                        <button className="min-w-0 flex-1 text-left text-blue-700 hover:underline truncate" title={f.name}
                          onClick={() => void interviewFlowService.fileUrl(f).then((u) => window.open(u, '_blank', 'noopener'))
                            .catch((e: Error) => setNotice({ ok: false, text: e.message }))}>{f.name}</button>
                        <span className="shrink-0 text-xs text-slate-500">{formatSize(f.size)}</span>
                        {isAdmin && (
                          <>
                            <button title="Đổi tên" disabled={busy} className="p-1 text-slate-600 hover:text-blue-700"
                              onClick={() => {
                                const n = window.prompt('Tên file mới', f.name)?.trim();
                                if (n && n !== f.name) void run(async () => { await interviewFlowService.renameFile(f.id, n); return 'Đã đổi tên file.'; });
                              }}><Pencil className="w-3.5 h-3.5" /></button>
                            <button title="Xóa" disabled={busy} className="p-1 text-slate-600 hover:text-red-700"
                              onClick={() => {
                                if (!window.confirm(`Xóa file ${f.name}?`)) return;
                                void run(async () => { await interviewFlowService.removeFile(f); return 'Đã xóa file.'; });
                              }}><Trash2 className="w-3.5 h-3.5" /></button>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-medium text-slate-500">Link tài liệu</div>
                  {isAdmin && (
                    <button className={btnGhost} disabled={busy} onClick={() => askLink(sel.id)}><Link2 className="w-3.5 h-3.5" /> Thêm link</button>
                  )}
                </div>
                {selLinks.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">Chưa có link tài liệu.</p>
                ) : (
                  <ul className="space-y-1">
                    {selLinks.map((l) => (
                      <li key={l.id} className="flex items-center gap-2 text-xs border border-slate-200 rounded-md px-2 py-1.5">
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                        <a className="min-w-0 flex-1 text-blue-700 hover:underline truncate" href={l.url} target="_blank" rel="noopener noreferrer" title={l.url}>{l.title}</a>
                        {isAdmin && (
                          <>
                            <button title="Sửa link" disabled={busy} className="p-1 text-slate-600 hover:text-blue-700"
                              onClick={() => askLink(sel.id, l)}><Pencil className="w-3.5 h-3.5" /></button>
                            <button title="Xóa" disabled={busy} className="p-1 text-slate-600 hover:text-red-700"
                              onClick={() => {
                                if (!window.confirm(`Xóa link ${l.title}?`)) return;
                                void run(async () => { await interviewFlowService.removeLink(l.id); return 'Đã xóa link.'; });
                              }}><Trash2 className="w-3.5 h-3.5" /></button>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {!hasContent && <p className="text-xs text-slate-500 italic">Chưa có nội dung chi tiết cho bước này.</p>}
              {isAdmin && (
                <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-100">
                  <button title="Lên" disabled={busy || idx <= 0} className={btnGhost} onClick={() => move(sel, -1)}><ArrowUp className="w-3.5 h-3.5" /></button>
                  <button title="Xuống" disabled={busy || idx < 0 || idx === shown.length - 1} className={btnGhost} onClick={() => move(sel, 1)}><ArrowDown className="w-3.5 h-3.5" /></button>
                  <button title="Sửa" disabled={busy} className={btnGhost} onClick={() => setEditing(sel.id)}><Pencil className="w-3.5 h-3.5" /></button>
                  <button title={sel.active ? 'Ẩn bước' : 'Hiện lại'} disabled={busy} className={btnGhost} onClick={() => toggleActive(sel)}><EyeOff className="w-3.5 h-3.5" /></button>
                  <button title="Xóa" disabled={busy} className={`${btn} border-red-300 text-red-700 hover:bg-red-50`} onClick={() => remove(sel)}><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              )}
            </>
          )}
          {isAdmin && hidden.length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-1">
              <div className="text-xs font-medium text-slate-500">Bước đang ẩn</div>
              {hidden.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2 text-xs">
                  <button className="text-left text-slate-700 hover:underline" onClick={() => setSelected(s.id)}>{s.step_no}. {s.name}</button>
                  <button className={btnGhost} disabled={busy} onClick={() => toggleActive(s)}>Hiện lại</button>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};


// ------------------------------------------------------------------ Ma trận
const MatrixForm: React.FC<{
  init: MatrixInput;
  title: string;
  busy: boolean;
  onCancel: () => void;
  onSave: (v: MatrixInput) => void;
}> = ({ init, title, busy, onCancel, onSave }) => {
  const [v, setV] = useState<MatrixInput>(init);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white rounded-lg shadow-xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-800">{title}</div>
          <button className="text-slate-500 hover:text-slate-800" onClick={onCancel} aria-label="Đóng"><X className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {MATRIX_COLUMNS.map((k) => (
            <label key={k} className="block">
              <span className="block text-xs text-slate-600 mb-0.5">{MATRIX_LABELS[k]}{k === 'position' ? ' *' : ''}</span>
              {k === 'flow' ? (
                <select className={input} value={v.flow} onChange={(e) => setV((s) => ({ ...s, flow: e.target.value }))}>
                  {Object.entries(FLOW_LABELS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
              ) : (
                <input className={input} value={v[k]} onChange={(e) => setV((s) => ({ ...s, [k]: e.target.value }))} />
              )}
            </label>
          ))}
        </div>
        <div className="flex gap-2 justify-end">
          <button className={btnGhost} onClick={onCancel}>Hủy</button>
          <button className={btnPrimary} disabled={busy || !v.position.trim()} onClick={() => onSave(v)}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
        </div>
      </div>
    </div>
  );
};

const ImportPanel: React.FC<{ hasData: boolean; onDone: (msg: string) => void; onCancel: () => void }> = ({ hasData, onDone, onCancel }) => {
  const [text, setText] = useState('');
  const [replace, setReplace] = useState(hasData);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const parsed = useMemo(() => parseMatrixPaste(text), [text]);

  const submit = async () => {
    if (replace && hasData && !window.confirm(`Xóa toàn bộ ma trận hiện tại và nạp lại ${parsed.rows.length} dòng?`)) return;
    setBusy(true);
    setErr('');
    try {
      const n = await interviewFlowService.importMatrix(parsed.rows, replace);
      onDone(`Đã nạp ${n} dòng ma trận${replace ? ' (thay toàn bộ)' : ''}.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border border-blue-200 bg-blue-50/40 rounded-lg p-3 space-y-2">
      <div className="text-xs font-semibold text-slate-700">Dán ma trận từ Google Sheets</div>
      <p className="text-xs text-slate-600">
        Trong sheet <b>Interview_Matrix</b>, chọn vùng A:O (có thể kèm dòng tiêu đề), nhấn Ctrl+C rồi dán vào ô dưới. Thứ tự cột:
        {' '}{MATRIX_COLUMNS.map((k) => MATRIX_LABELS[k]).join(', ')}.
      </p>
      <textarea rows={6} className={`${input} font-mono`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Dán vào đây..." />
      {text.trim() && (
        <div className="text-xs text-slate-700">
          Đọc được <b>{parsed.rows.length}</b> dòng.
          {parsed.skipped.length > 0 && (
            <span className="text-amber-700"> Bỏ {parsed.skipped.length} dòng ({parsed.skipped.slice(0, 5).map((s) => `dòng ${s.line}: ${s.reason}`).join('; ')}{parsed.skipped.length > 5 ? '...' : ''}).</span>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="inline-flex items-center gap-1"><input type="radio" checked={replace} onChange={() => setReplace(true)} /> Thay toàn bộ ma trận</label>
        <label className="inline-flex items-center gap-1"><input type="radio" checked={!replace} onChange={() => setReplace(false)} /> Thêm vào cuối</label>
      </div>
      {err && <div className="text-xs text-red-700">{err}</div>}
      <div className="flex gap-2 justify-end">
        <button className={btnGhost} onClick={onCancel}>Hủy</button>
        <button className={btnPrimary} disabled={busy || parsed.rows.length === 0} onClick={() => void submit()}>{busy ? 'Đang nạp...' : 'Nạp dữ liệu'}</button>
      </div>
    </div>
  );
};

// Người đánh giá nghỉ / đổi người: thay tên ở mọi ô R2, R3, R4 (cả hai luồng) một lần.
const ROUND_OF: Record<AssessorKey, string> = { r2_assessor: 'R2', r3_assessor: 'R3', r4_assessor: 'R4' };

const ReplaceAssessorPanel: React.FC<{ allRows: MatrixRow[]; onDone: (msg: string) => void; onCancel: () => void }> = ({ allRows, onDone, onCancel }) => {
  const people = useMemo(() => listAssessors(allRows), [allRows]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const plan = useMemo(() => planAssessorReplace(allRows, from, to), [allRows, from, to]);
  // Cho phép đổi chỉ hoa thường (sửa chính tả); chỉ chặn khi tên mới y hệt tên cũ.
  const same = Boolean(plan.to) && plan.to === plan.from;
  const canSubmit = !busy && plan.cells > 0 && Boolean(plan.to) && !same;

  const submit = async () => {
    if (!window.confirm(`Đổi "${plan.from}" thành "${plan.to}" ở ${plan.cells} ô (${plan.rows.length} dòng)?`)) return;
    setBusy(true);
    setErr('');
    try {
      const n = await interviewFlowService.replaceAssessor(plan);
      onDone(`Đã đổi ${n} ô từ "${plan.from}" sang "${plan.to}".`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border border-blue-200 bg-blue-50/40 rounded-lg p-3 space-y-2">
      <div className="text-xs font-semibold text-slate-700">Đổi người đánh giá</div>
      <p className="text-xs text-slate-600">
        Đổi ở mọi ô R2, R3, R4 có đúng tên này, ở cả hai luồng VH và BO. Ô ghi nhiều tên cùng lúc không đổi, sửa tay bằng nút bút chì.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label className="block">
          <span className="block text-xs text-slate-600 mb-0.5">Người cần thay</span>
          <select className={input} value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="">Chọn người...</option>
            {people.map((p) => <option key={p.name} value={p.name}>{`${p.name} (${p.count} ô)`}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="block text-xs text-slate-600 mb-0.5">Người mới</span>
          <input className={input} value={to} onChange={(e) => setTo(e.target.value)} placeholder="Họ tên người thay thế" />
        </label>
      </div>
      {same && <div className="text-xs text-red-700">Tên mới trùng tên cũ.</div>}
      {plan.rows.length > 0 && (
        <div className="max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-md">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 sticky top-0">
              <tr>
                <th className="px-2 py-1 text-left font-medium text-slate-600">Flow</th>
                <th className="px-2 py-1 text-left font-medium text-slate-600">Unit</th>
                <th className="px-2 py-1 text-left font-medium text-slate-600">Vị trí</th>
                <th className="px-2 py-1 text-left font-medium text-slate-600">Vòng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {plan.rows.map(({ row, keys }) => (
                <tr key={row.id}>
                  <td className="px-2 py-1">{row.flow}</td>
                  <td className="px-2 py-1">{row.unit}</td>
                  <td className="px-2 py-1">{row.position}</td>
                  <td className="px-2 py-1">{keys.map((k) => ROUND_OF[k]).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {err && <div className="text-xs text-red-700">{err}</div>}
      <div className="flex gap-2 justify-end">
        <button className={btnGhost} onClick={onCancel}>Hủy</button>
        <button className={btnPrimary} disabled={!canSubmit} onClick={() => void submit()}>
          {busy ? 'Đang đổi...' : plan.cells > 0 ? `Đổi ${plan.cells} ô` : 'Đổi'}
        </button>
      </div>
    </div>
  );
};

const Round: React.FC<{ role: string; who?: string }> = ({ role, who }) =>
  role || who ? <div><span className="font-medium">{role || '?'}</span>{who ? <span className="text-slate-600">: {who}</span> : null}</div> : <span className="text-slate-300">-</span>;

const MatrixTab: React.FC<{
  flow: string;
  isAdmin: boolean;
  allRows: MatrixRow[];
  onChanged: () => Promise<void>;
  onOpenDiagram: () => void;
}> = ({ flow, isAdmin, allRows, onChanged, onOpenDiagram }) => {
  const rows = useMemo(() => allRows.filter((r) => r.flow === flow), [allRows, flow]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [filter, setFilter] = useState({ flow, region: '', dept: '', q: '' });
  const [form, setForm] = useState<{ id: number | null; init: MatrixInput } | null>(null);
  const [importing, setImporting] = useState(false);
  const [replacing, setReplacing] = useState(false);

  const regions = useMemo(() => [...new Set(rows.map((r) => r.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')), [rows]);
  const depts = useMemo(() => [...new Set(rows.map((r) => r.dept).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')), [rows]);
  const list = useMemo(() => filterMatrix(rows, filter), [rows, filter]);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setNotice(null);
    try { setNotice({ ok: true, text: await fn() }); setForm(null); await onChanged(); }
    catch (e) { setNotice({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };

  const th = 'px-2 py-1.5 text-left font-medium text-slate-600 whitespace-nowrap';
  const td = 'px-2 py-1.5 align-top';
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${input} max-w-[220px]`} placeholder="Tìm vị trí, unit, người đánh giá..." value={filter.q}
          onChange={(e) => setFilter((f) => ({ ...f, q: e.target.value }))} />
        <select className={`${input} max-w-[150px]`} value={filter.region} onChange={(e) => setFilter((f) => ({ ...f, region: e.target.value }))}>
          <option value="">Mọi vùng</option>
          {regions.map((r) => <option key={r}>{r}</option>)}
        </select>
        <select className={`${input} max-w-[170px]`} value={filter.dept} onChange={(e) => setFilter((f) => ({ ...f, dept: e.target.value }))}>
          <option value="">Mọi Dept</option>
          {depts.map((d) => <option key={d}>{d}</option>)}
        </select>
        <span className="text-xs text-slate-500">{`${list.length}/${rows.length} dòng`}</span>
        <button className={btnGhost} onClick={onOpenDiagram}>Sơ đồ <ArrowRight className="w-3.5 h-3.5" /></button>
        {isAdmin && (
          <div className="ml-auto flex gap-2">
            <button className={btnGhost} disabled={allRows.length === 0}
              onClick={() => { setImporting(false); setReplacing((v) => !v); }}><UserCog className="w-3.5 h-3.5" /> Đổi người đánh giá</button>
            <button className={btnGhost} onClick={() => { setReplacing(false); setImporting((v) => !v); }}><ClipboardPaste className="w-3.5 h-3.5" /> Dán từ Sheets</button>
            <button className={btnPrimary} onClick={() => setForm({ id: null, init: { ...emptyMatrixInput(), flow } })}><Plus className="w-3.5 h-3.5" /> Thêm dòng</button>
          </div>
        )}
      </div>
      <NoticeBar n={notice} />
      {importing && isAdmin && (
        <ImportPanel hasData={allRows.length > 0} onCancel={() => setImporting(false)}
          onDone={(msg) => { setImporting(false); setNotice({ ok: true, text: msg }); void onChanged(); }} />
      )}
      {replacing && isAdmin && (
        <ReplaceAssessorPanel allRows={allRows} onCancel={() => setReplacing(false)}
          onDone={(msg) => { setReplacing(false); setNotice({ ok: true, text: msg }); void onChanged(); }} />
      )}
      {rows.length === 0 ? (
        <div className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm">
          <EmptyState
            kind={isAdmin ? 'empty' : 'no_access'}
            icon={Workflow}
            title="Chưa có dữ liệu ma trận."
            hint={isAdmin ? undefined : 'Liên hệ admin để nạp dữ liệu.'}
            actions={isAdmin && !importing ? [{ label: 'Dán từ Sheets', icon: ClipboardPaste, onClick: () => { setReplacing(false); setImporting(true); } }] : []}
          />
        </div>
      ) : (
        <div className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm overflow-x-auto">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className={th}>Flow</th><th className={th}>Dept</th><th className={th}>Vùng</th><th className={th}>Unit</th>
                <th className={th}>Vị trí</th><th className={th}>PIC</th><th className={th}>Rank</th>
                <th className={th}>R1</th><th className={th}>R2</th><th className={th}>Test</th><th className={th}>R3</th><th className={th}>R4</th>
                {isAdmin && <th className={th} />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((r) => (
                <tr key={r.id} className={r.active ? '' : 'opacity-50'}>
                  <td className={td}>{r.flow}</td><td className={td}>{r.dept}</td><td className={td}>{r.region}</td><td className={td}>{r.unit}</td>
                  <td className={`${td} min-w-[180px]`}>{r.position}</td><td className={td}>{r.pic}</td><td className={td}>{r.rank}</td>
                  <td className={td}>{r.r1_role}</td>
                  <td className={`${td} min-w-[150px]`}><Round role={r.r2_role} who={r.r2_assessor} /></td>
                  <td className={td}>{r.test}</td>
                  <td className={`${td} min-w-[150px]`}><Round role={r.r3_role} who={r.r3_assessor} /></td>
                  <td className={`${td} min-w-[150px]`}><Round role={r.r4_role} who={r.r4_assessor} /></td>
                  {isAdmin && (
                    <td className={`${td} whitespace-nowrap`}>
                      <button title="Sửa" className="p-1 text-slate-600 hover:text-blue-700"
                        onClick={() => setForm({ id: r.id, init: Object.fromEntries(MATRIX_COLUMNS.map((k) => [k, r[k]])) as MatrixInput })}>
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button title="Xóa" className="p-1 text-slate-600 hover:text-red-700"
                        onClick={() => {
                          if (!window.confirm(`Xóa dòng "${r.position}" (${r.unit})?`)) return;
                          void run(async () => { await interviewFlowService.removeMatrix(r.id); return 'Đã xóa dòng.'; });
                        }}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {form && (
        <MatrixForm init={form.init} busy={busy} title={form.id === null ? 'Thêm dòng ma trận' : 'Sửa dòng ma trận'}
          onCancel={() => setForm(null)}
          onSave={(v) => void run(async () => {
            if (form.id === null) await interviewFlowService.addMatrix(v);
            else await interviewFlowService.updateMatrix(form.id, v);
            return 'Đã lưu.';
          })} />
      )}
    </div>
  );
};

// ------------------------------------------------------------------ Màn hình
export const InterviewFlowView: React.FC<{ user: UserProfile }> = ({ user }) => {
  const [flow, setFlow] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('flow');
  const [data, setData] = useState<FlowData>({ steps: [], edges: [], matrix: [], files: [], links: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const isAdmin = user.role === 'admin';

  const reload = useCallback(async () => {
    try {
      const [steps, edges, matrix, files, links] = await Promise.all([
        interviewFlowService.listSteps(), interviewFlowService.listEdges(), interviewFlowService.listMatrix(), interviewFlowService.listFiles(),
        interviewFlowService.listLinks(),
      ]);
      setData({ steps, edges, matrix, files, links });
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  if (loading) return <div className="text-xs text-slate-500 p-4">Đang tải...</div>;
  if (error && data.steps.length === 0) return <div className="text-xs text-red-700 p-4">{error}</div>;
  if (flow === null) {
    return <FlowHome data={data} onOpen={(f, t) => { setFlow(f); setTab(t); }} />;
  }

  const tabBtn = (id: Tab, label: string) => (
    <button
      onClick={() => setTab(id)}
      className={`px-3 py-1.5 text-xs rounded-md border ${tab === id ? 'bg-[#10205E] border-[#10205E] text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
    >
      {label}
    </button>
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button className={btnGhost} onClick={() => setFlow(null)}><ArrowLeft className="w-3.5 h-3.5" /> Chọn luồng khác</button>
        <span className="text-sm font-semibold text-slate-800">{FLOW_LABELS[flow] ?? flow}</span>
        <div className="flex gap-2 ml-auto">{tabBtn('flow', 'Quy trình')}{tabBtn('matrix', 'Interview Matrix')}</div>
      </div>
      {error && <div className="text-xs text-red-700">{error}</div>}
      {tab === 'flow'
        ? <FlowTab flow={flow} isAdmin={isAdmin} data={data} onChanged={reload} onOpenMatrix={() => setTab('matrix')} />
        : <MatrixTab flow={flow} isAdmin={isAdmin} allRows={data.matrix} onChanged={reload} onOpenDiagram={() => setTab('flow')} />}
    </div>
  );
};
