// Chuyển từ OLD/src/components/FollowWdView.tsx (M5-3). Chỉ đổi import: danh sách = RPC list_candidates (lọc OB Joined),
// lưu ô = Edge records-save (patch, kiểm row_version). Giao diện giữ nguyên.
import { DataTable, type DataColumn } from './DataTable.tsx';
import React, { useCallback, useEffect, useMemo, useState, useRef, useLayoutEffect } from 'react';
import { Filter, RefreshCw, Copy, Check, Search, Calendar, User, GitBranch, MapPin, Users, Ban, ListChecks } from 'lucide-react';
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
import { Drawer, Modal, confirmDialog } from './overlay.tsx';
import { BTN, AREA, Loading, H, SEG, segBtn, FIELD_BASE, Banner, BulkBar, CARD, LINK_BTN, type SortState } from './ui.tsx';
import { HeadMenu, PickCell, UndoBar, type PickGroup, type UndoItem } from './WdGrid.tsx';
import { compareCells } from '../lib/tableSort.ts';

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
/** 28/12/2026 -> 28/12/26 cho cột hẹp; rê chuột vẫn thấy đủ năm. */
const shortDate = (v: string): string => v.replace(/^(\d{2}\/\d{2}\/)\d{2}(\d{2})$/, '$1$2');
function todayNum(): number {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

// Cột của tab Danh sách -> trường dữ liệu. key "#i" giữ độ rộng và cột ẩn đã lưu từ trước.
const WD_FIELD: Record<string, string> = {
  '#1': 'emp_id', '#2': 'full_name', '#3': 'position', '#4': 'site', '#5': 'ob_date', '#6': 'emp_status', '#7': 'attrition_date', '#8': 'pic',
  '#9': 'contract_sign_status', '#10': 'salary_pay_status', '#11': 'wd_process', '#12': 'wd_step', '#13': 'wd_status', '#14': 'pending_at', '#15': 'wd_deadline', '#16': 'wd_note', '#17': 'checklist',
};
const WD_COLS = Object.keys(WD_FIELD);
const STATUS_COL = '#13';
const DATE_FIELDS = ['ob_date', 'attrition_date', 'wd_deadline'];

// Màu ô WD Status như tab Follow WD bên Sheet.
const STATUS_PILL: Record<string, string> = {
  'In-Progress': 'bg-polo text-brand',
  Done: 'bg-[#11734B] text-white',
  'Cut-off': 'bg-charcoal text-white',
  [NONE]: 'bg-ice text-slate-600',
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
      className={`inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-full text-xs font-bold ${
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
  // Bản mới nhất của các dòng, để các lần lưu nối tiếp nhau dùng đúng row_version.
  const rowsRef = useRef<CandidateRecord[]>([]);
  const putRows = useCallback((next: CandidateRecord[]) => { rowsRef.current = next; setRows(next); }, []);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sub, setSub] = useState<SubTab>('list');
  const [showFilters, setShowFilters] = useState(false);
  const [showMore, setShowMore] = useState(false);
  // Tab Tổng quan vừa một màn hình (từ xl): cao bằng phần còn lại của cửa sổ.
  const rootRef = useRef<HTMLDivElement>(null);
  const listFit = useFitHeight(32);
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
  // Lọc và sắp xếp ngay trên tiêu đề cột của tab Danh sách ('' = ô trống).
  const [colF, setColF] = useState<Record<string, string[]>>({});
  const [sort, setSort] = useState<SortState<string> | null>(null);
  const setCol = (key: string, v: string[]) => setColF((prev) => ({ ...prev, [key]: v }));
  // Tăng sau mỗi lần tải: chỉ lúc đó, hoặc khi đổi bộ lọc / sắp xếp, bảng mới xếp lại dòng.
  const [stamp, setStamp] = useState(0);
  const [undo, setUndo] = useState<UndoItem | null>(null);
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
  /** Tiến độ từng bước tải lỗi: các khối theo bước đang thiếu số, không phải bằng 0. */
  const [stepsDown, setStepsDown] = useState(false);
  const loadedIds = useRef<number[] | undefined>(undefined);
  const refreshOpenSteps = useCallback(async () => {
    const seq = loadSeq.current;
    const [open, all] = await Promise.all([
      wdService.openSteps({ currentPeriodOnly: !!loadedIds.current }).catch(() => null),
      wdService.allSteps(loadedIds.current).catch(() => null),
    ]);
    if (seq !== loadSeq.current) return;
    setStepsDown(!open || !all);
    setOpenSteps(open ?? []);
    setAllSteps(all ?? []);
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
      putRows(all);
      setStamp((n) => n + 1);
      // chưa có migration 0051 hoặc lỗi mạng: vẫn dùng được các ô WD cũ
      const [prog] = await Promise.all([wdService.progress(ids).catch(() => new Map<number, WdProgress>()), refreshOpenSteps()]);
      if (seq !== loadSeq.current) return;
      setProgress(prog);
      setStamp((n) => n + 1);
      const d = new Date();
      setUpdatedAt(`${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được dữ liệu Follow WD.');
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [refreshOpenSteps, needAll, thisPeriod, putRows]);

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

  const onChecklistChange = (rec: CandidateRecord, sum: WdSummary) => {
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
      putRows(rowsRef.current.map((x) => (x.id === rec.id ? { ...x, wd_status: sum.status, wd_process: sum.process, wd_step: sum.step, pending_at: sum.pending_at } : x)));
    }
  };

  const latest = (id: CandidateRecord['id']) => rowsRef.current.find((x) => x.id === id);

  /** Lưu một phần hồ sơ; false = lỗi (đã báo trên màn hình). */
  const savePatch = async (row: CandidateRecord, patch: Record<string, string>): Promise<boolean> => {
    setSaveError('');
    try {
      const res = await dataService.updateCandidate(row.id, { ...patch, row_version: (latest(row.id) ?? row).row_version });
      putRows(rowsRef.current.map((x) => (x.id === row.id ? res.candidate : x)));
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setSaveError(`Hồ sơ ${s(row, 'emp_id') || s(row, 'candidate_code')} vừa được người khác sửa. Đã tải lại dữ liệu mới.`);
        load();
      } else {
        setSaveError(e instanceof Error ? e.message : 'Không lưu được thay đổi.');
      }
      return false;
    }
  };

  // Lưu lần lượt từng ô: sửa nhanh hai ô liền nhau không tự đụng row_version của chính mình.
  const enqueue = (job: () => Promise<void>) => {
    saveQueue.current = saveQueue.current.then(job, job);
    return saveQueue.current;
  };
  const offerUndo = (row: CandidateRecord, label: string, run: () => Promise<void>) =>
    setUndo((prev) => ({ id: (prev?.id ?? 0) + 1, name: s(row, 'full_name'), label, run: () => enqueue(run) }));

  const syncChecklist = async (row: CandidateRecord) => {
    onChecklistChange(row, summarizeWd(await wdService.listSteps(Number(row.id))));
    refreshOpenSteps();
  };

  const saveCell = (from: CandidateRecord, key: string, value: string, label: string) => enqueue(async () => {
    const row = latest(from.id) ?? from;
    if (value === s(row, key)) return;
    const before = s(row, key);
    const saveOne = async () => {
      if (await savePatch(row, { [key]: value })) offerUndo(row, label, async () => { await savePatch(row, { [key]: before }); });
    };
    if (!AUTO_KEYS.includes(key)) return saveOne();
    setSaveError('');
    const id = Number(row.id);
    try {
      const steps = await wdService.listSteps(id);
      if (!steps.length) return await saveOne();
      if (!value && key !== 'pending_at') return; // không xoá checklist từ bảng
      const plan = planWdTableEdit(steps, { status: s(row, 'wd_status'), process: s(row, 'wd_process'), step: s(row, 'wd_step') }, key as WdAutoKey, value);
      if (plan.done.length) await wdService.saveSteps(id, plan.done, 'Done');
      if (plan.cutOff.length) await wdService.saveSteps(id, plan.cutOff, 'Cut-off');
      if (plan.one) await wdService.saveStep(id, plan.one.key, { status: plan.one.status, pending_at: plan.one.pending_at });
      for (const k of plan.clear) await wdService.clearStep(id, k);
      const touched = [...new Set([...plan.done, ...plan.cutOff, ...(plan.one ? [plan.one.key] : []), ...plan.clear])];
      if (touched.length) await syncChecklist(row);
      const patchKeys = Object.keys(plan.patch);
      if (patchKeys.length && !(await savePatch(row, plan.patch))) return;
      if (!touched.length && !patchKeys.length) return;
      offerUndo(row, label, async () => {
        try {
          // Trả đúng các bước vừa đổi về như trước; bước chưa có thì xóa dòng.
          for (const k of touched) {
            const old = steps.find((x) => x.step_key === k);
            if (old) await wdService.saveStep(id, k, { status: old.status, pending_at: old.pending_at, note: old.note });
            else await wdService.clearStep(id, k);
          }
          if (touched.length) await syncChecklist(row);
          if (patchKeys.length) await savePatch(row, Object.fromEntries(patchKeys.map((k) => [k, s(row, k)])));
        } catch (e) {
          setSaveError(e instanceof Error ? e.message : 'Không hoàn tác được thay đổi.');
          load();
        }
      });
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Không lưu được thay đổi.');
      load();
    }
  });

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
  const selectCls = FIELD_BASE;
  const card = CARD;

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
      <span className="text-sm text-slate-500 ml-auto whitespace-nowrap">{filtered.length} / {rows.length} người</span>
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
          <span className="font-extrabold text-base text-slate-900">{title}</span>
          <span className="ml-auto text-xs font-semibold text-slate-500 bg-slate-100 rounded-full px-3 py-1">{data.length} nhóm</span>
        </div>
        <div className="h-[330px] overflow-y-auto overflow-x-auto">
          <table className="tbl w-full min-w-[400px] table-fixed">
            <colgroup>
              <col />
              <col className={bars ? 'w-[130px]' : 'w-[52px]'} />
              <col className="w-[88px]" />
              <col className="w-[52px]" />
              <col className="w-[64px]" />
            </colgroup>
            <thead className="sticky top-0 z-[1]">
              <tr className={`${t.head} text-xs`}>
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
          <h3 className={H.card}>Tình trạng hồ sơ</h3>
          <p className="text-xs text-slate-500">Mỗi người Joined được tính một lần, theo trạng thái WD tổng thể của hồ sơ.</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 lg:gap-4">
          {kpis.map((c) => (
            <div key={c.label} className={`${card} border-t-[5px] ${c.top} px-5 py-4`}>
              <div className={`text-[36px] leading-none font-extrabold ${c.num}`}>{c.n}</div>
              <div className="text-sm font-bold text-slate-800 mt-2">{c.label}</div>
              <div className="text-xs text-slate-500 h-4">{c.sub}</div>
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
          <h3 className={H.card}>Tiến độ theo giai đoạn Workday</h3>
          <p className="text-xs text-slate-500">Mỗi người được tính riêng ở từng giai đoạn, nên một người có thể xuất hiện ở nhiều giai đoạn.</p>
        </div>
        <div className={`${card} overflow-hidden`}>
          <table className="tbl w-full">
            <thead>
              <tr className="bg-slate-50 text-slate-600 text-xs">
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
                  <td className="px-3 py-3 text-center text-xl font-extrabold text-sky-600 font-mono-tabular">{stageN[g.id].inProgress}</td>
                  <td className="px-3 py-3 text-center text-xl font-extrabold text-emerald-600 font-mono-tabular">{stageN[g.id].done}</td>
                  <td className="px-3 py-3 text-center text-xl font-extrabold text-slate-500 font-mono-tabular">{stageN[g.id].cutOff}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className={`${card} border-t-[4px] ${TINT.fuchsia.top} overflow-hidden`}>
        <div className="px-5 pt-4 pb-3 flex items-center gap-3">
          <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${TINT.fuchsia.icon}`}><ListChecks className="w-5 h-5" /></span>
          <span className="font-extrabold text-base text-slate-900">Bước WD đang chờ</span>
          <span className="ml-auto text-xs font-semibold text-slate-500 bg-slate-100 rounded-full px-3 py-1">{stepRows.length} bước</span>
        </div>
        <div className="max-h-[330px] overflow-auto">
          <table className="tbl w-full">
            <thead className="sticky top-0 z-[1]">
              <tr className={`${TINT.fuchsia.head} text-xs`}>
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
            <span className="font-extrabold text-base text-slate-900">Không chi lương</span>
            <span className="ml-auto text-xs font-semibold text-slate-500 bg-slate-100 rounded-full px-3 py-1">{noPay.length} người</span>
          </div>
          <div className="px-5 pb-4 text-sm text-slate-600 space-y-2 h-[330px] overflow-y-auto overflow-x-hidden">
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
      <p className="text-sm text-slate-500">Card bên dưới = từng bước WD đang In-Progress, gom theo người chờ xử lý bước đó (Done và Cut-off không nhắc). Một ứng viên có nhiều bước mở thì hiện ở nhiều card. Bấm "Copy tin nhắn nhắc" rồi dán vào Zalo hoặc email.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 auto-rows-fr">
        {reminders.map(([person, list]) => (
          <div key={person} className={`${card} border-t-[4px] border-t-sky-500 p-5 flex flex-col min-w-0`}>
            <div className="flex items-center gap-2">
              <div className="font-extrabold text-base text-slate-900 truncate" title={person}>{person}</div>
              <span className="ml-auto shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-full bg-sky-100 text-sky-700 text-sm font-extrabold">{list.length}</span>
            </div>
            <div className="mt-3 text-sm space-y-1.5 flex-1 min-h-[120px]">
              {list.slice(0, 4).map(({ rec: r, step, days }, i) => {
                const overdue = dmyToNum(s(r, 'wd_deadline')) > 0 && dmyToNum(s(r, 'wd_deadline')) < todayNum();
                return (
                  <div key={`${r.id}-${i}`} className="truncate" title={step}>
                    <span className="font-mono-tabular font-bold text-slate-900">{s(r, 'emp_id') || s(r, 'candidate_code')}</span>{' '}
                    <span className="text-slate-500">{s(r, 'full_name')}</span>
                    {step && <span className="block text-xs text-slate-500 truncate">{step}{days !== null && days > 0 ? ` · ${days} ngày` : ''}</span>}
                    {overdue && <span className="ml-1.5 text-xs font-bold text-red-600 bg-red-50 rounded-sm px-1">quá hạn</span>}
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
              className={`${BTN.outline} mt-4`}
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
  /** Giá trị của một cột, dùng để lọc và đếm trên tiêu đề. */
  const colValue = (r: CandidateRecord, col: string): string => {
    if (col === '#1') return s(r, 'emp_id') || s(r, 'candidate_code');
    if (col === '#17') {
      const p = progress.get(Number(r.id));
      return p ? `${p.done + p.cut_off}/${WD_STEPS.length}` : '';
    }
    return s(r, WD_FIELD[col]);
  };
  const passCols = (r: CandidateRecord, skip = '') => WD_COLS.every((c) => c === skip || !colF[c]?.length || colF[c].includes(colValue(r, c)));
  const sortValue = (r: CandidateRecord, col: string): unknown => {
    if (col === '#17') { const p = progress.get(Number(r.id)); return p ? p.done + p.cut_off : null; }
    return DATE_FIELDS.includes(WD_FIELD[col]) ? dmyToNum(s(r, WD_FIELD[col])) || null : colValue(r, col);
  };
  const headOptions = (col: string) => {
    const n = new Map<string, number>();
    for (const r of rows) if (inPayPeriod(s(r, 'ob_date_iso'), fPeriod, thisPeriod)) n.set(colValue(r, col), 0);
    for (const v of colF[col] ?? []) n.set(v, 0);
    for (const r of filtered) if (passCols(r, col)) n.set(colValue(r, col), (n.get(colValue(r, col)) ?? 0) + 1);
    const num = (v: string) => (DATE_FIELDS.includes(WD_FIELD[col]) ? dmyToNum(v) : 0);
    return [...n].map(([value, count]) => ({ value, count })).sort((a, b) => Number(!a.value) - Number(!b.value) || num(a.value) - num(b.value) || a.value.localeCompare(b.value, 'vi', { numeric: true }));
  };

  // Thứ tự dòng chỉ tính lại khi đổi bộ lọc, đổi sắp xếp hoặc tải lại: đang nhập thì dòng không nhảy chỗ hay biến mất, như bên Sheet.
  const viewIds = useMemo(() => {
    const base = filtered.filter((r) => passCols(r));
    const rank = (r: CandidateRecord) => ({ 'In-Progress': 0, [NONE]: 1, Done: 2, 'Cut-off': 3 }[statusOf(r)] ?? 4);
    const due = (r: CandidateRecord) => dmyToNum(s(r, 'wd_deadline')) || 99999999;
    base.sort(sort ? (a, b) => compareCells(sortValue(a, sort.key), sortValue(b, sort.key), sort.dir) : (a, b) => rank(a) - rank(b) || due(a) - due(b));
    return base.map((r) => r.id);
  }, [stamp, fPeriod, fSite, fTa, fMonth, fEmp, fPending, fStep, fStep ? idsWithStep : null, q, colF, sort]);
  const listRows = useMemo(() => {
    const byId = new Map(rows.map((r) => [r.id, r]));
    return viewIds.flatMap((id) => byId.get(id) ?? []);
  }, [viewIds, rows]);
  const statusCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of filtered) if (passCols(r, STATUS_COL)) { c.all = (c.all ?? 0) + 1; c[s(r, 'wd_status')] = (c[s(r, 'wd_status')] ?? 0) + 1; }
    return c;
  }, [filtered, colF, progress]);

  // Chỉ tick được hồ sơ của chính mình; hồ sơ bị lọc ẩn thì không còn được tính.
  const selectable = useMemo(() => listRows.filter(canEditRow).map((r) => Number(r.id)), [listRows, user]);
  const selected = useMemo(() => selectable.filter((id) => sel.has(id)), [selectable, sel]);
  const bulkDone = async () => {
    const stage = WD_STAGES.find((g) => String(g.id) === bulkStage);
    if (!stage || !selected.length || bulkBusy) return;
    if (!(await confirmDialog(`Đặt Done giai đoạn "${stage.name}" cho ${selected.length} hồ sơ? Bước đã Done hoặc Cut-off được giữ nguyên.`))) return;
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

  const pickGroups = (r: CandidateRecord, key: string): PickGroup[] => {
    const opts = options(key);
    if (key !== 'wd_step') return [{ options: opts }];
    const own = WD_STEPS_BY_PROCESS[s(r, 'wd_process')];
    if (own) return [{ label: WD_STEP_GROUP_MATCH, options: opts.filter((o) => own.includes(o)) }, { label: WD_STEP_GROUP_OTHER, options: opts.filter((o) => !own.includes(o)) }];
    const stageOf = (o: string) => WD_STEPS.find((d) => d.step === o)?.stage;
    return [...WD_STAGES.map((g) => ({ label: `${g.id}. ${g.name}`, options: opts.filter((o) => stageOf(o) === g.id) })), { label: WD_STEP_GROUP_OTHER, options: opts.filter((o) => !stageOf(o)) }];
  };

  const cellSelect = (r: CandidateRecord, key: string, label: string) => (
    <PickCell label={label} value={s(r, key)} editable={canEditRow(r)} groups={() => pickGroups(r, key)} onPick={(v) => void saveCell(r, key, v, label)}
      clearable={!(AUTO_KEYS.includes(key) && hasSteps(r))} wide={key === 'wd_step' || key === 'wd_process'} />
  );

  /** Enter: xuống ô cùng cột ở dòng dưới. Mũi tên lên / xuống cũng vậy, trừ ô có danh sách gợi ý. */
  const moveCell = (e: React.KeyboardEvent<HTMLInputElement>, key: string) => {
    const step = e.key === 'Enter' ? 1 : key === 'pending_at' ? 0 : e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const el = e.currentTarget;
    const cells = [...(el.closest('tbody')?.querySelectorAll<HTMLInputElement>(`input[data-cell="${key}"]`) ?? [])];
    const next = cells[cells.indexOf(el) + step];
    if (next) next.focus(); else el.blur();
  };

  const cellText = (r: CandidateRecord, key: string, label: string) => {
    const show = key === 'wd_deadline' ? shortDate(s(r, key)) : s(r, key);
    const late = key === 'wd_deadline' && isOverdue(r) ? 'font-semibold text-bad' : '';
    if (!canEditRow(r)) return <span className={`px-1 ${late}`} title={s(r, key)}>{show}</span>;
    // Input không tự xuống dòng: hiện chữ riêng cho đủ, input đè lên và chỉ hiện khi đang gõ.
    return (
      <div title={s(r, key)} className={`relative flex min-h-5 items-center hover:bg-tint ${key === 'wd_deadline' ? 'whitespace-nowrap' : ''}`}>
      <input
        key={`${r.id}-${key}-${s(r, key)}`}
        defaultValue={s(r, key)}
        title={s(r, key)}
        data-cell={key}
        aria-label={`${label}, ${s(r, 'full_name')}`}
        list={key === 'pending_at' ? 'wd-pending-suggest' : undefined}
        onBlur={(e) => void saveCell(r, key, e.target.value.trim(), label)}
        onKeyDown={(e) => moveCell(e, key)}
        className={`absolute inset-0 h-full w-full min-w-0 border-0 bg-white px-1 text-2xs opacity-0 outline-none focus:opacity-100 focus:ring-2 focus:ring-inset focus:ring-brand [&::-webkit-calendar-picker-indicator]:!hidden ${late}`}
      />
      <span aria-hidden className={`min-w-0 flex-1 break-words px-1 ${late}`}>{show}</span>
      </div>
    );
  };

  /** Nút mở checklist WD của hồ sơ: hiện số bước xong trên tổng; rê chuột thấy giai đoạn đang chạy. */
  const progressCell = (r: CandidateRecord) => {
    const p = progress.get(Number(r.id));
    const stage = p?.cur_stage ? WD_STAGES.find((g) => g.id === p.cur_stage) : undefined;
    return (
      <button type="button" onClick={() => setOpenRow(r)} title={stage ? `${stage.id}. ${stage.name}` : 'Mở checklist WD'}
        className={`block w-full text-center font-semibold hover:underline ${p ? 'text-brand' : 'text-muted'}`}>
        {p ? `${p.done + p.cut_off}/${WD_STEPS.length}` : 'Mở'}
      </button>
    );
  };

  const statusTabs = [
    { v: null, label: 'Tất cả', n: statusCounts.all },
    ...WD_STATUSES.map((v) => ({ v: v as string, label: v as string, n: statusCounts[v] })),
    { v: '', label: 'Chưa cập nhật', n: statusCounts[''] },
  ];
  const statusOn = (v: string | null) => { const f = colF[STATUS_COL] ?? []; return v === null ? !f.length : f.length === 1 && f[0] === v; };

  // Màu tiêu đề như tab Follow WD bên Sheet: cột A-H xanh, cột I-P đỏ. px là tỉ lệ: 17 cột chia hết bề ngang màn hình (chừa 2.2% cho ô chọn), chữ dài tự xuống dòng.
  const WIDTH_SUM = 1211;
  const RED = 'bg-[#990000]';
  const isOverdue = (r: CandidateRecord) => statusOf(r) === 'In-Progress' && dmyToNum(s(r, 'wd_deadline')) > 0 && dmyToNum(s(r, 'wd_deadline')) < todayNum();
  const col = (key: string, title: string, px: number, cell: (r: CandidateRecord) => React.ReactNode, extra: Partial<DataColumn<CandidateRecord>> = {}, label?: React.ReactNode): DataColumn<CandidateRecord> => ({
    key, width: (px / WIDTH_SUM) * 97.8, cell, headClass: Number(key.slice(1)) > 8 ? RED : undefined,
    header: (
      <HeadMenu colKey={key} title={title} label={label} canHide={key !== '#2'} dir={sort?.key === key ? sort.dir : undefined} onSort={(dir) => setSort(dir ? { key, dir } : null)}
        options={() => headOptions(key)} value={colF[key]} onChange={(v) => setCol(key, v)} />
    ),
    ...extra,
  });
  const tip = (field: string) => (r: CandidateRecord) => ({ title: s(r, field) });
  const tight = () => ({ className: '!px-0.5' });
  // Mã, ngày, trạng thái ngắn: không ngắt giữa chữ.
  const oneLine = (field: string) => (r: CandidateRecord) => ({ title: s(r, field), className: 'whitespace-nowrap' });
  const flush = () => ({ className: '!p-0' });
  const listCols: DataColumn<CandidateRecord>[] = [
    col('#1', 'Emp ID', 57, (r) => s(r, 'emp_id') || <span className="text-muted">{s(r, 'candidate_code')}</span>, { pinned: 'soft', raw: true, cellProps: (r) => ({ title: colValue(r, '#1'), className: 'whitespace-nowrap' }) }),
    col('#2', 'Name', 84, (r) => s(r, 'full_name'), { pinned: true, raw: true, cellProps: tip('full_name') }),
    col('#3', 'Position', 80, (r) => s(r, 'position'), { pinned: 'soft', cellProps: tip('position') }),
    col('#4', 'Site', 76, (r) => s(r, 'site'), { cellProps: tip('site') }),
    col('#5', 'OBD', 54, (r) => shortDate(s(r, 'ob_date')), { cellProps: oneLine('ob_date') }),
    col('#6', 'Emp_STT', 58, (r) => s(r, 'emp_status'), { cellProps: oneLine('emp_status') }, <>Emp_<wbr />STT</>),
    col('#7', 'Attrition_Date', 66, (r) => shortDate(s(r, 'attrition_date')), { cellProps: oneLine('attrition_date') }, <>Attrition_<wbr />Date</>),
    col('#8', 'TA', 56, (r) => s(r, 'pic'), { cellProps: tip('pic') }),
    col('#9', 'Tình trạng ký HĐTV', 72, (r) => cellSelect(r, 'contract_sign_status', 'Tình trạng ký HĐTV'), { cellProps: tight }),
    col('#10', 'Tình trạng chi lương', 70, (r) => cellSelect(r, 'salary_pay_status', 'Tình trạng chi lương'), { cellProps: tight }),
    col('#11', 'Quy trình', 92, (r) => cellSelect(r, 'wd_process', 'Quy trình'), { cellProps: tight }),
    col('#12', 'Bước', 122, (r) => cellSelect(r, 'wd_step', 'Bước'), { cellProps: tight }),
    col('#13', 'WD Status', 77, (r) => (
      <PickCell label="WD Status" value={s(r, 'wd_status')} tone={s(r, 'wd_status') ? `font-semibold whitespace-nowrap ${STATUS_PILL[statusOf(r)] ?? ''}` : ''} editable={canEditRow(r)}
        groups={() => [{ options: [...WD_STATUSES] }]} onPick={(v) => void saveCell(r, 'wd_status', v, 'WD Status')} clearable={!hasSteps(r)} />
    ), { cellProps: tight }),
    col('#14', 'Pending Ai?', 65, (r) => cellText(r, 'pending_at', 'Pending Ai?'), { cellProps: flush }),
    col('#15', 'Deadline', 60, (r) => cellText(r, 'wd_deadline', 'Deadline'), { cellProps: flush }),
    col('#16', 'Note', 58, (r) => cellText(r, 'wd_note', 'Note'), { cellProps: flush }),
    col('#17', 'Checklist WD', 64, progressCell, { cellProps: flush }, 'Checklist'),
  ];

  const overdue = listRows.filter(isOverdue).length;
  const anyFilter = Boolean(q || fSite || fTa || fMonth || fEmp || fPending || fStep || sort || WD_COLS.some((c) => colF[c]?.length));
  const clearAll = () => { setQ(''); setFSite(''); setFTa(''); setFMonth(''); setFEmp(''); setFPending(''); setFStep(''); setColF({}); setSort(null); };

  const List = (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div role="group" aria-label="Lọc WD Status" className={SEG}>
          {statusTabs.map((c) => (
            <button key={c.label} type="button" aria-pressed={statusOn(c.v)} onClick={() => setCol(STATUS_COL, c.v === null ? [] : [c.v])} className={segBtn(statusOn(c.v))}>
              {c.label} <b className="ml-1 tabular-nums" data-no-i18n>{c.n ?? 0}</b>
            </button>
          ))}
        </div>
        {anyFilter && <button type="button" onClick={clearAll} className={`${LINK_BTN} text-xs`}>Xóa lọc</button>}
        <span aria-live="polite" className="ml-auto text-xs text-ink-soft">
          <b className="tabular-nums text-ink">{listRows.length}</b> <span>dòng</span>
          {overdue > 0 && <b className="ml-2 text-bad"><span className="tabular-nums">{overdue}</span> <span>quá hạn</span></b>}
        </span>
      </div>
      {saveError && (
        <Banner tone="error">{saveError}</Banner>
      )}
      {selected.length > 0 && (
        <div data-tour="wd-bulk">
        <BulkBar count={selected.length} onClear={() => setSel(new Set())}>
          <select className={selectCls} value={bulkStage} onChange={(e) => setBulkStage(e.target.value)}>
            <option value="">Chọn giai đoạn</option>
            {WD_STAGES.map((g) => <option key={g.id} value={g.id}>{`${g.id}. ${g.name}`}</option>)}
          </select>
          <button
            type="button"
            onClick={bulkDone}
            disabled={!bulkStage || bulkBusy}
            className={BTN.excel}
          >
            {bulkBusy ? 'Đang lưu...' : 'Đặt Done'}
          </button>
        </BulkBar>
        </div>
      )}
      {bulkMsg && <Banner tone="success">{bulkMsg}</Banner>}
      <div data-tour="wd-list" ref={listFit.ref} className="overflow-hidden rounded-md border border-line-strong bg-white">
        <DataTable<CandidateRecord>
          id="follow_wd"
          sheet
          dense
          quiet
          sort={{ by: sort?.key ?? '', dir: sort?.dir ?? 'asc', columns: WD_COLS, onSort: (key, dir) => setSort(key ? { key, dir } : null) }}
          rows={listRows}
          columns={listCols}
          rowKey={(r) => String(r.id)}
          selection={{
            can: canEditRow,
            has: (r) => sel.has(Number(r.id)),
            set: (rs, on) => setSel((prev) => { const n = new Set(prev); rs.forEach((r) => (on ? n.add(Number(r.id)) : n.delete(Number(r.id)))); return n; }),
            label: (r) => `Chọn hồ sơ ${s(r, 'full_name')}`,
            allLabel: 'Chọn tất cả hồ sơ của tôi',
          }}
          empty={{ kind: 'filtered', title: 'Chưa có ai ở trạng thái Joined khớp bộ lọc.' }}
          maxHeight={listFit.style.maxHeight ? `${listFit.style.maxHeight}px` : undefined}
        />
      </div>
      <p className="text-xs text-slate-500">Bấm tiêu đề cột để lọc, sắp xếp. Sửa ngay trên ô, tự lưu; Enter để xuống dòng dưới. {user.role === 'admin' ? 'Admin sửa được mọi hồ sơ, chỉ nên dùng khi cần gấp.' : 'Chỉ sửa được người do bạn phụ trách.'}</p>
      {undo && <UndoBar item={undo} onDone={() => setUndo(null)} />}
    </div>
  );

  const tabs: { id: SubTab; label: string }[] = [
    { id: 'overview', label: 'Tổng quan' },
    { id: 'remind', label: 'Nhắc việc' },
    { id: 'list', label: 'Danh sách' },
  ];

  const activeFilters = [fSite, fTa, fMonth, fEmp, fPending, fStep].filter(Boolean).length;
  const fit = sub === 'overview';

  return (
    <div ref={rootRef} className={fit ? 'xl:h-[var(--wd-fit)]' : 'overflow-x-auto'} style={{ '--wd-fit': fitHeight ? `${fitHeight}px` : 'auto' } as React.CSSProperties}>
      <div className={fit ? 'flex flex-col gap-3 xl:h-full' : 'space-y-4'}>
        <datalist id="wd-pending-suggest">
          {pendingSuggestions.map((n) => <option key={n} value={n} />)}
        </datalist>

        <div className="flex flex-wrap items-center gap-2">
          <h2 className={`${H.section} mr-2`}>Theo dõi WD</h2>
          <div data-tour="wd-tabs" className={SEG}>
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSub(t.id)}
                aria-pressed={sub === t.id}
                className={segBtn(sub === t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <label className="ml-auto flex h-9 w-full items-center gap-2 rounded-lg border border-line-strong bg-white px-3 focus-within:border-steel sm:w-64">
            <Search className="w-4 h-4 shrink-0 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm Emp ID, họ tên, vị trí, site, ghi chú..."
              className="w-full min-w-0 bg-transparent text-sm outline-none"
            />
          </label>
          <select
            value={fPeriod}
            onChange={(e) => setFPeriod(e.target.value)}
            aria-label="Kỳ lương"
            className={FIELD_BASE}
          >
            {periods.map((k) => <option key={k} value={k} data-no-i18n>{payPeriodLabel(k)}</option>)}
            <option value="">Tất cả kỳ lương</option>
          </select>
          <button
            type="button"
            data-tour="wd-filters"
            aria-expanded={showFilters}
            onClick={() => setShowFilters((v) => !v)}
            className={showFilters ? BTN.outlineOn : BTN.outline}
          >
            <Filter className="w-3.5 h-3.5" /> Bộ lọc
            {activeFilters > 0 && (
              <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-brand px-1 text-2xs text-white" data-no-i18n>{activeFilters}</span>
            )}
          </button>
          {sub === 'overview' && (
            <button type="button" onClick={() => setShowMore(true)} className={BTN.outline}>Xem thêm</button>
          )}
          <button
            type="button"
            onClick={load}
            disabled={loading}
            title={updatedAt ? `Cập nhật ${updatedAt} · ${rows.length} dòng` : undefined}
            className={BTN.primary}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Tải lại
          </button>
        </div>

        {error && <Banner tone="error" action={<button type="button" className={LINK_BTN} onClick={() => void load()}>Thử lại</button>}>{error}</Banner>}
        {!error && stepsDown && <Banner tone="error" action={<button type="button" className={LINK_BTN} onClick={() => void refreshOpenSteps()}>Thử lại</button>}>Không tải được tiến độ từng bước. Các số theo bước và giai đoạn đang thiếu.</Banner>}
        {showFilters && Filters}
        {showMore && (
          <Modal onClose={() => setShowMore(false)} title="Chi tiết Follow WD" size="2xl" align="top" bodyClassName="p-4" className="!bg-ice">
{Details}
</Modal>
        )}
        {remindPopup && (
          <Modal onClose={() => setRemindPopup(null)} title={<>Tin nhắn nhắc việc: {remindPopup.person}</>} subtitle={<span className="inline-flex items-center gap-1 text-emerald-700"><Check className="w-3.5 h-3.5" /> Đã copy vào clipboard, dán vào Zalo hoặc email</span>} bodyClassName="space-y-3 p-5">
<textarea
                  value={remindPopup.text}
                  onChange={(e) => setRemindPopup({ ...remindPopup, text: e.target.value })}
                  rows={10}
                  className={AREA}
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => copy(remindPopup.person, remindPopup.text)} className={BTN.outline}>
                    {copied === remindPopup.person ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    {copied === remindPopup.person ? 'Đã copy' : 'Copy lại'}
                  </button>
                  <button type="button" onClick={() => setRemindPopup(null)} className={BTN.primary}>Đóng</button>
                </div>
</Modal>
        )}
        {openRow && (
          <Drawer onClose={closeChecklist} title={s(openRow, 'full_name')} subtitle={<>{s(openRow, 'emp_id') || s(openRow, 'candidate_code')} · {s(openRow, 'position')} · {s(openRow, 'site')}</>} bodyClassName="p-4" className="!bg-ice">
<WdStepsPanel
                  key={String(openRow.id)}
                  candidateId={Number(openRow.id)}
                  canEdit={canEditRow(openRow)}
                  onSummary={(sum) => onChecklistChange(openRow, sum)}
                />
</Drawer>
        )}
        {loading && rows.length === 0 ? (
          <Loading>Đang tải dữ liệu Follow WD...</Loading>
        ) : sub === 'overview' ? (
          <div className="xl:min-h-0 xl:flex-1">
            <FollowWdDashboard rows={filtered} openSteps={openFiltered} stageN={stageN} stepRows={stepRows} onShowAll={() => setShowMore(true)} stepFiltered={Boolean(fStep)}
              onList={(f) => {
                setColF(f.status ? { [STATUS_COL]: [f.status === 'none' ? '' : f.status] } : {});
                if (f.ta) setFTa(f.ta);
                if (f.pending) setFPending(f.pending);
                if (f.step) setFStep(f.step);
                setSub('list');
              }} />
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
