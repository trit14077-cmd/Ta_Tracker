// Chuyển từ OLD/src/components/TasksView.tsx (M6-1). Giữ giao diện; dữ liệu qua opsService (RPC 0015 + bảng qua PostgREST, RLS).
import { useHeroKpis } from './PageHero.tsx';
import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { opsService as dataService, type TaskItem } from '../services/opsService.ts';
import type { UserProfile } from '../services/authService.ts';
import { TASK_PRIORITIES, TASK_TYPES } from '../../../shared/opsRules.ts';
import { CandidateTodoPanel } from './CandidateTodoPanel.tsx';

import { BTN, SEG, segBtn, LINK_BTN, CARD_PAD, H, useSort } from './ui.tsx';
import { DataTable, type DataColumn } from './DataTable.tsx';
import { confirmDialog } from './overlay.tsx';
export const fmtIso = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '');
const PRIO_CLS: Record<string, string> = { Cao: 'text-red-700 bg-red-50', 'Trung bình': 'text-amber-700 bg-amber-50', Thấp: 'text-slate-600 bg-slate-100' };

const VIEWS: { key: string; label: string; adminOnly?: boolean }[] = [
  { key: 'mine', label: 'Việc của tôi' },
  { key: 'upcoming', label: 'Sắp tới' },
  { key: 'overdue', label: 'Quá hạn' },
  { key: 'done', label: 'Đã xong' },
  { key: 'all', label: 'Tất cả', adminOnly: true },
];

/** The add-task form, used on the Tasks page and inside a candidate profile. */
export const TaskForm: React.FC<{ user: UserProfile; candidateId?: number; onSaved: () => void; compact?: boolean }> = ({ user, candidateId, onSaved, compact }) => {
  const [title, setTitle] = useState('');
  const [type, setType] = useState(TASK_TYPES[0]);
  const [due, setDue] = useState('');
  const [time, setTime] = useState('');
  const [priority, setPriority] = useState('Trung bình');
  const [owner, setOwner] = useState('');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user.role === 'admin') dataService.listUsers().then((u) => setUsers(u.filter((x) => x.active)), () => setUsers([]));
  }, [user.role]);

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await dataService.createTask({ title, type, due, due_time: time, priority, owner, candidate_id: candidateId || '' });
      setTitle('');
      setTime('');
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tạo được công việc.');
    } finally {
      setBusy(false);
    }
  };

  const cls = 'px-2 py-1.5 text-xs border border-slate-300 rounded bg-white';
  return (
    <div className="space-y-1.5">
      <div className={`grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-7'}`}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tên công việc" className={`${cls} ${compact ? 'col-span-2' : 'md:col-span-2'}`} data-no-i18n />
        <select value={type} onChange={(e) => setType(e.target.value)} className={cls}>
          {TASK_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={cls} title="Hạn" />
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={cls} title="Giờ (không bắt buộc)" />
        <select value={priority} onChange={(e) => setPriority(e.target.value)} className={cls}>
          {TASK_PRIORITIES.map((p) => <option key={p}>{p}</option>)}
        </select>
        {user.role === 'admin' ? (
          <select value={owner} onChange={(e) => setOwner(e.target.value)} className={cls} title="Người phụ trách">
            <option value="">Giao cho tôi</option>
            {users.map((u) => <option key={u.username} value={u.username}>{u.username}{u.pic_code ? ` (${u.pic_code})` : ''}</option>)}
          </select>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <button type="button" disabled={busy || !title.trim() || !due} onClick={save} className={BTN.primarySm}>
          <Plus className="w-3.5 h-3.5" /> Thêm việc
        </button>
        {error && <span className="text-xs text-red-700">{error}</span>}
      </div>
    </div>
  );
};

type TaskKey = 'done' | 'title' | 'type' | 'due' | 'priority' | 'candidate' | 'owner';
const taskValue = (t: TaskItem, k: TaskKey): unknown =>
  k === 'done' ? (t.status === 'done' ? 1 : 0) : k === 'due' ? `${t.due} ${t.due_time || ''}` : k === 'priority' ? TASK_PRIORITIES.indexOf(t.priority) : k === 'candidate' ? (t.candidate_id ? t.full_name : '') : t[k];

/** A list of tasks with tick-to-finish and delete. */
export const TaskList: React.FC<{ tasks: TaskItem[]; today: string; onChanged: () => void; onOpenCandidate?: (id: number) => void; showCandidate?: boolean; loading?: boolean; failed?: { title: string; onRetry: () => void } | null }> = ({ tasks, today, onChanged, onOpenCandidate, showCandidate = true, loading, failed }) => {
  const [error, setError] = useState('');
  const act = async (fn: () => Promise<unknown>) => {
    setError('');
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thực hiện được.');
    }
  };
  const table = useSort(tasks, taskValue);
  // Trong cửa sổ hồ sơ: chưa có việc thì một dòng chữ là đủ, không cần cả khung bảng.
  if (!showCandidate && !tasks.length) return <p className="text-xs text-slate-500 py-3">Không có công việc.</p>;
  const late = (t: TaskItem) => t.status === 'open' && t.due < today;
  const columns: DataColumn<TaskItem>[] = [
    { key: 'done', header: 'Xong', align: 'center', cell: (t) => <input type="checkbox" className="h-4 w-4 cursor-pointer accent-brand align-middle" checked={t.status === 'done'} onChange={(e) => act(() => dataService.updateTask(t.id, { status: e.target.checked ? 'done' : 'open' }))} title="Đánh dấu đã xong" aria-label={`Đánh dấu đã xong: ${t.title}`} /> },
    {
      key: 'title', header: 'Tên công việc', raw: true,
      cell: (t) => <div className="whitespace-normal">{t.title}{t.note && <div className="text-xs text-slate-500 font-normal">{t.note}</div>}</div>,
      cellProps: (t) => ({ className: `min-w-[180px] ${t.status === 'done' ? 'line-through text-slate-500' : 'font-medium text-slate-900'}` }),
    },
    { key: 'type', header: 'Loại', cell: (t) => t.type, cellProps: () => ({ className: 'text-slate-600' }) },
    {
      key: 'due', header: 'Hạn', raw: true, cell: (t) => <>{fmtIso(t.due)} {t.due_time}{late(t) && <span className="ml-1 text-xs">quá hạn</span>}</>,
      cellProps: (t) => ({ className: `tabular-nums ${late(t) ? 'text-red-700 font-bold' : 'text-slate-700'}` }),
    },
    { key: 'priority', header: 'Ưu tiên', cell: (t) => <span className={`px-1.5 py-0.5 rounded-sm text-xs ${PRIO_CLS[t.priority] || ''}`}>{t.priority}</span> },
    ...(showCandidate ? [{
      key: 'candidate', header: 'Ứng viên', raw: true,
      cell: (t: TaskItem) => (t.candidate_id ? <button type="button" className={LINK_BTN} onClick={() => onOpenCandidate?.(t.candidate_id)}>{t.candidate_code} · {t.full_name}</button> : <span className="text-slate-300">—</span>),
    }] : []),
    { key: 'owner', header: 'Người phụ trách', raw: true, cell: (t) => t.owner, cellProps: () => ({ className: 'text-slate-500' }) },
  ];
  return (
    <div>
      {error && <p className="text-xs text-red-700 mb-1">{error}</p>}
      <DataTable<TaskItem>
        id={showCandidate ? 'tasks' : 'tasks_candidate'}
        sort={table.tools(columns.map((c) => c.key as TaskKey))}
        rows={table.sorted}
        columns={columns}
        rowKey={(t) => t.id}
        loading={loading}
        failed={failed}
        empty={{ title: 'Không có công việc.', compact: true }}
        actions={(t) => [{ label: 'Xóa', icon: <Trash2 className="w-3.5 h-3.5" />, quick: true, onClick: async () => { if (await confirmDialog(`Xóa công việc "${t.title}"?`)) void act(() => dataService.deleteTask(t.id)); } }]}
        actionsLabel={(t) => `Thao tác: ${t.title}`}
        maxHeight={showCandidate ? 'max(360px, calc(100dvh - 140px))' : undefined}
      />
    </div>
  );
};

/** Tasks page: My / Upcoming / Overdue / Completed (Admin also sees All). */
export const TasksView: React.FC<{ user: UserProfile; onOpenCandidate: (id: number) => void }> = ({ user, onOpenCandidate }) => {
  const [view, setView] = useState('mine');
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [today, setToday] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const r = await dataService.listTasks(view);
      setTasks(r.tasks);
      setToday(r.today);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được công việc.');
    } finally {
      setLoading(false);
    }
  }, [view]);
  useEffect(() => {
    load();
  }, [load]);
  // Giao diện mới: số việc của danh sách đang xem lên đầu trang.
  useHeroKpis([
    { label: 'Đang hiện', value: tasks.length },
    { label: 'Chưa xong', value: tasks.filter((t) => t.status === 'open').length },
    { label: 'Quá hạn', value: tasks.filter((t) => t.status === 'open' && today && t.due < today).length },
  ]);

  return (
    <div className="space-y-4">
      <CandidateTodoPanel onOpenCandidate={onOpenCandidate} />
      <div data-tour="tasks-form" className={CARD_PAD}>
        <h3 className={`${H.card} mb-2`}>Thêm công việc</h3>
        <TaskForm user={user} onSaved={load} />
        <p className="text-xs text-slate-500 mt-2">Việc gắn với một ứng viên thì thêm ở mục “Công việc” trong cửa sổ chi tiết hồ sơ.</p>
      </div>
      <div className={CARD_PAD}>
        <div data-tour="tasks-views" className={`${SEG} mb-3`}>
          {VIEWS.filter((v) => !v.adminOnly || user.role === 'admin').map((v) => (
            <button key={v.key} type="button" onClick={() => setView(v.key)} className={segBtn(view === v.key)}>
              {v.label}
            </button>
          ))}
        </div>
        {error && tasks.length > 0 && <p className="text-xs text-red-700 mb-2">{error}</p>}
        <div data-tour="tasks-list"><TaskList tasks={tasks} today={today} onChanged={load} onOpenCandidate={onOpenCandidate} loading={loading} failed={error && !tasks.length ? { title: error, onRetry: () => { setLoading(true); void load(); } } : null} /></div>
      </div>
    </div>
  );
};
