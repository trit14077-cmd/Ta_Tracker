// Chuyển từ OLD/src/components/FollowWdView.tsx (M5-3). Chỉ đổi import: danh sách = RPC list_candidates (lọc OB Joined),
// lưu ô = Edge records-save (patch, kiểm row_version). Giao diện giữ nguyên.
import { ColumnTools } from './ColumnTools.tsx';
import React, { useCallback, useEffect, useMemo, useState, useRef, useLayoutEffect } from 'react';
import { Filter, RefreshCw, Copy, Check, AlertTriangle, Search, Calendar, User, GitBranch, MapPin, Users, Ban, ListChecks, X } from 'lucide-react';
import { WD_STEP_GROUP_MATCH, WD_STEP_GROUP_OTHER, WD_STEPS_BY_PROCESS } from '../../../shared/wdRules.ts';
import { WD_STAGES, WD_STEPS, WD_STEP_BY_KEY, planWdTableEdit, summarizeWd, type WdAutoKey, type WdSummary } from '../../../shared/wdFlow.ts';
import { canonicalAssignee, currentPayPeriod, inPayPeriod, payPeriodLabel, payPeriodStart, stageBreakdown, stepStats, waitDays } from '../../../shared/wdTracking.ts';
import { wdService, type WdOpenStep, type WdProgress } from '../services/wdService.ts';
import { FollowWdDashboard } from './FollowWdDashboard.tsx';
import { WdStepsPanel } from './WdStepsPanel.tsx';
import {
  candidateService as dataService,
  ApiError,
  type CandidateRecord,
  type DropdownDataResponse,
} from '../services/candidateService.ts';
import type { UserProfile } from '../services/authService.ts';
import { useFitHeight } from './useFitHeight.ts';

/**
 * Follow WD: everyone whose OB Status is "Joined", with the Workday follow-up fields (section 11 of the candidate form).
 * Three sub-tabs: Tổng quan (numbers), Nhắc việc (who must act, with a copyable reminder), Danh sách (editable table).
 * Each TA fills in their own people; Admin can also edit for urgent fixes. Row-level security is applied by the server.
 */

type SubTab = 'overview' | 'remind' | 'list';
const WD_STATUSES = ['In-Progress', 'Done', 'Cut-off'] as const;
const NONE = '(Chưa cập nhật)';

const statusOf = (r: CandidateRecord): string => String(r.wd_status || '') || NONE;
const s = (r: CandidateRecord, k: string): string => String(r[k] ?? '');

/** Parses DD/MM/YYYY into a comparable number (0 when empty or invalid). */
function dmyToNum(v: string): number {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v || '');
  return m ? Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]) : 0;
}
function todayNum(): number {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

// Cho tên dài kiểu "Category/Location" ngắt sau dấu gạch chéo thay vì giữa chữ.
const slashBreak = (v: string): string => v.replace(/\//g, '/\u200b');

// Màu ô WD Status như tab Follow WD bên Sheet.
const STATUS_PILL: Record<string, string> = {
  'In-Progress': 'bg-[#BFE1F6] text-[#0A53A8]',
  Done: 'bg-[#11734B] text-white',
  'Cut-off': 'bg-[#3D3D3D] text-white',
  [NONE]: 'bg-[#E8EAED] text-slate-600',
};
// Static class names (Tailwind cannot build them from variables).
const TINT = {
  orange: { top: 'border-t-orange-400', icon: 'bg-orange-100 text-orange-600', head: 'bg-orange-50 text-orange-700', bar: 'bg-orange-400' },
  violet: { top: 'border-t-violet-500', icon: 'bg-violet-100 text-violet-600', head: 'bg-violet-50 text-violet-700', bar: 'bg-violet-500' },
  fuchsia: { top: 'border-t-fuchsia-500', icon: 'bg-fuchsia-100 text-fuchsia-600', head: 'bg-fuchsia-50 text-fuchsia-700', bar: 'bg-fuchsia-500' },
  indigo: { top: 'border-t-indigo-500', icon: 'bg-indigo-100 text-indigo-600', head: 'bg-indigo-50 text-indigo-700', bar: 'bg-indigo-500' },
  teal: { top: 'border-t-teal-500', icon: 'bg-teal-100 text-teal-600', head: 'bg-teal-50 text-teal-700', bar: 'bg-teal-500' },
  slate: { top: 'border-t-slate-500', icon: 'bg-slate-200 text-slate-600', head: 'bg-slate-100 text-slate-700', bar: 'bg-slate-500' },
} as const;
type TintKey = keyof typeof TINT;

const Pill: React.FC<{ n: number; tone: 'sky' | 'emerald' | 'slate' }> = ({ n, tone }) =>
  n ? (
    <span
      className={`inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-full text-[12px] font-bold ${
        tone === 'sky' ? 'bg-sky-100 text-sky-700' : tone === 'emerald' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
      }`}
    >
      {n}
    </span>
  ) : (
    <span className="text-slate-300">–</span>
  );

/** Một việc cần nhắc: hồ sơ nào, đang chờ bước nào, đã chờ mấy ngày (null = chưa có mốc, ví dụ dữ liệu nhập tay cũ). */
interface RemindItem {
  rec: CandidateRecord;
  step: string;
  days: number | null;
}

interface Props {
  user: UserProfile;
  dropdowns: DropdownDataResponse;
}

export const FollowWdView: React.FC<Props> = ({ user, dropdowns }) => {
  const [rows, setRows] = useState<CandidateRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sub, setSub] = useState<SubTab>('list');
  const [showFilters, setShowFilters] = useState(false);
  const [showMore, setShowMore] = useState(false);
  // Tab Tổng quan vừa một màn hình (từ xl): cao bằng phần còn lại của cửa sổ.
  const rootRef = useRef<HTMLDivElement>(null);
  const listFit = useFitHeight(56);
  const [fitHeight, setFitHeight] = useState(0);
  const [updatedAt, setUpdatedAt] = useState('');

  const [fSite, setFSite] = useState('');
  const [fTa, setFTa] = useState('');
  const [fMonth, setFMonth] = useState('');
  // Mặc định chỉ xem người OB trong kỳ lương hiện tại (26 → 25); kỳ trước coi như đã xong.
  const thisPeriod = currentPayPeriod();
  const [fPeriod, setFPeriod] = useState(thisPeriod);
  // 12 kỳ gần nhất; xa hơn thì chọn "Tất cả kỳ lương".
  const periods = useMemo(() => Array.from({ length: 12 }, (_, i) => {
    const [y, m] = thisPeriod.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7);
  }), [thisPeriod]);
  // Kỳ hiện tại chỉ tải người trong kỳ; chọn kỳ cũ lần đầu mới tải toàn bộ.
  const [needAll, setNeedAll] = useState(false);
  if (fPeriod !== thisPeriod && !needAll) setNeedAll(true);
  const loadSeq = useRef(0);
  const [fEmp, setFEmp] = useState('');
  const [fPending, setFPending] = useState('');
  const [fStatus, setFStatus] = useState<string>('');
  // Lọc theo bước đang mở: '' | 'stage:<id>' | 'step:<key>'.
  const [fStep, setFStep] = useState('');
  // Đặt Done hàng loạt ở tab Danh sách: các hồ sơ đã tick, giai đoạn đang chọn, đang chạy, kết quả.
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [bulkStage, setBulkStage] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMsg, setBulkMsg] = useState('');
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState('');
  // Popup tin nhắn nhắc việc: người nhận và nội dung (sửa được trước khi gửi).
  const [remindPopup, setRemindPopup] = useState<{ person: string; text: string } | null>(null);
  const [saveError, setSaveError] = useState('');
  // Checklist WD: tiến độ từng hồ sơ (chỉ hồ sơ đã có bước), và hồ sơ đang mở checklist.
  const [progress, setProgress] = useState<Map<number, WdProgress>>(new Map());
  const [openRow, setOpenRow] = useState<CandidateRecord | null>(null);
  // Mọi bước đang In-Progress (tab Tổng quan và Nhắc việc tính theo từng bước, không chỉ bước chính của mỗi người).
  const [openSteps, setOpenSteps] = useState<WdOpenStep[]>([]);
  // Mọi dòng bước (mọi trạng thái): để thẻ giai đoạn tách In-Progress / Done / Cut-off.
  const [allSteps, setAllSteps] = useState<{ record_id: number; step_key: string; status: string }[]>([]);
  const loadedIds = useRef<number[] | undefined>(undefined);
  const refreshOpenSteps = useCallback(async () => {
    const seq = loadSeq.current;
    const [open, all] = await Promise.all([
      wdService.openSteps({ currentPeriodOnly: !!loadedIds.current }).catch(() => []),
      wdService.allSteps(loadedIds.current).catch(() => []),
    ]);
    if (seq !== loadSeq.current) return;
    setOpenSteps(open);
    setAllSteps(all);
  }, []);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setError('');
    try {
      const all: CandidateRecord[] = [];
      const from = needAll ? '' : payPeriodStart(thisPeriod);
      let page = 1;
      for (;;) {
        const res = await dataService.listCandidates({ ob_status: 'Joined', pageSize: 200, page, sortBy: 'ob_date', sortDir: 'desc', date_from: from });
        all.push(...res.items);
        if (page >= res.totalPages || all.length >= 10000) break;
        page += 1;
      }
      if (from) {
        // Hồ sơ chưa có ngày OB không qua được bộ lọc ngày: sắp tăng dần thì chúng đứng đầu.
        const seen = new Set(all.map((r) => Number(r.id)));
        for (let p = 1; ; p += 1) {
          const res = await dataService.listCandidates({ ob_status: 'Joined', pageSize: 10, page: p, sortBy: 'ob_date', sortDir: 'asc' });
          const empty = res.items.filter((r) => !s(r, 'ob_date'));
          all.push(...empty.filter((r) => !seen.has(Number(r.id))));
          if (empty.length < res.items.length || p >= res.totalPages || p >= 50) break;
        }
      }
      if (seq !== loadSeq.current) return;
      const ids = all.map((r) => Number(r.id));
      loadedIds.current = from ? ids : undefined;
      setRows(all);
      // chưa có migration 0051 hoặc lỗi mạng: vẫn dùng được các ô WD cũ
      const [prog] = await Promise.all([wdService.progress(ids).catch(() => new Map<number, WdProgress>()), refreshOpenSteps()]);
      if (seq !== loadSeq.current) return;
      setProgress(prog);
      const d = new Date();
      setUpdatedAt(`${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được dữ liệu Follow WD.');
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [refreshOpenSteps, needAll, thisPeriod]);

  useEffect(() => {
    load();
  }, [load]);

  useLayoutEffect(() => {
    const measure = () => {
      const el = rootRef.current;
      if (!el) return;
      const main = el.closest('main');
      const pad = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0;
      const top = el.getBoundingClientRect().top + window.scrollY + (main?.scrollTop ?? 0);
      // Sàn 540px: cửa sổ thấp hơn thì cho cuộn còn hơn ép biểu đồ đè lên nhau.
      setFitHeight(Math.max(540, Math.floor(window.innerHeight - top - pad)));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const distinct = (k: string): string[] => [...new Set(rows.map((r) => s(r, k)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));

  // Các bước đang In-Progress khớp bộ lọc bước (không lọc thì lấy hết).
  const stepOpen = useMemo(() => {
    if (!fStep) return openSteps;
    const [kind, val] = fStep.split(':');
    return openSteps.filter((o) => (kind === 'stage' ? String(WD_STEP_BY_KEY[o.step_key]?.stage) === val : o.step_key === val));
  }, [openSteps, fStep]);
  const idsWithStep = useMemo(() => new Set(stepOpen.map((o) => o.record_id)), [stepOpen]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        inPayPeriod(s(r, 'ob_date_iso'), fPeriod, thisPeriod) &&
        (!fStep || idsWithStep.has(Number(r.id))) &&
        (!fSite || s(r, 'site') === fSite) &&
        (!fTa || s(r, 'pic') === fTa) &&
        (!fMonth || s(r, 'ob_month') === fMonth) &&
        (!fEmp || s(r, 'emp_status') === fEmp) &&
        (!fPending || s(r, 'pending_at') === fPending) &&
        (!needle || `${s(r, 'emp_id')} ${s(r, 'candidate_code')} ${s(r, 'full_name')} ${s(r, 'position')} ${s(r, 'site')} ${s(r, 'wd_note')}`.toLowerCase().includes(needle))
    );
  }, [rows, fPeriod, thisPeriod, fStep, idsWithStep, fSite, fTa, fMonth, fEmp, fPending, q]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { total: filtered.length, 'In-Progress': 0, Done: 0, 'Cut-off': 0, [NONE]: 0 };
    for (const r of filtered) c[statusOf(r)] = (c[statusOf(r)] || 0) + 1;
    return c;
  }, [filtered]);

  const pct = (n: number) => (counts.total ? Math.round((n / counts.total) * 100) : 0);

  /** Groups rows by a key and counts the WD statuses of each group. */
  const group = (keyOf: (r: CandidateRecord) => string) => {
    const m = new Map<string, Record<string, number>>();
    const canon = new Map<string, string>(); // same name typed with different case or spaces counts once
    for (const r of filtered) {
      const raw = (keyOf(r) || '').replace(/\s+/g, ' ').trim();
      const lower = raw.toLowerCase();
      if (!canon.has(lower)) canon.set(lower, raw);
      const k = canon.get(lower) || '(Trống)';
      const o = m.get(k) || { total: 0, 'In-Progress': 0, Done: 0, 'Cut-off': 0, [NONE]: 0 };
      o.total += 1;
      o[statusOf(r)] += 1;
      m.set(k, o);
    }
    return [...m.entries()].sort((a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0], 'vi'));
  };

  // Follow WD do từng TA điền cho người của mình; Admin được sửa mọi hồ sơ khi cần gấp.
  const canEditRow = (r: CandidateRecord) => user.role === 'admin' || (Boolean(user.pic_code) && s(r, 'pic') === user.pic_code);
  // Hồ sơ đã có bước WD: chọn 4 ô Status / Quy trình / Bước / Pending thì checklist được đánh dấu theo.
  const hasSteps = (r: CandidateRecord) => progress.has(Number(r.id));
  const AUTO_KEYS = ['wd_status', 'wd_process', 'wd_step', 'pending_at'];

  // Đóng checklist: tải lại các bước đang mở để Tổng quan và Nhắc việc phản ánh thay đổi vừa làm.
  const closeChecklist = () => {
    setOpenRow(null);
    refreshOpenSteps();
  };

  const onChecklistChange =(rec: CandidateRecord, sum: WdSummary) => {
    const id = Number(rec.id);
    const hadSteps = progress.has(id);
    setProgress((prev) => {
      const next = new Map(prev);
      if (sum.status === '') next.delete(id);
      else next.set(id, { record_id: id, done: sum.done, in_progress: sum.inProgress, cut_off: sum.cutOff, cur_stage: sum.inProgress ? sum.stage : null });
      return next;
    });
    // Xoá hết bước thì server cũng xoá phần tóm tắt: cập nhật dòng đang hiện cho khớp.
    if (sum.status !== '' || hadSteps) {
      setRows((prev) => prev.map((x) => (x.id === rec.id ? { ...x, wd_status: sum.status, wd_process: sum.process, wd_step: sum.step, pending_at: sum.pending_at } : x)));
    }
  };

  const savePatch = async (row: CandidateRecord, patch: Record<string, string>) => {
    setSaveError('');
    try {
      const res = await dataService.updateCandidate(row.id, { ...patch, row_version: row.row_version });
      setRows((prev) => prev.map((x) => (x.id === row.id ? res.candidate : x)));
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setSaveError(`Hồ sơ ${s(row, 'emp_id') || s(row, 'candidate_code')} vừa được người khác sửa. Đã tải lại dữ liệu mới.`);
        load();
      } else {
        setSaveError(e instanceof Error ? e.message : 'Không lưu được thay đổi.');
      }
    }
  };

  const saveCell = async (row: CandidateRecord, key: string, value: string) => {
    if (value === s(row, key)) return;
    if (!AUTO_KEYS.includes(key)) return savePatch(row, { [key]: value });
    setSaveError('');
    const id = Number(row.id);
    try {
      const steps = await wdService.listSteps(id);
      if (!steps.length) return await savePatch(row, { [key]: value });
      if (!value && key !== 'pending_at') return; // không xoá checklist từ bảng
      const plan = planWdTableEdit(steps, { status: s(row, 'wd_status'), process: s(row, 'wd_process'), step: s(row, 'wd_step') }, key as WdAutoKey, value);
      if (plan.done.length) await wdService.saveSteps(id, plan.done, 'Done');
      if (plan.cutOff.length) await wdService.saveSteps(id, plan.cutOff, 'Cut-off');
      if (plan.one) await wdService.saveStep(id, plan.one.key, { status: plan.one.status, pending_at: plan.one.pending_at });
      for (const k of plan.clear) await wdService.clearStep(id, k);
      if (plan.done.length || plan.cutOff.length || plan.one || plan.clear.length) {
        onChecklistChange(row, summarizeWd(await wdService.listSteps(id)));
        refreshOpenSteps();
      }
      if (Object.keys(plan.patch).length) await savePatch(row, plan.patch);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Không lưu được thay đổi.');
      load();
    }
  };

  const options = (listKey: string): string[] => (dropdowns.lists[listKey] || []).filter((o) => o.active).map((o) => o.value);

  const pendingSuggestions = useMemo(
    () => [...new Set([...options('pending_at'), ...rows.map((r) => s(r, 'pending_at')).filter(Boolean), ...openSteps.map((o) => o.pending_at).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'vi')),
    [rows, openSteps, dropdowns]
  );

  // ---------- reminder text
  const reminderText = (person: string, list: RemindItem[]): string => {
    const lines = list.map(({ rec: r, step, days }, i) => {
      const proc = step || 'chưa ghi quy trình';
      const dl = s(r, 'wd_deadline');
      const notes = [dl ? `hạn ${dl}` : '', days !== null && days > 0 ? `chờ ${days} ngày` : ''].filter(Boolean);
      return `${i + 1}. ${s(r, 'emp_id') || s(r, 'candidate_code')} ${s(r, 'full_name')}: ${proc}${notes.length ? ` (${notes.join(', ')})` : ''}`;
    });
    return `Chào ${person}, nhờ bạn xử lý giúp ${list.length} case Workday đang chờ:\n${lines.join('\n')}\nCảm ơn bạn!`;
  };

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(key);
    setTimeout(() => setCopied(''), 1800);
  };

  // ---------- shared pieces
  const selectCls = 'h-10 px-3 text-[13px] border border-[#ECEEF2] rounded-xl bg-white text-[#111827] focus:outline-none focus:border-[#10205E]';
  const card = 'bg-white rounded-2xl border border-[#ECEEF2] shadow-[0_1px_2px_rgba(17,24,39,0.04),0_6px_20px_rgba(17,24,39,0.05)]';

  const Filters = (
    <div className={`${card} p-3 flex flex-wrap items-center gap-3`}>
      <select className={selectCls} value={fSite} onChange={(e) => setFSite(e.target.value)}>
        <option value="">Tất cả Site</option>
        {distinct('site').map((v) => <option key={v}>{v}</option>)}
      </select>
      {user.role === 'admin' && (
        <select className={selectCls} value={fTa} onChange={(e) => setFTa(e.target.value)}>
          <option value="">Tất cả TA</option>
          {distinct('pic').filter((v) => !dropdowns.lists.pic?.some((o) => o.value === v && !o.active)).map((v) => <option key={v}>{v}</option>)}
        </select>
      )}
      <select className={selectCls} value={fMonth} onChange={(e) => setFMonth(e.target.value)}>
        <option value="">Tất cả tháng OBD</option>
        {distinct('ob_month').map((v) => <option key={v}>{v}</option>)}
      </select>
      <select className={selectCls} value={fEmp} onChange={(e) => setFEmp(e.target.value)}>
        <option value="">Tất cả trạng thái nhân sự</option>
        {distinct('emp_status').map((v) => <option key={v}>{v}</option>)}
      </select>
      <select className={selectCls} value={fStep} onChange={(e) => setFStep(e.target.value)} title="Chỉ hiện người đang chờ ở giai đoạn hoặc bước này">
        <option value="">Tất cả bước WD</option>
        {WD_STAGES.map((st) => (
          <optgroup key={st.id} label={`${st.id}. ${st.name}`}>
            <option value={`stage:${st.id}`}>Cả giai đoạn</option>
            {WD_STEPS.filter((def) => def.stage === st.id).map((def) => <option key={def.key} value={`step:${def.key}`}>{def.step}</option>)}
          </optgroup>
        ))}
      </select>
      <select className={selectCls} value={fPending} onChange={(e) => setFPending(e.target.value)}>
        <option value="">Tất cả người chờ xử lý</option>
        {distinct('pending_at').map((v) => <option key={v}>{v}</option>)}
      </select>
      <span className="text-[13px] text-slate-500 ml-auto whitespace-nowrap">{filtered.length} / {rows.length} người</span>
    </div>
  );

  const GroupCard: React.FC<{
    title: string;
    tint: TintKey;
    icon: React.ReactNode;
    data: [string, Record<string, number>][];
    bars?: boolean;
    firstCol?: string;
  }> = ({ title, tint, icon, data, bars, firstCol }) => {
    const t = TINT[tint];
    const max = Math.max(1, ...data.map(([, o]) => o.total));
    return (
      <div className={`${card} border-t-[4px] ${t.top} overflow-hidden flex flex-col min-w-0`}>
        <div className="px-5 pt-4 pb-3 flex items-center gap-3 shrink-0">
          <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${t.icon}`}>{icon}</span>
          <span className="font-extrabold text-[15px] text-slate-900">{title}</span>
          <span className="ml-auto text-[12px] font-semibold text-slate-500 bg-slate-100 rounded-full px-3 py-1">{data.length} nhóm</span>
        </div>
        <div className="h-[330px] overflow-y-auto overflow-x-auto">
          <table className="w-full min-w-[400px] table-fixed text-[13px]">
            <colgroup>
              <col />
              <col className={bars ? 'w-[130px]' : 'w-[52px]'} />
              <col className="w-[88px]" />
              <col className="w-[52px]" />
              <col className="w-[64px]" />
            </colgroup>
            <thead className="sticky top-0 z-[1]">
              <tr className={`${t.head} text-[12px]`}>
                <th className="text-left px-5 py-2.5 font-bold">{firstCol || 'Nhóm'}</th>
                <th className="px-1 py-2.5 font-bold text-center">Tổng</th>
                <th className="px-1 py-2.5 font-bold text-center">In-Progress</th>
                <th className="px-1 py-2.5 font-bold text-center">Done</th>
                <th className="px-1 py-2.5 font-bold text-center">Cut-off</th>
              </tr>
            </thead>
            <tbody>
              {data.map(([k, o]) => (
                <tr key={k} className="border-t border-slate-100">
                  <td className="px-5 py-2.5 text-slate-800 truncate" title={k}>{k}</td>
                  <td className="px-1 py-2.5">
                    {bars ? (
                      <div className="flex items-center gap-2 pl-1">
                        <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div className={`h-full rounded-full ${t.bar}`} style={{ width: `${Math.round((o.total / max) * 100)}%` }} />
                        </div>
                        <b className="w-6 text-right">{o.total}</b>
                      </div>
                    ) : (
                      <div className="text-center font-extrabold">{o.total}</div>
                    )}
                  </td>
                  <td className="px-1 py-2.5 text-center"><Pill n={o['In-Progress']} tone="sky" /></td>
                  <td className="px-1 py-2.5 text-center"><Pill n={o.Done} tone="emerald" /></td>
                  <td className="px-1 py-2.5 text-center"><Pill n={o['Cut-off']} tone="slate" /></td>
                </tr>
              ))}
              {data.length === 0 && (
                <tr><td colSpan={5} className="px-5 py-8 text-center text-slate-500">Chưa có dữ liệu</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // ---------- Tổng quan
  const openFiltered = useMemo(() => {
    const ids = new Set(filtered.map((r) => Number(r.id)));
    return stepOpen.filter((o) => ids.has(o.record_id));
  }, [filtered, stepOpen]);
  const stageN = useMemo(() => {
    const ids = new Set(filtered.map((r) => Number(r.id)));
    return stageBreakdown(allSteps.filter((x) => ids.has(x.record_id)));
  }, [filtered, allSteps]);
  const stepRows = useMemo(() => stepStats(openFiltered, new Date()), [openFiltered]);
  const noPay = filtered.filter((r) => s(r, 'salary_pay_status') === 'Không chi lương');
  const kpis = [
    { label: 'Tổng nhân sự (Joined)', n: counts.total, top: 'border-t-slate-400', num: 'text-slate-700', sub: '' },
    { label: 'In-Progress', n: counts['In-Progress'], top: 'border-t-sky-500', num: 'text-sky-600', sub: `đang xử lý · ${pct(counts['In-Progress'])}%` },
    { label: 'Done', n: counts.Done, top: 'border-t-emerald-500', num: 'text-emerald-600', sub: `hoàn tất · ${pct(counts.Done)}%` },
    { label: 'Cut-off', n: counts['Cut-off'], top: 'border-t-slate-500', num: 'text-slate-600', sub: `${pct(counts['Cut-off'])}%` },
    { label: 'Chưa cập nhật', n: counts[NONE], top: 'border-t-amber-400', num: 'text-amber-600', sub: 'chưa có WD Status' },
  ];

  const Details = (
    <div className="space-y-6">
      <section className="space-y-3">
        <div>
          <h3 className="text-[15px] font-extrabold text-slate-900">Tình trạng hồ sơ</h3>
          <p className="text-[12px] text-slate-500">Mỗi người Joined được tính một lần, theo trạng thái WD tổng thể của hồ sơ.</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 lg:gap-4">
          {kpis.map((c) => (
            <div key={c.label} className={`${card} border-t-[5px] ${c.top} px-5 py-4`}>
              <div className={`text-[36px] leading-none font-extrabold ${c.num}`}>{c.n}</div>
              <div className="text-[13px] font-bold text-slate-800 mt-2">{c.label}</div>
              <div className="text-[12px] text-slate-500 h-4">{c.sub}</div>
            </div>
          ))}
        </div>
        {counts.total > 0 && (
          <div className="flex h-2.5 rounded-full overflow-hidden bg-slate-100" aria-hidden="true">
            <div className="bg-sky-500" style={{ width: `${pct(counts['In-Progress'])}%` }} />
            <div className="bg-emerald-500" style={{ width: `${pct(counts.Done)}%` }} />
            <div className="bg-slate-500" style={{ width: `${pct(counts['Cut-off'])}%` }} />
            <div className="bg-amber-400" style={{ width: `${pct(counts[NONE])}%` }} />
          </div>
        )}
      </section>
      <section className="space-y-3">
        <div>
          <h3 className="text-[15px] font-extrabold text-slate-900">Tiến độ theo giai đoạn Workday</h3>
          <p className="text-[12px] text-slate-500">Mỗi người được tính riêng ở từng giai đoạn, nên một người có thể xuất hiện ở nhiều giai đoạn.</p>
        </div>
        <div className={`${card} overflow-hidden`}>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="bg-slate-50 text-slate-600 text-[12px]">
                <th className="text-left px-5 py-2.5 font-bold">Giai đoạn</th>
                <th className="px-3 py-2.5 font-bold text-center w-32"><span className="inline-flex px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800">In-Progress</span></th>
                <th className="px-3 py-2.5 font-bold text-center w-32"><span className="inline-flex px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">Done</span></th>
                <th className="px-3 py-2.5 font-bold text-center w-32"><span className="inline-flex px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700">Cut-off</span></th>
              </tr>
            </thead>
            <tbody>
              {WD_STAGES.map((g) => (
                <tr key={g.id} className="border-t border-slate-100" title={g.hint}>
                  <td className={`px-5 py-3 border-l-[5px] ${['', 'border-l-orange-400', 'border-l-violet-500', 'border-l-teal-500', 'border-l-indigo-500'][g.id]}`}>
                    <div className="font-bold text-slate-800">{g.id}. {g.name}</div>
                  </td>
                  <td className="px-3 py-3 text-center text-[20px] font-extrabold text-sky-600 font-mono-tabular">{stageN[g.id].inProgress}</td>
                  <td className="px-3 py-3 text-center text-[20px] font-extrabold text-emerald-600 font-mono-tabular">{stageN[g.id].done}</td>
                  <td className="px-3 py-3 text-center text-[20px] font-extrabold text-slate-500 font-mono-tabular">{stageN[g.id].cutOff}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className={`${card} border-t-[4px] ${TINT.fuchsia.top} overflow-hidden`}>
        <div className="px-5 pt-4 pb-3 flex items-center gap-3">
          <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${TINT.fuchsia.icon}`}><ListChecks className="w-5 h-5" /></span>
          <span className="font-extrabold text-[15px] text-slate-900">Bước WD đang chờ</span>
          <span className="ml-auto text-[12px] font-semibold text-slate-500 bg-slate-100 rounded-full px-3 py-1">{stepRows.length} bước</span>
        </div>
        <div className="max-h-[330px] overflow-auto">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 z-[1]">
              <tr className={`${TINT.fuchsia.head} text-[12px]`}>
                <th className="text-left px-5 py-2.5 font-bold">Bước</th>
                <th className="text-left px-3 py-2.5 font-bold">Giai đoạn</th>
                <th className="px-3 py-2.5 font-bold text-center">Số người</th>
                <th className="px-3 py-2.5 font-bold text-center">Chờ trung bình (ngày)</th>
                <th className="px-3 py-2.5 font-bold text-center">Lâu nhất (ngày)</th>
              </tr>
            </thead>
            <tbody>
              {stepRows.map((st) => {
                const def = WD_STEP_BY_KEY[st.key];
                return (
                  <tr key={st.key} className="border-t border-slate-100">
                    <td className="px-5 py-2.5 text-slate-800" title={def.process}>{def.step}</td>
                    <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">G{def.stage} · {def.owner}</td>
                    <td className="px-3 py-2.5 text-center"><Pill n={st.people} tone="sky" /></td>
                    <td className="px-3 py-2.5 text-center font-mono-tabular">{st.avgDays ?? '–'}</td>
                    <td className={`px-3 py-2.5 text-center font-mono-tabular ${st.maxDays !== null && st.maxDays >= 7 ? 'font-extrabold text-red-600' : ''}`}>{st.maxDays ?? '–'}</td>
                  </tr>
                );
              })}
              {stepRows.length === 0 && (
                <tr><td colSpan={5} className="px-5 py-8 text-center text-slate-500">Chưa có bước nào đang In-Progress trong checklist (trong bộ lọc hiện tại).</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <GroupCard title="Theo tháng OBD" tint="orange" icon={<Calendar className="w-5 h-5" />} firstCol="Tháng OBD" data={group((r) => s(r, 'ob_month'))} />
        <GroupCard title="Theo người chờ xử lý" tint="violet" icon={<User className="w-5 h-5" />} firstCol="Người xử lý" data={group((r) => s(r, 'pending_at'))} />
        <div className={`${card} border-t-[4px] ${TINT.slate.top} overflow-hidden flex flex-col min-w-0`}>
          <div className="px-5 pt-4 pb-3 flex items-center gap-3 shrink-0">
            <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${TINT.slate.icon}`}><Ban className="w-5 h-5" /></span>
            <span className="font-extrabold text-[15px] text-slate-900">Không chi lương</span>
            <span className="ml-auto text-[12px] font-semibold text-slate-500 bg-slate-100 rounded-full px-3 py-1">{noPay.length} người</span>
          </div>
          <div className="px-5 pb-4 text-[13px] text-slate-600 space-y-2 h-[330px] overflow-y-auto overflow-x-hidden">
            {noPay.length === 0 ? (
              <p className="text-slate-500">Không có ai có Tình trạng chi lương = Không chi lương (trong bộ lọc hiện tại).</p>
            ) : (
              noPay.map((r) => (
                <p key={r.id} className="border-b border-slate-100 pb-2">
                  <strong className="font-mono-tabular text-slate-900">{s(r, 'emp_id') || s(r, 'candidate_code')}</strong>{' '}
                  {s(r, 'full_name')} <span className="text-slate-500">· {s(r, 'site')}</span>
                </p>
              ))
            )}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4">
        <GroupCard title="Theo quy trình · bước" tint="fuchsia" icon={<GitBranch className="w-5 h-5" />} firstCol="Quy trình · Bước" data={group((r) => [s(r, 'wd_process'), s(r, 'wd_step')].filter(Boolean).join(' · '))} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <GroupCard title="Theo Site" tint="indigo" icon={<MapPin className="w-5 h-5" />} firstCol="Site" bars data={group((r) => s(r, 'site'))} />
        <GroupCard title="Theo TA" tint="teal" icon={<Users className="w-5 h-5" />} firstCol="TA" bars data={group((r) => s(r, 'pic'))} />
      </div>
    </div>
  );

  // ---------- Nhắc việc
  // Hồ sơ đã có checklist: mỗi bước đang làm là một việc cần nhắc, gom theo người chờ của CHÍNH bước đó.
  // Hồ sơ In-Progress mà không có bước nào đang mở (checklist còn thiếu bước chính, hoặc dữ liệu nhập tay cũ):
  // nhắc theo ô Pending Ai? của hồ sơ như trước.
  const reminders = useMemo(() => {
    const seen = new Map<string, string>();
    const m = new Map<string, RemindItem[]>();
    const add = (name: string, item: RemindItem) => {
      const k = canonicalAssignee(name, seen);
      m.set(k, [...(m.get(k) || []), item]);
    };
    const now = new Date();
    const recById = new Map(filtered.map((r) => [Number(r.id), r]));
    const withOpen = new Set<number>();
    for (const o of stepOpen) {
      const rec = recById.get(o.record_id);
      if (!rec) continue;
      withOpen.add(o.record_id);
      add(o.pending_at, { rec, step: WD_STEP_BY_KEY[o.step_key]?.step || o.step_key, days: waitDays(o.started_at, now) });
    }
    for (const r of filtered) {
      if (statusOf(r) !== 'In-Progress' || withOpen.has(Number(r.id))) continue;
      add(s(r, 'pending_at'), { rec: r, step: [s(r, 'wd_process'), s(r, 'wd_step')].filter(Boolean).join(' · '), days: null });
    }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [filtered, stepOpen]);

  const Remind = (
    <div className="space-y-3">
      <p className="text-[13px] text-slate-500">Card bên dưới = từng bước WD đang In-Progress, gom theo người chờ xử lý bước đó (Done và Cut-off không nhắc). Một ứng viên có nhiều bước mở thì hiện ở nhiều card. Bấm "Copy tin nhắn nhắc" rồi dán vào Zalo hoặc email.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 auto-rows-fr">
        {reminders.map(([person, list]) => (
          <div key={person} className={`${card} border-t-[4px] border-t-sky-500 p-5 flex flex-col min-w-0`}>
            <div className="flex items-center gap-2">
              <div className="font-extrabold text-[15px] text-slate-900 truncate" title={person}>{person}</div>
              <span className="ml-auto shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-full bg-sky-100 text-sky-700 text-[13px] font-extrabold">{list.length}</span>
            </div>
            <div className="mt-3 text-[13px] space-y-1.5 flex-1 min-h-[120px]">
              {list.slice(0, 4).map(({ rec: r, step, days }, i) => {
                const overdue = dmyToNum(s(r, 'wd_deadline')) > 0 && dmyToNum(s(r, 'wd_deadline')) < todayNum();
                return (
                  <div key={`${r.id}-${i}`} className="truncate" title={step}>
                    <span className="font-mono-tabular font-bold text-slate-900">{s(r, 'emp_id') || s(r, 'candidate_code')}</span>{' '}
                    <span className="text-slate-500">{s(r, 'full_name')}</span>
                    {step && <span className="block text-[12px] text-slate-500 truncate">{step}{days !== null && days > 0 ? ` · ${days} ngày` : ''}</span>}
                    {overdue && <span className="ml-1.5 text-xs font-bold text-red-600 bg-red-50 rounded px-1">quá hạn</span>}
                  </div>
                );
              })}
              {list.length > 4 && <div className="text-slate-500">... và {list.length - 4} case nữa (xem tab Danh sách)</div>}
            </div>
            <button
              type="button"
              onClick={() => {
                const text = reminderText(person, list);
                copy(person, text);
                setRemindPopup({ person, text });
              }}
              className="mt-4 inline-flex items-center justify-center gap-2 h-10 px-4 text-[13px] font-bold border border-slate-200 rounded-full hover:bg-slate-50"
            >
              {copied === person ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              {copied === person ? 'Đã copy' : 'Copy tin nhắn nhắc'}
            </button>
          </div>
        ))}
        {reminders.length === 0 && <p className="text-sm text-slate-500 col-span-4">Không có case In-Progress nào trong bộ lọc hiện tại.</p>}
      </div>
    </div>
  );

  // ---------- Danh sách (each TA edits their own people)
  const listRows = useMemo(() => {
    const base = fStatus ? filtered.filter((r) => statusOf(r) === fStatus) : filtered;
    const rank = (r: CandidateRecord) => ({ 'In-Progress': 0, [NONE]: 1, Done: 2, 'Cut-off': 3 }[statusOf(r)] ?? 4);
    return [...base].sort((a, b) => rank(a) - rank(b) || (dmyToNum(s(a, 'wd_deadline')) || 99999999) - (dmyToNum(s(b, 'wd_deadline')) || 99999999));
  }, [filtered, fStatus]);

  // Chỉ tick được hồ sơ của chính mình; hồ sơ bị lọc ẩn thì không còn được tính.
  const selectable = useMemo(() => listRows.filter(canEditRow).map((r) => Number(r.id)), [listRows, user]);
  const selected = useMemo(() => selectable.filter((id) => sel.has(id)), [selectable, sel]);
  const allPicked = selectable.length > 0 && selected.length === selectable.length;
  const toggleOne = (id: number) =>
    setSel((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const bulkDone = async () => {
    const stage = WD_STAGES.find((g) => String(g.id) === bulkStage);
    if (!stage || !selected.length || bulkBusy) return;
    if (!window.confirm(`Đặt Done giai đoạn "${stage.name}" cho ${selected.length} hồ sơ? Bước đã Done hoặc Cut-off được giữ nguyên.`)) return;
    setBulkBusy(true);
    setBulkMsg('');
    setSaveError('');
    try {
      const keys = WD_STEPS.filter((d) => d.stage <= stage.id).map((d) => d.key);
      const res = await wdService.markStageDone(selected, keys);
      setSel(new Set());
      setBulkMsg(`Đã ghi ${res.steps} bước Done cho ${res.records} hồ sơ.`);
      await load();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Không lưu được bước WD.');
    } finally {
      setBulkBusy(false);
    }
  };

  const cellCls =
    'block w-full min-w-0 min-h-6 px-1 py-1 text-[11px] leading-tight border border-transparent rounded bg-transparent resize-none field-sizing-content enabled:hover:border-slate-300 focus:outline-none focus:border-blue-500 focus:bg-white disabled:text-slate-700';

  const cellSelect = (r: CandidateRecord, key: string) => {
    const cur = s(r, key);
    const opts = options(key);
    const list = cur && !opts.includes(cur) ? [cur, ...opts] : opts;
    const editable = canEditRow(r);
    // Thẻ select không tự xuống dòng: hiện chữ riêng, đặt select trong suốt đè lên để bấm chọn.
    return (
      <div className={`relative flex min-h-6 items-center rounded border border-transparent px-1 leading-tight focus-within:border-blue-500 ${editable ? 'hover:border-slate-300' : ''}`}>
      <span aria-hidden className="min-w-0 flex-1 break-words">{slashBreak(cur)}</span>
      {editable && <span aria-hidden className="shrink-0 text-[8px] text-slate-400 opacity-0 group-hover:opacity-100">▼</span>}
      <select disabled={!editable} aria-label={cur || '—'} value={cur} onChange={(e) => saveCell(r, key, e.target.value)} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default">
        <option value="" disabled={AUTO_KEYS.includes(key) && hasSteps(r)}>—</option>
        {key === 'wd_step' && WD_STEPS_BY_PROCESS[s(r, 'wd_process')] ? (
          <>
            <optgroup label={WD_STEP_GROUP_MATCH}>
              {list.filter((o) => WD_STEPS_BY_PROCESS[s(r, 'wd_process')].includes(o)).map((o) => <option key={o}>{o}</option>)}
            </optgroup>
            <optgroup label={WD_STEP_GROUP_OTHER}>
              {list.filter((o) => !WD_STEPS_BY_PROCESS[s(r, 'wd_process')].includes(o)).map((o) => <option key={o}>{o}</option>)}
            </optgroup>
          </>
        ) : (
          list.map((o) => <option key={o}>{o}</option>)
        )}
      </select>
      </div>
    );
  };

  const cellText = (r: CandidateRecord, key: string) => {
    // Ô Pending Ai? cần danh sách gợi ý tên, chỉ input mới có; các ô khác dùng textarea để tự xuống dòng.
    const Tag = (key === 'pending_at' && canEditRow(r) ? 'input' : 'textarea') as 'input';
    const field = (
    <Tag
      {...(Tag === 'input' ? { list: 'wd-pending-suggest' } : { rows: 1 })}
      defaultValue={s(r, key)}
      title={s(r, key)}
      key={`${r.id}-${key}-${r.row_version}-${s(r, key)}`}
      disabled={!canEditRow(r)}
      placeholder={canEditRow(r) ? '—' : ''}
      onBlur={(e) => saveCell(r, key, e.target.value.trim())}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
      className={Tag === 'input' ? `peer ${cellCls} !absolute inset-0 h-full opacity-0 focus:opacity-100` : cellCls}
    />
    );
    if (Tag !== 'input') return field;
    // Input không tự xuống dòng: hiện chữ riêng cho đủ tên, input trong suốt đè lên, chỉ hiện khi đang gõ.
    return (
      <div className="relative">
        {field}
        <span aria-hidden className="block min-h-6 px-1 py-1 border border-transparent leading-tight break-words peer-focus:invisible">
          {s(r, key) || <span className="text-slate-400">—</span>}
        </span>
      </div>
    );
  };

  /** Nút mở checklist WD của hồ sơ: hiện số bước xong trên tổng và giai đoạn đang chạy. */
  const progressCell = (r: CandidateRecord) => {
    const p = progress.get(Number(r.id));
    const stage = p?.cur_stage ? WD_STAGES.find((g) => g.id === p.cur_stage) : undefined;
    return (
      <button
        type="button"
        onClick={() => setOpenRow(r)}
        title={stage ? `${stage.id}. ${stage.name}` : undefined}
        className={`inline-flex max-w-full items-center justify-center gap-x-0.5 h-6 px-1 overflow-hidden whitespace-nowrap rounded text-[10px] font-bold border ${
          p ? 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
        }`}
      >
        <ListChecks className="w-3 h-3 shrink-0" />
        {p ? (
          <>
            <span className="font-mono-tabular">{p.done + p.cut_off}/{WD_STEPS.length}</span>
            {stage && <span>·G{stage.id}</span>}
          </>
        ) : (
          'Mở'
        )}
      </button>
    );
  };

  const chipDefs = [
    { k: '', label: 'Tất cả', n: counts.total, stripe: 'border-l-slate-800' },
    { k: 'In-Progress', label: 'In-Progress', n: counts['In-Progress'], stripe: 'border-l-sky-500' },
    { k: 'Done', label: 'Done', n: counts.Done, stripe: 'border-l-emerald-500' },
    { k: 'Cut-off', label: 'Cut-off', n: counts['Cut-off'], stripe: 'border-l-slate-500' },
    { k: NONE, label: 'Chưa cập nhật', n: counts[NONE], stripe: 'border-l-amber-400' },
  ];

  // Bảng vừa bề ngang màn hình (không kéo qua lại): chia cột theo %, chữ dài tự xuống dòng.
  const COLS = [2.2, 4.8, 5.8, 6, 4.4, 5.8, 5.6, 5.8, 5.2, 4.8, 5, 6.2, 7.8, 7.2, 6, 6.8, 5.2, 5.4];

  const List = (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {chipDefs.map((c) => (
          <button
            key={c.k || 'all'}
            type="button"
            onClick={() => setFStatus(c.k)}
            className={`inline-flex items-center gap-3 h-11 pl-4 pr-3 rounded-xl border-l-[5px] ${c.stripe} text-[14px] font-extrabold bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08)] ${fStatus === c.k ? 'ring-2 ring-slate-800' : 'hover:bg-slate-50'}`}
          >
            {c.label}
            <span className="inline-flex items-center justify-center min-w-[30px] h-6 px-2 rounded-full bg-slate-100 text-slate-700 text-[12px]">{c.n}</span>
          </button>
        ))}
      </div>
      {saveError && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-[13px] text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {saveError}
        </div>
      )}
      {selected.length > 0 && (
        <div data-tour="wd-bulk" className={`${card} p-3 flex flex-wrap items-center gap-3`}>
          <span className="text-[13px] font-bold text-slate-800">Đã chọn {selected.length} hồ sơ</span>
          <select className={selectCls} value={bulkStage} onChange={(e) => setBulkStage(e.target.value)}>
            <option value="">Chọn giai đoạn</option>
            {WD_STAGES.map((g) => <option key={g.id} value={g.id}>{`${g.id}. ${g.name}`}</option>)}
          </select>
          <button
            type="button"
            onClick={bulkDone}
            disabled={!bulkStage || bulkBusy}
            className="h-10 px-4 text-[13px] font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {bulkBusy ? 'Đang lưu...' : 'Đặt Done'}
          </button>
          <button type="button" onClick={() => setSel(new Set())} className="h-10 px-3 text-[13px] text-slate-600 hover:underline">Bỏ chọn</button>
        </div>
      )}
      {bulkMsg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-[13px] text-emerald-800">{bulkMsg}</div>}
      <div data-tour="wd-list" ref={listFit.ref} style={listFit.style} className={`${card} overflow-auto`}>
<ColumnTools id="follow_wd">
        <table className="w-full min-w-[1100px] table-fixed text-[11px] break-words border-separate border-spacing-0 [font-family:Arial,sans-serif] [&_td]:border-r [&_td]:border-b [&_td]:border-slate-300 [&_th]:border-r [&_th]:border-b [&_th]:border-slate-300">
          {/* Màu tiêu đề như tab Follow WD bên Sheet: cột A-H xanh, cột I-P đỏ. */}
          <colgroup>
            {COLS.map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}
          </colgroup>
          <thead className="sticky top-0 z-10 text-white">
            <tr>
              <th className="px-1 py-2 bg-[#1C4587]">
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả hồ sơ của tôi"
                  checked={allPicked}
                  disabled={selectable.length === 0}
                  onChange={() => setSel(allPicked ? new Set() : new Set(selectable))}
                />
              </th>
              {['Emp ID', 'Name', 'Position', 'Site', 'OBD', 'Emp_STT', 'Attrition_Date', 'TA'].map((h) => (
                <th key={h} className="text-left px-1 py-2 font-bold bg-[#1C4587]">
                  {/* Cột hẹp: chỉ cho ngắt sau dấu gạch dưới, không cắt giữa chữ. */}
                  {h.includes('_') ? <>{h.slice(0, h.indexOf('_') + 1)}<wbr />{h.slice(h.indexOf('_') + 1)}</> : h}
                </th>
              ))}
              {['Tình trạng ký HĐTV', 'Tình trạng chi lương', 'Quy trình', 'Bước', 'WD Status', 'Pending Ai?', 'Deadline', 'Note'].map((h) => (
                <th key={h} className="text-left px-1 py-2 font-bold bg-[#990000]">{h}</th>
              ))}
              <th className="text-left px-1 py-2 font-bold bg-[#1C4587]">Checklist WD</th>
            </tr>
          </thead>
          <tbody>
            {listRows.map((r) => {
              const st = statusOf(r);
              const overdue = st === 'In-Progress' && dmyToNum(s(r, 'wd_deadline')) > 0 && dmyToNum(s(r, 'wd_deadline')) < todayNum();
              return (
                <tr key={r.id} className="group hover:bg-slate-50/60">
                  <td className="px-1 py-1 text-center">
                    {canEditRow(r) && <input type="checkbox" aria-label="Chọn hồ sơ" checked={sel.has(Number(r.id))} onChange={() => toggleOne(Number(r.id))} />}
                  </td>
                  <td className="px-1 py-1">
                    {s(r, 'emp_id') || <span className="text-slate-500">{s(r, 'candidate_code')}</span>}
                  </td>
                  <td className="px-1 py-1">{s(r, 'full_name')}</td>
                  <td className="px-1 py-1">{slashBreak(s(r, 'position'))}</td>
                  <td className="px-1 py-1">{s(r, 'site')}</td>
                  <td className="px-1 py-1 whitespace-nowrap tabular-nums">{s(r, 'ob_date')}</td>
                  <td className="px-1 py-1">
                    {s(r, 'emp_status')}
                  </td>
                  <td className="px-1 py-1 whitespace-nowrap tabular-nums">{s(r, 'attrition_date')}</td>
                  <td className="px-1 py-1">{s(r, 'pic')}</td>
                  <td className="px-0.5 py-0.5">{cellSelect(r, 'contract_sign_status')}</td>
                  <td className="px-0.5 py-0.5">{cellSelect(r, 'salary_pay_status')}</td>
                  <td className="px-0.5 py-0.5">{cellSelect(r, 'wd_process')}</td>
                  <td className="px-0.5 py-0.5">{cellSelect(r, 'wd_step')}</td>
                  <td className="px-0.5 py-0.5">
                    {canEditRow(r) ? (
                      <select
                        value={s(r, 'wd_status')}
                        onChange={(e) => saveCell(r, 'wd_status', e.target.value)}
                        className={`w-full h-6 px-1 text-center appearance-none rounded-full text-[11px] font-bold border-0 focus:outline-none cursor-pointer ${STATUS_PILL[st]}`}
                      >
                        <option value="" disabled={hasSteps(r)}>{NONE}</option>
                        {WD_STATUSES.map((o) => <option key={o}>{o}</option>)}
                      </select>
                    ) : (
                      <span className={`block whitespace-nowrap rounded-full px-1 py-0.5 text-center text-[10px] font-bold ${STATUS_PILL[st]}`}>{st}</span>
                    )}
                  </td>
                  <td className="px-0.5 py-0.5">{cellText(r, 'pending_at')}</td>
                  <td className={`px-0.5 py-0.5 ${overdue ? 'bg-red-50' : ''}`}>{cellText(r, 'wd_deadline')}</td>
                  <td className="px-0.5 py-0.5">{cellText(r, 'wd_note')}</td>
                  <td className="px-0.5 py-0.5">{progressCell(r)}</td>
                </tr>
              );
            })}
            {listRows.length === 0 && (
              <tr><td colSpan={18} className="px-4 py-10 text-center text-slate-500">Chưa có ai ở trạng thái Joined khớp bộ lọc.</td></tr>
            )}
          </tbody>
        </table>
</ColumnTools>
      </div>
      <p className="text-[12px] text-slate-500">Sửa trực tiếp trong bảng, tự lưu khi chọn hoặc rời ô. Ô đỏ nhạt là Deadline đã quá hạn mà chưa xong. {user.role === 'admin' ? 'Admin sửa được mọi hồ sơ, chỉ nên dùng khi cần gấp.' : 'Chỉ sửa được người do bạn phụ trách.'}</p>
      <p className="text-[12px] text-slate-500">Bấm nút Checklist WD để đánh dấu từng bước Workday. Chọn Bước hoặc WD Status ngay trong bảng thì checklist tự đánh dấu theo.</p>
    </div>
  );

  const tabs: { id: SubTab; label: string }[] = [
    { id: 'overview', label: 'Tổng quan' },
    { id: 'remind', label: 'Nhắc việc' },
    { id: 'list', label: 'Danh sách' },
  ];

  const activeFilters = [fSite, fTa, fMonth, fEmp, fPending, fStep].filter(Boolean).length;
  const fit = sub === 'overview';
  const btn = 'inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-[10px] whitespace-nowrap transition-colors';

  return (
    <div ref={rootRef} className={fit ? 'xl:h-[var(--wd-fit)]' : 'overflow-x-auto'} style={{ '--wd-fit': fitHeight ? `${fitHeight}px` : 'auto' } as React.CSSProperties}>
      <div className={fit ? 'flex flex-col gap-3 xl:h-full' : 'space-y-4'}>
        <datalist id="wd-pending-suggest">
          {pendingSuggestions.map((n) => <option key={n} value={n} />)}
        </datalist>

        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-[19px] font-bold text-[#10205E]">Theo dõi WD</h2>
          <div data-tour="wd-tabs" className="inline-flex gap-0.5 rounded-[10px] bg-[#E8ECF8] p-[3px]">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSub(t.id)}
                className={`px-3.5 h-[30px] text-xs font-semibold rounded-lg transition-colors ${sub === t.id ? 'bg-[#10205E] text-white' : 'text-[#5A6788] hover:text-[#10205E]'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <label className="ml-auto flex h-9 w-full items-center gap-2 rounded-full border border-[#DCE2EE] bg-white px-3.5 focus-within:border-[#10205E] sm:w-64">
            <Search className="w-4 h-4 shrink-0 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm Emp ID, họ tên, vị trí, site, ghi chú..."
              className="w-full min-w-0 bg-transparent text-xs outline-none"
            />
          </label>
          <select
            value={fPeriod}
            onChange={(e) => setFPeriod(e.target.value)}
            aria-label="Kỳ lương"
            className={`${btn} text-[#10205E] bg-[#F1F4FA] hover:bg-[#E8ECF8]`}
          >
            {periods.map((k) => <option key={k} value={k} data-no-i18n>{payPeriodLabel(k)}</option>)}
            <option value="">Tất cả kỳ lương</option>
          </select>
          <button
            type="button"
            data-tour="wd-filters"
            aria-expanded={showFilters}
            onClick={() => setShowFilters((v) => !v)}
            className={`${btn} text-[#10205E] ${showFilters ? 'bg-[#E8ECF8] ring-1 ring-[#10205E]' : 'bg-[#F1F4FA] hover:bg-[#E8ECF8]'}`}
          >
            <Filter className="w-3.5 h-3.5" /> Bộ lọc
            {activeFilters > 0 && (
              <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-[#10205E] px-1 text-[11px] text-white" data-no-i18n>{activeFilters}</span>
            )}
          </button>
          {sub === 'overview' && (
            <button type="button" onClick={() => setShowMore(true)} className={`${btn} text-[#10205E] bg-[#F1F4FA] hover:bg-[#E8ECF8]`}>Xem thêm</button>
          )}
          <button
            type="button"
            onClick={load}
            disabled={loading}
            title={updatedAt ? `Cập nhật ${updatedAt} · ${rows.length} dòng` : undefined}
            className={`${btn} bg-[#10205E] text-white hover:bg-[#1B2F7A] disabled:opacity-50`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Tải lại
          </button>
        </div>

        {error && <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-[13px] text-red-800">{error}</div>}
        {showFilters && Filters}
        {showMore && (
          <div className="fixed inset-0 z-40 flex items-start justify-center bg-slate-900/40 p-4 overflow-y-auto" onClick={() => setShowMore(false)}>
            <div className="w-full max-w-6xl bg-[#F5F8FA] rounded-2xl shadow-xl my-6" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-3 px-5 py-3 border-b border-slate-200">
                <div className="text-sm font-extrabold text-[#10205E]">Chi tiết Follow WD</div>
                <button type="button" onClick={() => setShowMore(false)} className="ml-auto p-1.5 rounded-full hover:bg-slate-200" aria-label="Close">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4">{Details}</div>
            </div>
          </div>
        )}
        {remindPopup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => setRemindPopup(null)}>
            <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-3 px-5 py-3 border-b border-slate-200">
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 truncate">Tin nhắn nhắc việc: {remindPopup.person}</div>
                  <div className="text-xs text-emerald-700 inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Đã copy vào clipboard, dán vào Zalo hoặc email</div>
                </div>
                <button type="button" onClick={() => setRemindPopup(null)} className="ml-auto p-1.5 rounded-full hover:bg-slate-100" aria-label="Close">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3">
                <textarea
                  value={remindPopup.text}
                  onChange={(e) => setRemindPopup({ ...remindPopup, text: e.target.value })}
                  rows={10}
                  className="w-full text-[13px] border border-slate-200 rounded-xl p-3 focus:outline-none focus:border-blue-500"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => copy(remindPopup.person, remindPopup.text)} className="inline-flex items-center gap-2 h-10 px-4 text-[13px] font-bold border border-slate-200 rounded-full hover:bg-slate-50">
                    {copied === remindPopup.person ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    {copied === remindPopup.person ? 'Đã copy' : 'Copy lại'}
                  </button>
                  <button type="button" onClick={() => setRemindPopup(null)} className="h-10 px-4 text-[13px] font-bold rounded-full bg-slate-800 text-white hover:bg-slate-900">Đóng</button>
                </div>
              </div>
            </div>
          </div>
        )}
        {openRow && (
          <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 overflow-y-auto" onClick={closeChecklist}>
            <div className="w-full max-w-3xl bg-slate-50 rounded-2xl shadow-xl my-6" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-3 px-5 py-3 border-b border-slate-200">
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 truncate">{s(openRow, 'full_name')}</div>
                  <div className="text-xs text-slate-500">{s(openRow, 'emp_id') || s(openRow, 'candidate_code')} · {s(openRow, 'position')} · {s(openRow, 'site')}</div>
                </div>
                <button type="button" onClick={closeChecklist} className="ml-auto p-1.5 rounded-full hover:bg-slate-200" aria-label="Close">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4">
                <WdStepsPanel
                  key={String(openRow.id)}
                  candidateId={Number(openRow.id)}
                  canEdit={canEditRow(openRow)}
                  onSummary={(sum) => onChecklistChange(openRow, sum)}
                />
              </div>
            </div>
          </div>
        )}
        {loading && rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">Đang tải dữ liệu Follow WD...</div>
        ) : sub === 'overview' ? (
          <div className="xl:min-h-0 xl:flex-1">
            <FollowWdDashboard rows={filtered} openSteps={openFiltered} stageN={stageN} stepRows={stepRows} onShowAll={() => setShowMore(true)} />
          </div>
        ) : sub === 'remind' ? (
          Remind
        ) : (
          List
        )}
      </div>
    </div>
  );
};
