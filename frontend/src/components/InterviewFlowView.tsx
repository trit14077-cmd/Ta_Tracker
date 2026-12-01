// Tab "Interview Flow" (task 16, migration 0052).
//  - "Quy trình": MỘT luồng tuyển dụng chung (19 bước từ PDF quy trình): người làm, SLA, biểu mẫu, ghi chú tracking.
//  - "Ma trận phỏng vấn": mỗi vị trí / unit ai phỏng vấn ở R1..R4 và bài test (sheet Interview_Matrix).
// Mọi tài khoản xem được; chỉ admin sửa (thêm, sửa, xóa, đổi thứ tự bước; thêm/sửa/xóa/dán ma trận từ Google Sheets).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ClipboardPaste, EyeOff, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { interviewFlowService, type FlowStepInput } from '../services/interviewFlowService.ts';
import {
  FLOW_LABELS,
  MATRIX_COLUMNS,
  MATRIX_LABELS,
  emptyMatrixInput,
  filterMatrix,
  nextStepNo,
  parseMatrixPaste,
  splitForms,
  type FlowStep,
  type MatrixInput,
  type MatrixRow,
} from '../../../shared/interviewFlow.ts';

type Tab = 'flow' | 'matrix';
type Notice = { ok: boolean; text: string } | null;

const btn = 'inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md border disabled:opacity-40';
const btnGhost = `${btn} border-slate-300 text-slate-700 hover:bg-slate-50`;
const btnPrimary = `${btn} border-blue-600 bg-blue-600 text-white hover:bg-blue-700`;
const input = 'w-full border border-slate-300 rounded-md px-2 py-1 text-xs';

const NoticeBar: React.FC<{ n: Notice }> = ({ n }) =>
  n ? <div className={`text-xs rounded-md px-3 py-2 ${n.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{n.text}</div> : null;

// ------------------------------------------------------------------ Quy trình
const emptyStep = (steps: FlowStep[]): FlowStepInput => ({ step_no: nextStepNo(steps), name: '', owner: '', detail: '', sla: '', forms: '', note: '' });

const StepForm: React.FC<{
  init: FlowStepInput;
  busy: boolean;
  onCancel: () => void;
  onSave: (v: FlowStepInput) => void;
}> = ({ init, busy, onCancel, onSave }) => {
  const [v, setV] = useState<FlowStepInput>(init);
  const set = (k: keyof FlowStepInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setV((s) => ({ ...s, [k]: k === 'step_no' ? Number(e.target.value) || 0 : e.target.value }));
  const valid = v.name.trim().length > 0 && v.step_no > 0;
  return (
    <div className="border border-blue-200 bg-blue-50/40 rounded-lg p-3 space-y-2">
      <div className="grid grid-cols-1 sm:grid-cols-[80px_1fr_220px] gap-2">
        <label className="block"><span className="block text-[11px] text-slate-600 mb-0.5">Bước số *</span>
          <input type="number" min={1} className={input} value={v.step_no} onChange={set('step_no')} /></label>
        <label className="block"><span className="block text-[11px] text-slate-600 mb-0.5">Tên bước *</span>
          <input className={input} value={v.name} onChange={set('name')} /></label>
        <label className="block"><span className="block text-[11px] text-slate-600 mb-0.5">Người làm</span>
          <input className={input} value={v.owner} onChange={set('owner')} placeholder="TA, HRD, Admin..." /></label>
      </div>
      <label className="block"><span className="block text-[11px] text-slate-600 mb-0.5">Mô tả công việc</span>
        <textarea rows={4} className={input} value={v.detail} onChange={set('detail')} /></label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label className="block"><span className="block text-[11px] text-slate-600 mb-0.5">SLA (thời gian)</span>
          <input className={input} value={v.sla} onChange={set('sla')} placeholder="VD: Rank 6 tối đa 4h" /></label>
        <label className="block"><span className="block text-[11px] text-slate-600 mb-0.5">Biểu mẫu / email (cách nhau bằng dấu ;)</span>
          <input className={input} value={v.forms} onChange={set('forms')} /></label>
      </div>
      <label className="block"><span className="block text-[11px] text-slate-600 mb-0.5">Ghi chú tracking</span>
        <textarea rows={2} className={input} value={v.note} onChange={set('note')} /></label>
      <div className="flex gap-2 justify-end">
        <button type="button" className={btnGhost} onClick={onCancel}>Hủy</button>
        <button type="button" disabled={!valid || busy} className={btnPrimary} onClick={() => onSave(v)}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
      </div>
    </div>
  );
};

const FlowTab: React.FC<{ isAdmin: boolean }> = ({ isAdmin }) => {
  const [steps, setSteps] = useState<FlowStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [editing, setEditing] = useState<number | 'new' | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try { setSteps(await interviewFlowService.listSteps()); }
    catch (e) { setNotice({ ok: false, text: (e as Error).message }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setNotice(null);
    try { setNotice({ ok: true, text: await fn() }); setEditing(null); await reload(); }
    catch (e) { setNotice({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };

  const shown = isAdmin ? steps : steps.filter((s) => s.active);
  const move = (i: number, dir: -1 | 1) => {
    const a = shown[i], b = shown[i + dir];
    if (!a || !b) return;
    void run(async () => {
      // Hai bước trùng số thứ tự thì hoán đổi không đổi được gì: đẩy bước kia lệch một đơn vị theo hướng di chuyển.
      if (a.step_no === b.step_no) await interviewFlowService.updateStep(a.id, { step_no: Math.max(1, a.step_no + dir) });
      else await interviewFlowService.swapSteps(a, b);
      return 'Đã đổi thứ tự.';
    });
  };

  if (loading) return <div className="text-xs text-slate-500 p-4">Đang tải...</div>;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-600">
          Một luồng chung cho Vận hành và HO/BO ({shown.length} bước). Thời gian (SLA) tính từ lúc bắt đầu bước tương ứng.
        </p>
        {isAdmin && editing === null && (
          <button className={btnPrimary} onClick={() => setEditing('new')}><Plus className="w-3.5 h-3.5" /> Thêm bước</button>
        )}
      </div>
      <NoticeBar n={notice} />
      {editing === 'new' && (
        <StepForm init={emptyStep(steps)} busy={busy} onCancel={() => setEditing(null)}
          onSave={(v) => void run(async () => { await interviewFlowService.addStep(v); return 'Đã thêm bước.'; })} />
      )}
      <ol className="space-y-2">
        {shown.map((s, i) => (
          <li key={s.id} className={`bg-white border rounded-lg p-3 ${s.active ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-60'}`}>
            {editing === s.id ? (
              <StepForm init={{ step_no: s.step_no, name: s.name, owner: s.owner, detail: s.detail, sla: s.sla, forms: s.forms, note: s.note }}
                busy={busy} onCancel={() => setEditing(null)}
                onSave={(v) => void run(async () => { await interviewFlowService.updateStep(s.id, v); return 'Đã lưu bước.'; })} />
            ) : (
              <div className="flex gap-3">
                <div className="shrink-0 w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-semibold flex items-center justify-center">{s.step_no}</div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-800">{s.name}</span>
                    {s.owner && <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">{s.owner}</span>}
                    {!s.active && <span className="text-[11px] text-slate-500">(đang ẩn)</span>}
                  </div>
                  {s.sla && <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 inline-block">SLA: {s.sla}</div>}
                  {s.detail && <p className="text-xs text-slate-700 whitespace-pre-line">{s.detail}</p>}
                  {s.forms && (
                    <div className="flex flex-wrap gap-1">
                      {splitForms(s.forms).map((f) => <span key={f} className="text-[11px] px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50 text-blue-800">{f}</span>)}
                    </div>
                  )}
                  {s.note && <p className="text-[11px] text-slate-500 whitespace-pre-line">Tracking: {s.note}</p>}
                </div>
                {isAdmin && (
                  <div className="shrink-0 flex flex-col sm:flex-row gap-1 items-start">
                    <button title="Lên" disabled={busy || i === 0} className={btnGhost} onClick={() => move(i, -1)}><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button title="Xuống" disabled={busy || i === shown.length - 1} className={btnGhost} onClick={() => move(i, 1)}><ArrowDown className="w-3.5 h-3.5" /></button>
                    <button title="Sửa" disabled={busy} className={btnGhost} onClick={() => setEditing(s.id)}><Pencil className="w-3.5 h-3.5" /></button>
                    <button title={s.active ? 'Ẩn bước' : 'Hiện lại'} disabled={busy} className={btnGhost}
                      onClick={() => void run(async () => { await interviewFlowService.updateStep(s.id, { active: !s.active }); return s.active ? 'Đã ẩn bước.' : 'Đã hiện lại bước.'; })}>
                      <EyeOff className="w-3.5 h-3.5" />
                    </button>
                    <button title="Xóa" disabled={busy} className={`${btn} border-red-300 text-red-700 hover:bg-red-50`}
                      onClick={() => {
                        if (!window.confirm(`Xóa hẳn bước ${s.step_no}. ${s.name}? (Muốn giữ lại thì dùng nút Ẩn.)`)) return;
                        void run(async () => { await interviewFlowService.removeStep(s.id); return 'Đã xóa bước.'; });
                      }}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>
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
              <span className="block text-[11px] text-slate-600 mb-0.5">{MATRIX_LABELS[k]}{k === 'position' ? ' *' : ''}</span>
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
      <p className="text-[11px] text-slate-600">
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

const Round: React.FC<{ role: string; who?: string }> = ({ role, who }) =>
  role || who ? <div><span className="font-medium">{role || '?'}</span>{who ? <span className="text-slate-600">: {who}</span> : null}</div> : <span className="text-slate-300">-</span>;

const MatrixTab: React.FC<{ isAdmin: boolean }> = ({ isAdmin }) => {
  const [rows, setRows] = useState<MatrixRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [filter, setFilter] = useState({ flow: '', region: '', dept: '', q: '' });
  const [form, setForm] = useState<{ id: number | null; init: MatrixInput } | null>(null);
  const [importing, setImporting] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try { setRows(await interviewFlowService.listMatrix()); }
    catch (e) { setNotice({ ok: false, text: (e as Error).message }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const regions = useMemo(() => [...new Set(rows.map((r) => r.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')), [rows]);
  const depts = useMemo(() => [...new Set(rows.map((r) => r.dept).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')), [rows]);
  const list = useMemo(() => filterMatrix(rows, filter), [rows, filter]);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setNotice(null);
    try { setNotice({ ok: true, text: await fn() }); setForm(null); await reload(); }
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
        <select className={`${input} max-w-[150px]`} value={filter.flow} onChange={(e) => setFilter((f) => ({ ...f, flow: e.target.value }))}>
          <option value="">Mọi flow</option>
          {Object.entries(FLOW_LABELS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
        <select className={`${input} max-w-[150px]`} value={filter.region} onChange={(e) => setFilter((f) => ({ ...f, region: e.target.value }))}>
          <option value="">Mọi vùng</option>
          {regions.map((r) => <option key={r}>{r}</option>)}
        </select>
        <select className={`${input} max-w-[170px]`} value={filter.dept} onChange={(e) => setFilter((f) => ({ ...f, dept: e.target.value }))}>
          <option value="">Mọi Dept</option>
          {depts.map((d) => <option key={d}>{d}</option>)}
        </select>
        <span className="text-xs text-slate-500">{list.length}/{rows.length} dòng</span>
        {isAdmin && (
          <div className="ml-auto flex gap-2">
            <button className={btnGhost} onClick={() => setImporting((v) => !v)}><ClipboardPaste className="w-3.5 h-3.5" /> Dán từ Sheets</button>
            <button className={btnPrimary} onClick={() => setForm({ id: null, init: emptyMatrixInput() })}><Plus className="w-3.5 h-3.5" /> Thêm dòng</button>
          </div>
        )}
      </div>
      <NoticeBar n={notice} />
      {importing && isAdmin && (
        <ImportPanel hasData={rows.length > 0} onCancel={() => setImporting(false)}
          onDone={(msg) => { setImporting(false); setNotice({ ok: true, text: msg }); void reload(); }} />
      )}
      {loading ? (
        <div className="text-xs text-slate-500 p-4">Đang tải...</div>
      ) : rows.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-xs text-slate-600">
          Chưa có dữ liệu ma trận.{isAdmin ? ' Bấm "Dán từ Sheets" để nạp từ sheet Interview_Matrix.' : ' Liên hệ admin để nạp dữ liệu.'}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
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
  const [tab, setTab] = useState<Tab>('flow');
  const isAdmin = user.role === 'admin';
  const tabBtn = (id: Tab, label: string) => (
    <button
      onClick={() => setTab(id)}
      className={`px-3 py-1.5 text-xs rounded-md border ${tab === id ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
    >
      {label}
    </button>
  );
  return (
    <div className="space-y-3">
      <div className="flex gap-2">{tabBtn('flow', 'Quy trình')}{tabBtn('matrix', 'Ma trận phỏng vấn')}</div>
      {tab === 'flow' ? <FlowTab isAdmin={isAdmin} /> : <MatrixTab isAdmin={isAdmin} />}
    </div>
  );
};
