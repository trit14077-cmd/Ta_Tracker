import { createPortal } from 'react-dom';
import { roleOptions } from '../../../shared/siteCodes.ts';
import { missingEmpId, valueLabel } from '../../../shared/formRules.ts';
import { useHeroTitleSlot } from './PageHero.tsx';
import { englishTitle } from '../../../shared/positionCatalog.ts';
import { DataTable, FilterChips, type DataColumn } from './DataTable.tsx';
import { SORT_COLS } from '../services/adminCatalog.ts';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { PipelineKpiStrip, type DraggedCandidate } from './PipelineKpiStrip.tsx';
import { BTN, LABEL, FIELD_SM, LINK_BTN, ICON_BTN, CARD, chipBtn, Pagination, Banner, BulkBar } from './ui.tsx';
import { boardPosition, BOARD_SUBS, cardStatus } from '../../../shared/pipelineRules.ts';
import {
  Filter,
  Plus,
  FolderOpen,
  Edit3,
  Eye,
  MessageSquare,
  Check,
  X,
  Columns,
  ChevronDown,
  Save,
  ShieldAlert,
  Hourglass,
  FilterX,
  Users,
  FileSpreadsheet,
  FileWarning,
  IdCard,
  Copy
} from 'lucide-react';
import { STUCK_STATE_LABEL, stuckBadge, type StuckState } from '../services/stuckService.ts';
import { FIELD_BY_KEY, FIELD_CATALOG, VISIBLE_FIELDS, SECTIONS, sectionOfPart, type FieldDefinition } from '../../../shared/fieldCatalog.ts';
import { dupText } from '../../../shared/dup.ts';
import { ColumnCustomizer } from './ColumnCustomizer.tsx';
import {
  formatVndDisplay,
  parseDisplayDateToIso,
} from '../../../shared/validation.ts';
import {
  candidateService,
  type ColumnPrefs,
  type CandidateRecord,
  type CandidateListParams,
  type DropdownDataResponse,
  ApiError,
} from '../services/candidateService.ts';
import { canEditPic, type UserProfile } from '../services/authService.ts';
import { NoteLine, RoundStatus, StatusChip } from './StatusChip.tsx';
import { MenuButton } from './RowActionsMenu.tsx';
import { SearchableSelect } from './SearchableSelect.tsx';
import { CandidateQuickSearch } from './CandidateQuickSearch.tsx';
import { ConflictResolutionModal } from './ConflictResolutionModal.tsx';
import { CandidateFormView } from './CandidateFormView.tsx';
import { CvBulkImport } from './CvBulkImport.tsx';
import { CandidateDetailModal } from './CandidateDetailModal.tsx';
import { CommentsPanel } from './CommentsPanel.tsx';
import { requiredDocuments } from '../../../shared/documentRules.ts';
import { DateRangeField } from './DateRangeField.tsx';
import { MATCHED_BY_LABEL, rehireService } from '../services/rehireService.ts';
import { AddFilterButton, ExtraFilterField, FilterCell, isWide } from './ExtraFilters.tsx';
import { BUILTIN_FILTERS, layoutOf, parseExtra, setExtra, stringifyExtra } from '../services/extraFilters.ts';
import { HeaderFilter } from './HeaderFilter.tsx';
import { SavedFiltersBar } from './SavedFiltersBar.tsx';
import { EMPTY_FILTERS, type FilterValues } from '../services/savedFiltersService.ts';
import { WD_STEPS_BY_PROCESS } from '../../../shared/wdRules.ts';
import { activeFilters, joinValues, LOSS_LABEL, obMonthValues, splitValues } from '../services/savedFiltersLogic.ts';
import { Modal, confirmDialog } from './overlay.tsx';

const DATE_FILTERS = [
  ['Ngày R1 (R1_Date)', 'r1_from_display', 'r1_to_display'],
  ['Ngày R2 (R2_Date)', 'r2_from_display', 'r2_to_display'],
  ['Ngày OB (OBD)', 'ob_from_display', 'ob_to_display'],
] as const;
const NO_WIDTHS: Record<string, number> = {};
const DUP_STYLE: React.CSSProperties = { backgroundColor: 'var(--color-bad-soft)', color: 'var(--color-bad)', fontWeight: 600 };
const MONO_TYPES = new Set(['phone', 'date', 'time', 'money', 'percentage', 'readonly_timestamp']);
/** Các cột một view sẽ hiện (không tính nhóm cột đang thu gọn tạm). */
const viewKeys = (v: ColumnPrefs): string[] => {
  const free = VISIBLE_FIELDS.filter((f) => !f.pinned);
  if (v.visible === null) return free.map((f) => f.key);
  const want = new Set(v.visible);
  const rank = new Map(v.order.map((k, i) => [k, i]));
  return free.filter((f) => want.has(f.key)).sort((a, b) => (rank.get(a.key) ?? 9999) - (rank.get(b.key) ?? 9999) || a.index - b.index).map((f) => f.key);
};
const viewSignature = (keys: string[], widths: Record<string, number> = {}) => JSON.stringify([keys, Object.entries(widths).sort()]);

interface CandidateTableViewProps {
  user: UserProfile;
  dropdowns: DropdownDataResponse;
  globalSearch: string;
  onRefreshDropdowns: () => void;
  /** Task 28: mở bảng ở sẵn bộ lọc "Chỉ hồ sơ kẹt" / "Hồ sơ treo" (từ chuông, trang chủ). */
  initialStuck?: '' | 'stuck' | 'treo';
  /** Mở bảng ở sẵn bộ lọc (từ Trung tâm điều hành). */
  initialFilters?: Partial<FilterValues>;
  /** Task 22: nút "Nhập Excel" ở màn trống (chỉ admin) */
  onImportExcel?: () => void;
  /** Nút của App đặt chung hàng công cụ (Ứng tuyển online, Bảng / Kanban). */
  toolbarExtra?: React.ReactNode;
}

const STATUS_FIELD_KEYS = new Set([
  'r1_status',
  'r2_status',
  'ob_status',
  'emp_status',
]);

/** Ngày tạo: giờ Việt Nam dạng "23/12/2026 17:01"; giá trị không phải ISO thì giữ nguyên. */
const fmtTimestamp = (v: string): string => {
  const d = /^\d{4}-\d{2}-\d{2}[T ]/.test(v) ? new Date(v) : null;
  if (!d || Number.isNaN(d.getTime())) return v;
  const [day, time] = d.toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).split(' ');
  return `${day.split('-').reverse().join('/')} ${time.slice(0, 5)}`;
};
const MULTI_CLS = '!h-9 w-full !text-[13px]';
const TENOR_BUCKETS =['<1D', '<3D', '<7D', '<15D', '<30D', '>30D'];

/** Ô lọc Pending ai: gõ xong 300ms mới lọc, để không gọi máy chủ theo từng phím. */
const PendingInput: React.FC<{ value: string; suggestions: string[]; onChange: (v: string) => void }> = ({ value, suggestions, onChange }) => {
  const [text, setText] = useState(value);
  const apply = useRef(onChange);
  useEffect(() => { apply.current = onChange; });
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return;
    const t = window.setTimeout(() => apply.current(text), 300);
    return () => window.clearTimeout(t);
  }, [text, value]);
  return (
    <>
      <input type="text" value={text} onChange={(e) => setText(e.target.value)} list="filter-pending-at" placeholder="Gõ tên người" maxLength={200} className={`${FIELD_SM} w-full`} />
      <datalist id="filter-pending-at">{suggestions.map((v) => <option key={v} value={v} />)}</datalist>
    </>
  );
};

export const CandidateTableView: React.FC<CandidateTableViewProps> = ({
  user,
  dropdowns,
  globalSearch,
  onRefreshDropdowns,
  initialStuck = '',
  initialFilters,
  onImportExcel,
  toolbarExtra,
}) => {
  // Popups: the entry form (new / edit) and the read-only detail opened by double-clicking a row.
  const [formModal, setFormModal] = useState<{ candidate: CandidateRecord | null } | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [cvImport, setCvImport] = useState(false);
  const [detailRow, setDetailRow] = useState<CandidateRecord | null>(null);
  const [detailError, setDetailError] = useState('');
  const onCreateNew = () => setFormModal({ candidate: null });
  const onEditCandidate = (c: CandidateRecord) => {
    setDetailRow(null);
    setFormModal({ candidate: c });
  };
  const closeFormModal = async () => {
    if (formDirty && !(await confirmDialog('Có thay đổi chưa lưu. Đóng cửa sổ và bỏ các thay đổi?'))) return;
    setFormDirty(false);
    setFormModal(null);
  };
  const [items, setItems] = useState<CandidateRecord[]>([]);
  // Task 21: cờ đỏ "không nên tuyển lại" cho các hồ sơ đang hiện (id -> nhóm lý do)
  const [rehireFlags, setRehireFlags] = useState<Record<string, { reason_group: string; matched_by: string[] }>>({});
  useEffect(() => {
    const ids = items.map((r) => Number(r.id)).filter((n) => n > 0);
    let live = true;
    if (!ids.length) {
      setRehireFlags({});
      return;
    }
    rehireService.flags(ids).then((f) => { if (live) setRehireFlags(f); }, () => undefined);
    return () => { live = false; };
  }, [items]);
  // KPI cards (Lead, R1, Đạt R1, LU, R2, OB) above the list; rows are dragged onto them (Google version only).
  const kpiEnabled = candidateService.supportsAttachments();
  const dragRef = useRef<DraggedCandidate | null>(null);
  const [kpiKey, setKpiKey] = useState(0);
  // Clicking a KPI card shows only the candidates in that box ('' = all).
  const [box, setBox] = useState('');
  // Clicking a sub-indicator of a card shows only its candidates ('' = none). It always sits inside `box`.
  const [sub, setSub] = useState('');
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  // A remembered copy of this page is on screen and the current one is being fetched (dataService.peekCandidates).
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  // Lỗi tải danh sách để riêng: có nút Thử lại, không lẫn với "chưa có hồ sơ nào".
  const [loadError, setLoadError] = useState<string>('');

  // Sorting
  const [sortBy, setSortBy] = useState<string>(initialStuck ? 'stuck_days' : 'id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Search & Filters
  const [localSearch, setLocalSearch] = useState<string>(globalSearch);
  /** Đang bớt ô lọc: chỉ lúc này các ô mới hiện dấu X. */
  const [trimming, setTrimming] = useState(false);
  const [showFilters, setShowFilters] = useState<boolean>(false); // bộ lọc nâng cao ẩn mặc định, bấm nút để mở
  const [showGroupBar, setShowGroupBar] = useState<boolean>(false); // hàng "Nhóm cột" (10 nhóm) ẩn mặc định, bấm nút để mở
  const [filters, setFilters] = useState<FilterValues>({ ...EMPTY_FILTERS, ...initialFilters, stuck: initialStuck });

  // Column group (section 1..10) collapse state
  const [collapsedGroups, setCollapsedGroups] = useState<Record<number, boolean>>({});

  // Saved views are no longer picked on this page (the "View" row was removed): the list shows every candidate the
  // user may see, with the filter bar and the personal column layout. Views kept in the sheet are left untouched.

  // Inline editing state
  const [editingCell, setEditingCell] = useState<{
    rowId: number;
    fieldKey: string;
    value: string;
    error?: string;
  } | null>(null);
  const [savingInline, setSavingInline] = useState<boolean>(false);

  // Optimistic locking conflict modal state for inline edits
  const [conflictState, setConflictState] = useState<{
    serverRow: CandidateRecord;
    localDraft: Record<string, unknown>;
  } | null>(null);

  useEffect(() => {
    setLocalSearch(globalSearch);
    setPage(1);
  }, [globalSearch]);

  // Search waits until the user pauses typing: one list request per pause, not one per keystroke.
  const [debouncedSearch, setDebouncedSearch] = useState<string>(localSearch);
  // Đã chọn quy trình thì các bước của quy trình đó đứng trên cùng.
  const wdStepOptions = () => {
    const all = (dropdowns.lists.wd_step || []).map((o) => o.value);
    const own = splitValues(filters.wd_process).flatMap((p) => WD_STEPS_BY_PROCESS[p] ?? []);
    return [...all.filter((v) => own.includes(v)), ...all.filter((v) => !own.includes(v))];
  };
  // Ô lọc tự thêm: theo tài khoản, cộng các trường mà bộ lọc đang áp có dùng
  const [extraFields, setExtraFields] = useState<string[] | null>(null);
  const extra = parseExtra(filters.extra);
  const shownExtra = [...new Set([...(extraFields ?? []).filter((k) => k[0] !== '-'), ...Object.keys(extra)])];
  // Ô có sẵn đã ẩn vẫn hiện lại khi bộ lọc đang áp có dùng tới, để không lọc ngầm
  const shownBuiltin = BUILTIN_FILTERS.filter((b) => !extraFields?.includes(`-${b.key}`) || b.clear.some((k) => Boolean(filters[k as keyof FilterValues]))).map((b) => b.key);
  const filterKeys = [...shownBuiltin, ...shownExtra];
  const changeShown = (keys: string[]) => {
    setExtraFields(layoutOf(keys));
    const gone = BUILTIN_FILTERS.filter((b) => !keys.includes(b.key)).flatMap((b) => b.clear as (keyof FilterValues)[]).filter((k) => Boolean(filters[k]));
    if (!gone.length && Object.keys(extra).every((k) => keys.includes(k))) return;
    setFilters((f) => ({
      ...f,
      ...Object.fromEntries(gone.map((k) => [k, EMPTY_FILTERS[k]])),
      extra: stringifyExtra(Object.fromEntries(Object.entries(parseExtra(f.extra)).filter(([k]) => keys.includes(k)))),
    }));
    if (gone.includes('stuck') && sortBy === 'stuck_days') setSortBy('id');
    setPage(1);
  };
  const removeCell = (key: string) => (extraFields && trimming ? () => changeShown(filterKeys.filter((x) => x !== key)) : undefined);
  const cell = (key: string, node: React.ReactNode) => shownBuiltin.includes(key) && <FilterCell key={key} onRemove={removeCell(key)}>{node}</FilterCell>;
  /** Ô lọc tick được nhiều giá trị, khớp một trong các giá trị đã tick. */
  const multiFilter = (key: 'pic' | 'position' | 'site' | 'source' | 'r1_status' | 'r2_status' | 'ob_status' | 'emp_status' | 'tenor' | 'wd_process' | 'wd_step', label: string, all: string, options: () => string[]) => (
    <HeaderFilter
      label={label}
      all={all}
      keepAll
      className={MULTI_CLS}
      options={options}
      value={filters[key] ? splitValues(filters[key]) : undefined}
      onChange={(vs) => {
        setFilters((f) => ({ ...f, [key]: joinValues(vs) }));
        setPage(1);
      }}
    />
  );
  const chips = activeFilters(filters);
  const activeFilterCount = chips.length;
  const isFiltered = activeFilterCount > 0 || debouncedSearch.trim() !== '';
  const clearAllFilters = () => {
    setFilters({ ...EMPTY_FILTERS });
    if (sortBy === 'stuck_days') setSortBy('id');
    setLocalSearch('');
    setPage(1);
  };
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(localSearch), 300);
    return () => window.clearTimeout(t);
  }, [localSearch]);

  const buildQueryParams = useCallback((): CandidateListParams => {
    const fromIso = parseDisplayDateToIso(filters.date_from_display).iso;
    const toIso = parseDisplayDateToIso(filters.date_to_display).iso;
    return {
      page,
      pageSize,
      sortBy,
      sortDir,
      search: debouncedSearch.trim(),
      pic: filters.pic,
      position: filters.position,
      site: filters.site,
      source: filters.source,
      r1_status: filters.r1_status,
      r2_status: filters.r2_status,
      ob_status: filters.ob_status,
      emp_status: filters.emp_status,
      tenor: filters.tenor,
      date_from: fromIso,
      date_to: toIso,
      r1_date_from: parseDisplayDateToIso(filters.r1_from_display).iso,
      r1_date_to: parseDisplayDateToIso(filters.r1_to_display).iso,
      r2_date_from: parseDisplayDateToIso(filters.r2_from_display).iso,
      r2_date_to: parseDisplayDateToIso(filters.r2_to_display).iso,
      ob_date_from: parseDisplayDateToIso(filters.ob_from_display).iso,
      ob_date_to: parseDisplayDateToIso(filters.ob_to_display).iso,
      ob_month: obMonthValues(filters.ob_month),
      wd_process: filters.wd_process,
      wd_step: filters.wd_step,
      pending_at: filters.pending_at.trim(),
      extra: filters.extra,
      region: filters.region,
      location: filters.location,
      archived: false,
      dup: filters.dup,
      stuck: filters.stuck,
      loss: filters.loss,
      rehire: filters.rehire,
      box: box || undefined,
      sub: sub || undefined,
    };
  }, [page, pageSize, sortBy, sortDir, debouncedSearch, filters, box, sub]);

  // Only the newest request may update the table: a slow older response must not overwrite a newer one.
  const listSeq = useRef<number>(0);
  const fetchCandidates = useCallback(async () => {
    const seq = ++listSeq.current;
    const params = buildQueryParams();
    // The copy of this page from last time is shown at once; the current one replaces it when it arrives.
    const copy = candidateService.peekCandidates(params);
    if (copy) {
      setItems(copy.items);
      setTotal(copy.total);
      setTotalPages(copy.totalPages);
      setLoading(false);
      setRefreshing(true);
    } else {
      setLoading(true);
      setRefreshing(false);
    }
    setErrorMsg('');
    setLoadError('');
    try {
      const res = await candidateService.listCandidates(params);
      if (seq !== listSeq.current) return;
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err: unknown) {
      if (seq !== listSeq.current) return;
      setLoadError(err instanceof Error ? err.message : 'Không thể tải danh sách ứng viên.');
      if (!copy) setItems([]);
    } finally {
      if (seq === listSeq.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [buildQueryParams]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  const canUserEditRow = (row: CandidateRecord): boolean => {
    if (user.role === 'admin') return true;
    return canEditPic(user, row.pic);
  };

  const handleSort = (fieldKey: string | null, dir: 'asc' | 'desc') => {
    setSortBy(fieldKey ?? 'id'); // null = về mặc định: mới nhất trước
    setSortDir(dir);
    setPage(1);
  };

  const getInlineDropdownOptions = (row: CandidateRecord, field: FieldDefinition): string[] => {
    if (!field.dropdownListKey) return [];
    const activeOpts = (dropdowns.lists[field.dropdownListKey] || [])
      .filter((o) => o.active)
      .map((o) => o.value);

    if (field.key === 'location') {
      const reg = String(row.region ?? '');
      if (!reg) return [];
      const allowed = dropdowns.regionToLocations[reg] || [];
      return activeOpts.filter((v) => allowed.includes(v));
    }
    if (field.key === 'site') {
      const loc = String(row.location ?? '');
      if (!loc) return [];
      const allowed = dropdowns.locationToSites[loc] || [];
      return activeOpts.filter((v) => allowed.includes(v));
    }
    if (field.key === 'sub_position') return roleOptions(row as unknown as Record<string, unknown>, activeOpts);
    return activeOpts;
  };

  const _startInlineEdit = (row: CandidateRecord, field: FieldDefinition) => {
    if (!canUserEditRow(row)) return;
    if (field.type === 'readonly_timestamp' || field.type === 'readonly_computed') return;
    if (field.key === 'pic' && user.role === 'pic') return;

    setEditingCell({
      rowId: row.id,
      fieldKey: field.key,
      value: String(row[field.key] ?? ''),
    });
  };

  const commitInlineEdit = async (
    row: CandidateRecord,
    fieldKey: string,
    newValue: string,
    overrideVersion?: number
  ) => {
    const currentVal = String(row[fieldKey] ?? '');
    if (newValue === currentVal && !overrideVersion) {
      setEditingCell(null);
      return;
    }

    // Build updated row payload including dependent child clearing if region or location changes
    const patchPayload: Record<string, unknown> = {
      [fieldKey]: newValue,
    };

    if (fieldKey === 'region') {
      const validLocs = dropdowns.regionToLocations[newValue] || [];
      if (row.location && !validLocs.includes(String(row.location))) {
        patchPayload.location = '';
        patchPayload.site = '';
      }
    } else if (fieldKey === 'location') {
      const validSites = dropdowns.locationToSites[newValue] || [];
      if (row.site && !validSites.includes(String(row.site))) {
        patchPayload.site = '';
      }
    }

    // Saved at once on screen: the new value shows while the server saves it; on an error the old row comes back and
    // the cell opens again with the message.
    setSavingInline(true);
    setItems((prev) => prev.map((it) => (it.id === row.id ? ({ ...it, ...patchPayload } as CandidateRecord) : it)));
    setEditingCell(null);
    try {
      const res = await candidateService.updateCandidate(row.id, {
        ...patchPayload,
        row_version: overrideVersion ?? row.row_version,
      });
      setItems((prev) => prev.map((it) => (it.id === row.id ? res.candidate : it)));
      setConflictState(null);
    } catch (err: unknown) {
      setItems((prev) => prev.map((it) => (it.id === row.id ? row : it)));
      setEditingCell({ rowId: row.id, fieldKey, value: newValue });
      if (err instanceof ApiError) {
        if (err.status === 409 && err.code === 'ROW_CONFLICT' && err.currentRow) {
          setConflictState({
            serverRow: err.currentRow,
            localDraft: { ...row, ...patchPayload },
          });
          return;
        }
        const fieldErr = err.fields?.[fieldKey] || Object.values(err.fields || {})[0] || err.message;
        setEditingCell((prev) => (prev ? { ...prev, error: fieldErr } : null));
      } else {
        setEditingCell((prev) =>
          prev ? { ...prev, error: 'Lỗi lưu dữ liệu.' } : null
        );
      }
    } finally {
      setSavingInline(false);
    }
  };

  // The row's second action button opens the internal comments of that candidate (archiving moved to the detail popup).
  const [commentRow, setCommentRow] = useState<CandidateRecord | null>(null);

  // Distinct Sources from subSourceMapping
  const distinctSources = useMemo(() => {
    const vals = new Set(Object.values(dropdowns.subSourceMapping || {}).filter(Boolean));
    return Array.from(vals).sort();
  }, [dropdowns.subSourceMapping]);

  // Chỉ ghim Họ và tên; cột Mã ứng viên ẩn khỏi bảng (vẫn tìm theo mã và xuất Excel được).
  const pinnedFields = useMemo(
    () => FIELD_CATALOG.filter((f) => f.pinned && f.key !== 'candidate_code'),
    []
  );
  // Personal column layout (saved on the server per user). When set it replaces the view / group choice.
  const [colPrefs, setColPrefs] = useState<ColumnPrefs>(() => candidateService.peekColumnPrefs() || { visible: null, order: [] });
  const [showCols, setShowCols] = useState(false);
  const [savedPrefs, setSavedPrefs] = useState<ColumnPrefs>(colPrefs); // view đang lưu trong tài khoản
  useEffect(() => {
    candidateService.getColumnPrefs().then((v) => { setColPrefs(v); setSavedPrefs(v); }).catch(() => undefined);
  }, []);
  const customCols = colPrefs.visible !== null;
  const scrollableFields = useMemo(() => {
    if (colPrefs.visible !== null) {
      const want = new Set(colPrefs.visible);
      const rank = new Map(colPrefs.order.map((k, i) => [k, i]));
      return VISIBLE_FIELDS.filter((f) => !f.pinned && want.has(f.key)).sort(
        (a, b) => (rank.get(a.key) ?? 9999) - (rank.get(b.key) ?? 9999) || a.index - b.index
      );
    }
    // Mặc định: mở hết cột. Ai đã lưu view riêng thì giữ view đó; bớt cột bằng nút ẩn, "Nhóm cột" hoặc "Tùy chỉnh cột".
    return VISIBLE_FIELDS.filter((f) => !f.pinned && !collapsedGroups[sectionOfPart(f.sectionId).id]);
  }, [collapsedGroups, colPrefs]);

  // "Lưu view": cột đang hiện, thứ tự và độ rộng. Ẩn nhanh / kéo cột chỉ là thay đổi tạm cho đến khi bấm lưu.
  const shownKeys = scrollableFields.map((f) => f.key);
  const viewDirty = viewSignature(shownKeys, colPrefs.widths) !== viewSignature(viewKeys(savedPrefs), savedPrefs.widths);
  const [viewState, setViewState] = useState<'' | 'saving' | 'saved'>('');
  const saveView = async (next: ColumnPrefs) => {
    const v = await candidateService.saveColumnPrefs(next);
    setColPrefs(v);
    setSavedPrefs(v);
    setHiddenCol(null);
    setViewState('saved');
    window.setTimeout(() => setViewState((s) => (s === 'saved' ? '' : s)), 2500);
  };
  const handleSaveView = async () => {
    setViewState('saving');
    setErrorMsg('');
    try {
      await saveView({ visible: shownKeys, order: colPrefs.visible !== null ? colPrefs.order : shownKeys, widths: colPrefs.widths ?? {} });
    } catch (err: unknown) {
      setViewState('');
      setErrorMsg(err instanceof Error ? err.message : 'Không lưu được view.');
    }
  };

  // Ẩn nhanh từ tiêu đề cột, có nút hoàn tác.
  const [hiddenCol, setHiddenCol] = useState<{ label: string; before: ColumnPrefs } | null>(null);
  const hideColumn = (key: string) => {
    const shown = scrollableFields.map((f) => f.key).filter((k) => k !== key);
    setHiddenCol({ label: scrollableFields.find((f) => f.key === key)?.label ?? key, before: colPrefs });
    setColPrefs({ ...colPrefs, visible: shown, order: colPrefs.visible !== null ? colPrefs.order : shown });
  };

  const [exporting, setExporting] = useState<boolean>(false);
  const exportKeys = ['candidate_code', ...pinnedFields.map((f) => f.key), ...shownKeys];
  const handleExport = async (only: { keys?: string[]; rows?: CandidateRecord[] } = {}) => {
    setExporting(true);
    setErrorMsg('');
    try {
      await candidateService.downloadCandidatesExport(buildQueryParams(), only);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xuất file Excel.');
    } finally {
      setExporting(false);
    }
  };
  const exportChoices = (rows?: CandidateRecord[]) => [
    { label: 'Tất cả cột', icon: <FileSpreadsheet className="h-3.5 w-3.5" />, onClick: () => void handleExport({ rows }) },
    { label: 'Chỉ cột đang hiện', icon: <Columns className="h-3.5 w-3.5" />, onClick: () => void handleExport({ rows, keys: exportKeys }) },
  ];

  // Chọn dòng để xuất Excel. Giữ khi sang trang, bỏ khi đổi bộ lọc; dòng tải lại thì lấy bản mới nhất.
  const [picked, setPicked] = useState<Map<number, CandidateRecord>>(new Map());
  useEffect(() => { setPicked((m) => (m.size ? new Map() : m)); }, [debouncedSearch, filters, box, sub]);
  useEffect(() => {
    setPicked((m) => {
      const fresh = items.filter((r) => m.has(Number(r.id)));
      return fresh.length ? new Map([...m, ...fresh.map((r) => [Number(r.id), r] as const)]) : m;
    });
  }, [items]);

  const isEditing = (row: CandidateRecord, key: string) => editingCell?.rowId === row.id && editingCell?.fieldKey === key;
  const renderCell = (row: CandidateRecord, field: FieldDefinition) => {
    const rawVal = field.type === 'readonly_timestamp' ? fmtTimestamp(String(row[field.key] ?? '')) : String(row[field.key] ?? '');
    const enTitle = field.key === 'position' && rawVal ? englishTitle(rawVal) : undefined;
    if (editingCell && isEditing(row, field.key)) {
      return (
        <div className="space-y-1 min-w-[150px]">
          {field.type === 'dropdown' ||
            field.type === 'dependent_dropdown' ||
            field.type === 'time' ? (
            <SearchableSelect
              compact
              value={editingCell.value}
              options={getInlineDropdownOptions(row, field)}
              onChange={(val) =>
                commitInlineEdit(row, field.key, val)
              }
            />
          ) : (
            <div className="flex items-center gap-1">
              <input
                type="text"
                autoFocus
                disabled={savingInline}
                value={editingCell.value}
                onChange={(e) =>
                  setEditingCell((prev) =>
                    prev ? { ...prev, value: e.target.value, error: undefined } : null
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitInlineEdit(row, field.key, editingCell.value);
                  } else if (e.key === 'Escape') {
                    setEditingCell(null);
                  }
                }}
                className={`${FIELD_SM} w-full`}
              />
              <button
                type="button"
                disabled={savingInline}
                onClick={() =>
                  commitInlineEdit(row, field.key, editingCell.value)
                }
                aria-label="Lưu"
                className={`${BTN.primarySm} !px-2`}
              >
                <Check className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className={ICON_BTN}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
          {editingCell.error && (
            <p className="text-xs text-red-600 leading-tight">
              {editingCell.error}
            </p>
          )}
        </div>
      );
    }
    return (
      <>
        {STATUS_FIELD_KEYS.has(field.key) ? (
          <StatusChip value={rawVal} />
        ) : field.type === 'money' ? (
          rawVal ? (
            `${formatVndDisplay(rawVal)} ₫`
          ) : (
            <span className="text-slate-300">—</span>
          )
        ) : field.type === 'percentage' ? (
          rawVal ? (
            `${rawVal}%`
          ) : (
            <span className="text-slate-300">—</span>
          )
        ) : field.type === 'document' ? (
          rawVal ? (
            <span>{rawVal.includes('|') ? rawVal.split('|')[1] : 'Đã nộp'}</span>
          ) : (
            <span className="text-slate-300">—</span>
          )
        ) : rawVal ? (
          <span className={field.pinned ? '' : 'inline-block max-w-[240px] truncate align-bottom'} title={valueLabel(field.key, rawVal)}>{valueLabel(field.key, rawVal)}</span>
        ) : (
          <span className="text-slate-300">—</span>
        )}
        {field.key === 'position' && enTitle && enTitle !== rawVal && (
          <span translate="no" data-no-i18n title={enTitle} className="block max-w-[240px] truncate text-xs text-muted">{enTitle}</span>
        )}
        {field.key === 'full_name' && (
          <div className="mt-0.5 flex flex-col items-start gap-1">
            <RoundStatus status={cardStatus(row as unknown as Record<string, unknown>)} />
            {(/^(Accepted|Joined)$/.test(String(row.ob_status || '')) || row.offer_status === 'Đã accept') &&
              requiredDocuments(String(row.position || ''), String(row.rank || '')).some((k) => !String(row[k] || '')) && (
                <NoteLine tone="red" icon={<FileWarning className="w-3 h-3" />} title="Thiếu giấy tờ bắt buộc (mục 7)">Thiếu giấy tờ</NoteLine>
              )}
            {missingEmpId(row as unknown as Record<string, unknown>) && (
              <NoteLine tone="amber" icon={<IdCard className="w-3 h-3" />} title="Đã Joined nhưng chưa có Emp_ID.">Thiếu Emp_ID</NoteLine>
            )}
            {(row.stuck_level === 'stuck' || row.stuck_level === 'treo') && (
              <NoteLine
                tone={row.stuck_level === 'stuck' ? 'amber' : 'slate'}
                icon={<Hourglass className="w-3 h-3" />}
                title={`Đang ở bước "${STUCK_STATE_LABEL[row.stuck_state as StuckState] || ''}" ${row.stuck_days} ngày (ngưỡng ${row.stuck_limit} ngày)`}
              >
                {row.stuck_level === 'stuck' ? stuckBadge(Number(row.stuck_days)) : `Treo ${row.stuck_days} ngày`}
              </NoteLine>
            )}
            {rehireFlags[String(row.id)] && (
              <span
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm text-xs font-bold bg-red-600 text-white"
                title={`Không nên tuyển lại: ${rehireFlags[String(row.id)].reason_group} (khớp ${rehireFlags[String(row.id)].matched_by.map((k) => MATCHED_BY_LABEL[k] || k).join(', ')})`}
              >
                <ShieldAlert className="w-3 h-3" /> Không tuyển lại
              </span>
            )}
            {row.cccd_dup && (
              <NoteLine tone="red" icon={<Copy className="w-3 h-3" />} title={dupText(row.cccd_dup).replace('số điện thoại', 'số CCCD')}>Trùng CCCD</NoteLine>
            )}
          </div>
        )}
      </>
    );
  };
  const columnTypes = new Map(FIELD_CATALOG.map((f) => [f.key as string, f.type]));
  const columns: DataColumn<CandidateRecord>[] = [...pinnedFields, ...scrollableFields].map((field) => ({
    key: field.key,
    pinned: field.pinned,
    align: field.type === 'money' || field.type === 'percentage' ? 'right' : undefined,
    header: <span className="truncate"><span className="mr-1 font-mono-tabular text-slate-500">#{field.index}</span>{field.label}</span>,
    cell: (row) => renderCell(row, field),
    cellProps: (row) => {
      if (isEditing(row, field.key)) return { className: 'bg-tint align-top' };
      const dup = Boolean(row.dup) && (field.key === 'full_name' || field.key === 'phone');
      return {
        title: dup ? dupText(row.dup!) : undefined,
        style: dup ? DUP_STYLE : undefined,
        className: MONO_TYPES.has(field.type) || field.key === 'ob_month' || field.key === 'tenor' ? 'font-mono-tabular' : '',
      };
    },
  }));
  const canDragRow = (row: CandidateRecord) => Boolean(kpiEnabled && canUserEditRow(row) && !row.is_archived);
  /** Chữ của ô khi quét copy: như đang hiện, riêng tiền để số trơn cho Excel tính được. */
  const copyCell = (row: CandidateRecord, key: string): string => {
    const type = columnTypes.get(key), v = String(row[key] ?? '');
    if (!v) return '';
    if (type === 'readonly_timestamp') return fmtTimestamp(v);
    if (type === 'percentage') return `${v}%`;
    if (type === 'document') return v.includes('|') ? v.split('|')[1] : 'Đã nộp';
    return valueLabel(key, v);
  };
  const openDetail = (row: CandidateRecord) => {
    setDetailError('');
    setDetailRow(row);
  };

  // Ô tìm nằm trên thanh trên cùng; không có chỗ trống đó (điện thoại) thì nằm trong thanh công cụ.
  const heroTitleSlot = useHeroTitleSlot();
  const searchInHero = heroTitleSlot !== null;
  const quickSearch = (
              <CandidateQuickSearch
                value={localSearch}
                onChange={(v) => {
                  setLocalSearch(v);
                  setPage(1);
                }}
                onPick={(id) => {
                  setDetailError('');
                  candidateService.getCandidate(id)
                    .then(setDetailRow)
                    .catch((e: Error) => setErrorMsg(e.message));
                }}
              />
  );

  return (
    <div className="space-y-4">
      {searchInHero && createPortal(quickSearch, heroTitleSlot)}
      {kpiEnabled && (
        <PipelineKpiStrip
          pic={user.role === 'admin' ? filters.pic : ''}
          refreshKey={kpiKey}
          dragRef={dragRef}
          activeBox={box}
          activeSub={sub}
          onSelectBox={(b) => {
            // From a sub-indicator to its whole card: keep the card; otherwise toggle it.
            setBox((cur) => (cur === b && !sub ? '' : b));
            setSub('');
            setPage(1);
          }}
          onSelectSub={(s) => {
            // s may be one sub-indicator or a group (the R2 card = Passed, Failed, Canceled), all inside one box.
            const col = BOARD_SUBS.find((x) => x.key === s.split(',')[0])?.col || '';
            if (sub === s) {
              setSub('');
              setBox('');
            } else {
              setSub(s);
              setBox(col);
            }
            setPage(1);
          }}
          onMoved={() => {
            fetchCandidates();
            setKpiKey((k) => k + 1);
          }}
        />
      )}

      {/* Một hàng công cụ dính liền với bảng: bộ lọc + cột | ứng tuyển online + kiểu xem + xuất + thêm mới */}
      <div className={CARD}>
        <div className="p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {!searchInHero && <div className="w-full min-w-0">{quickSearch}</div>}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => { setShowFilters((prev) => !prev); setShowGroupBar(false); setTrimming(false); }}
                aria-expanded={showFilters}
                className={showFilters ? BTN.outlineOn : BTN.outline}
              >
                <Filter className="w-3.5 h-3.5" />
                <span>Bộ lọc</span>
                {activeFilterCount > 0 && (
                  <span className="min-w-[1.25rem] h-5 px-1 inline-flex items-center justify-center rounded-full bg-brand text-white text-2xs" data-no-i18n>
                    {activeFilterCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => { setShowGroupBar((prev) => !prev); setShowFilters(false); setTrimming(false); }}
                aria-expanded={showGroupBar}
                className={showGroupBar ? BTN.outlineOn : BTN.outline}
              >
                <Columns className="w-3.5 h-3.5" />
                <span>Cột</span>
              </button>
              <button
                type="button"
                onClick={handleSaveView}
                disabled={!viewDirty || viewState === 'saving'}
                title={viewDirty ? 'Lưu cột đang hiện, thứ tự và độ rộng vào tài khoản của bạn' : 'View hiện tại đã được lưu'}
                className={viewDirty ? BTN.primary : BTN.outline}
              >
                {viewState === 'saved' && !viewDirty ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                <span>{viewState === 'saving' ? 'Đang lưu...' : viewState === 'saved' && !viewDirty ? 'Đã lưu view' : 'Lưu view'}</span>
              </button>
            </div>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
              {toolbarExtra}
              <span className="inline-flex">
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleExport()}
                  title="Xuất mọi hồ sơ khớp bộ lọc, đủ mọi cột"
                  className={`${BTN.outline} !rounded-r-none`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>{exporting ? 'Đang xuất...' : 'Xuất Excel'}</span>
                </button>
                <MenuButton label="Chọn cột khi xuất Excel" disabled={exporting} className={`${BTN.outline} -ml-px !rounded-l-none !px-1.5`} actions={exportChoices()}>
                  <ChevronDown className="w-3.5 h-3.5" />
                </MenuButton>
              </span>
              <button type="button" onClick={() => setCvImport(true)} title="Chọn folder CV, hệ thống tự điền thông tin cá nhân" className={BTN.outline}>
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Nhập từ CV</span>
              </button>
              <button
                type="button"
                data-tour="cand-new"
                onClick={onCreateNew}
                className={BTN.primary}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ứng viên mới</span>
              </button>
            </div>
          </div>

        <FilterChips
          className="mt-2.5"
          onClear={clearAllFilters}
          items={[
            ...(debouncedSearch.trim() ? [{ key: 'search', label: 'Tìm', value: debouncedSearch.trim(), raw: true, onRemove: () => { setLocalSearch(''); setPage(1); } }] : []),
            ...chips.map((f) => ({
              ...f,
              onRemove: () => {
                setFilters((v) => ({ ...v, ...f.clear }));
                if (f.key === 'stuck' && sortBy === 'stuck_days') setSortBy('id');
                setPage(1);
              },
            })),
          ]}
        />

        {/* Task 29: bộ lọc đã lưu. Ẩn bằng CSS, không gỡ ra: lúc mount nó tự áp bộ lọc mặc định. */}
        <div className={showFilters ? 'mt-2.5' : 'hidden'}>
        <SavedFiltersBar
          isAdmin={user.role === 'admin'}
          filters={filters}
          sortBy={sortBy}
          sortDir={sortDir}
          skipDefault={Boolean(initialStuck || initialFilters)}
          fields={extraFields}
          onFields={setExtraFields}
          onApply={(f, sb, sd) => {
            setFilters(f);
            setSortBy(sb);
            setSortDir(sd);
            setBox('');
            setSub('');
            setPage(1);
          }}
        />
        </div>

        {/* Multi-criteria Filter Bar */}
        {showFilters && (
          <div className="mt-3 pt-5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-3 gap-y-5">
            {cell('pic', (
            <div className="fl">
              <label className={LABEL}>
                PIC phụ trách
              </label>
              {multiFilter('pic', 'PIC', 'Tất cả PIC', () => (dropdowns.lists.pic || []).filter((o) => o.active).map((o) => o.value))}
            </div>
            ))}

            {cell('position', (
            <div className="fl">
              <label className={LABEL}>
                Vị trí (Position)
              </label>
              {multiFilter('position', 'Vị trí', 'Tất cả vị trí', () => (dropdowns.lists.position || []).map((o) => o.value))}
            </div>
            ))}

            {cell('site', (
            <div className="fl">
              <label className={LABEL}>
                Điểm làm việc (Site)
              </label>
              {multiFilter('site', 'Site', 'Tất cả Site', () => (dropdowns.lists.site || []).map((o) => o.value))}
            </div>
            ))}

            {cell('source', (
            <div className="fl">
              <label className={LABEL}>
                Nguồn chính (Source)
              </label>
              {multiFilter('source', 'Nguồn', 'Tất cả Nguồn', () => distinctSources)}
            </div>
            ))}

            {cell('r1_status', (
            <div className="fl">
              <label className={LABEL}>
                Kết quả V1 (R1_STT)
              </label>
              {multiFilter('r1_status', 'R1_STT', 'Tất cả R1_STT', () => (dropdowns.lists.r1_status || []).map((o) => o.value))}
            </div>
            ))}

            {cell('r2_status', (
            <div className="fl">
              <label className={LABEL}>
                Kết quả V2 (R2_STT)
              </label>
              {multiFilter('r2_status', 'R2_STT', 'Tất cả R2_STT', () => (dropdowns.lists.r2_status || []).map((o) => o.value))}
            </div>
            ))}

            {cell('ob_status', (
            <div className="fl">
              <label className={LABEL}>
                Trạng thái OB (OB Status)
              </label>
              {multiFilter('ob_status', 'OB Status', 'Tất cả OB Status', () => (dropdowns.lists.ob_status || []).map((o) => o.value))}
            </div>
            ))}

            {cell('emp_status', (
            <div className="fl">
              <label className={LABEL}>
                Làm việc (Emp_STT)
              </label>
              {multiFilter('emp_status', 'Emp_STT', 'Tất cả Emp_STT', () => (dropdowns.lists.emp_status || []).map((o) => o.value))}
            </div>
            ))}

            {cell('tenor', (
            <div className="fl">
              <label className={LABEL}>
                Thâm niên (Tenor)
              </label>
              {multiFilter('tenor', 'Tenor', 'Tất cả Tenor', () => TENOR_BUCKETS)}
            </div>
            ))}

            {cell('wd_process', (
            <div className="fl">
              <label className={LABEL}>
                Quy trình (WD)
              </label>
              {multiFilter('wd_process', 'Quy trình (WD)', 'Tất cả quy trình', () => (dropdowns.lists.wd_process || []).map((o) => o.value))}
            </div>
            ))}

            {cell('wd_step', (
            <div className="fl">
              <label className={LABEL}>
                Bước (WD)
              </label>
              {multiFilter('wd_step', 'Bước (WD)', 'Tất cả bước', wdStepOptions)}
            </div>
            ))}

            {cell('pending_at', (
            <div className="fl">
              <label className={LABEL}>
                Pending ai
              </label>
              <PendingInput
                value={filters.pending_at}
                suggestions={(dropdowns.lists.pending_at || []).filter((o) => o.active).map((o) => o.value)}
                onChange={(v) => {
                  setFilters((f) => ({ ...f, pending_at: v }));
                  setPage(1);
                }}
              />
            </div>
            ))}

            {cell('ob_month', (
            <div className="fl">
              <label className={LABEL}>
                Tháng OB (VD: Nov&apos;26)
              </label>
              <input
                type="text"
                value={filters.ob_month}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, ob_month: e.target.value }));
                  setPage(1);
                }}
                placeholder="Nov'26, Dec'26"
                className={`${FIELD_SM} w-full font-mono-tabular`}
              />
            </div>
            ))}

            {cell('loss', (
            <div className="fl">
              <label className={LABEL} title="Hồ sơ có ít nhất 1 bước bị loại / không đi tiếp thuộc nhóm lý do này">
                Lý do mất ứng viên
              </label>
              <HeaderFilter
                label="Lý do mất ứng viên"
                all="Tất cả"
                keepAll
                className={MULTI_CLS}
                options={() => Object.values(LOSS_LABEL)}
                value={filters.loss ? splitValues(filters.loss).map((v) => LOSS_LABEL[v] ?? v) : undefined}
                onChange={(vs) => {
                  setFilters((f) => ({ ...f, loss: joinValues(Object.keys(LOSS_LABEL).filter((v) => vs?.includes(LOSS_LABEL[v]))) }));
                  setPage(1);
                }}
              />
            </div>
            ))}

            {cell('rehire', (
            <div className="fl">
              <label className={LABEL}>
                Không nên tuyển lại
              </label>
              <label className="inline-flex items-center gap-1.5 py-1.5 text-xs text-red-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.rehire}
                  onChange={(e) => {
                    setFilters((f) => ({ ...f, rehire: e.target.checked }));
                    setPage(1);
                  }}
                />
                Chỉ hồ sơ có cờ
              </label>
            </div>
            ))}

            {DATE_FILTERS.map(([label, from, to]) => cell(from, (
              <DateRangeField
                label={label}
                from={filters[from]}
                to={filters[to]}
                onChange={(a, b) => {
                  setFilters((f) => ({ ...f, [from]: a, [to]: b }));
                  setPage(1);
                }}
              />
            )))}

            {shownExtra.map((k) => {
              const field = FIELD_BY_KEY[k];
              return (
                <FilterCell key={k} wide={isWide(field)} onRemove={removeCell(k)}>
                <ExtraFilterField
                  field={field}
                  cond={extra[k] ?? {}}
                  options={(dropdowns.lists[(field.dropdownListKey || '') as keyof typeof dropdowns.lists] || []).map((o) => o.value)}
                  onChange={(c) => {
                    setFilters((f) => ({ ...f, extra: setExtra(f.extra, k, c) }));
                    setPage(1);
                  }}
                />
                </FilterCell>
              );
            })}
            {extraFields && <AddFilterButton shown={filterKeys} custom={extraFields.length > 0} onChange={changeShown} />}

            <div className="flex items-start gap-1.5">
              {extraFields && filterKeys.length > 0 && (
                <button type="button" aria-pressed={trimming} onClick={() => setTrimming((v) => !v)} className={trimming ? BTN.outlineOn : BTN.outline}>
                  {trimming ? 'Xong' : 'Bớt ô'}
                </button>
              )}
              <button
                type="button"
                title="Xóa toàn bộ bộ lọc"
                onClick={clearAllFilters}
                className={BTN.outline}
              >
                Xóa lọc
              </button>
            </div>
          </div>
        )}

        {showFilters && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {cell('stuck', (
          <label className="pr-4 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
            <Hourglass className="w-3.5 h-3.5" />
            <select
              value={filters.stuck}
              onChange={(e) => {
                const v = e.target.value as '' | 'stuck' | 'treo';
                setFilters((f) => ({ ...f, stuck: v }));
                if (v) {
                  setSortBy('stuck_days');
                  setSortDir('desc');
                } else if (sortBy === 'stuck_days') {
                  setSortBy('id');
                }
                setPage(1);
              }}
              className={`px-1.5 py-1 text-xs border rounded-sm bg-white ${filters.stuck ? 'border-amber-400 text-amber-800' : 'border-slate-300 text-slate-700'}`}
              title="Hồ sơ nằm ở một bước chờ quá số ngày quy định (Cài đặt → Drop-list → Ngưỡng hồ sơ kẹt)"
            >
              <option value="">Kẹt bước: tất cả</option>
              <option value="stuck">Chỉ hồ sơ kẹt</option>
              <option value="treo">Hồ sơ treo (chờ quá lâu)</option>
            </select>
          </label>
          ))}

          {cell('dup', (
          <label className="pr-4 inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 cursor-pointer">
            <input
              type="checkbox"
              checked={filters.dup}
              onChange={(e) => {
                setFilters((f) => ({ ...f, dup: e.target.checked }));
                setPage(1);
              }}
              className="rounded-sm border-red-300 text-red-600"
            />
            <span>Chỉ hiện hồ sơ trùng SĐT</span>
          </label>
          ))}

        </div>
        )}

        {showGroupBar && (
        <div className="mt-2.5 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowCols(true)}
            className={`${customCols ? BTN.primarySm : BTN.outlineSm} mr-1`}
            title={customCols ? 'Đang dùng cột tùy chỉnh' : 'Tùy chỉnh cột'}
          >
            <Columns className="w-4 h-4" /> Tùy chỉnh cột
          </button>
          <span className="text-xs font-semibold text-slate-600 mr-1">Nhóm cột (Click để ẩn/hiện):</span>
          {SECTIONS.map((sec) => {
            const isHidden = Boolean(collapsedGroups[sec.id]);
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() =>
                  setCollapsedGroups((prev) => ({
                    ...prev,
                    [sec.id]: !prev[sec.id],
                  }))
                }
                className={isHidden ? `${chipBtn(false)} line-through !text-muted` : chipBtn(true)}
              >
                {sec.shortTitle}
              </button>
            );
          })}
        </div>
        )}
        </div>

      {errorMsg && (
        <Banner tone="error" className="m-2.5 mt-0">{errorMsg}</Banner>
      )}
      {loadError && items.length > 0 && (
        <Banner tone="error" className="m-2.5 mt-0" action={<button type="button" className={LINK_BTN} onClick={() => void fetchCandidates()}>Thử lại</button>}>{loadError}</Banner>
      )}
      <BulkBar count={picked.size} onClear={() => setPicked(new Map())} className="mx-2.5 mb-2.5">
        <MenuButton label="Xuất Excel các dòng đã chọn" disabled={exporting} className={BTN.outlineSm} actions={exportChoices([...picked.values()])}>
          <FileSpreadsheet className="w-3.5 h-3.5" /> <span>{exporting ? 'Đang xuất...' : 'Xuất Excel'}</span> <ChevronDown className="w-3 h-3" />
        </MenuButton>
      </BulkBar>

      {hiddenCol && (
        <div className="flex flex-wrap items-center gap-3 px-3 py-1.5 text-xs text-slate-600 border-t border-line">
          <span>{`Đã ẩn cột ${hiddenCol.label}. Bấm "Lưu view" để giữ cho lần sau.`}</span>
          <button type="button" className={LINK_BTN} onClick={() => { setColPrefs(hiddenCol.before); setHiddenCol(null); }}>Hoàn tác</button>
          <button type="button" className="text-slate-500 hover:underline" onClick={() => setHiddenCol(null)}>Đóng</button>
        </div>
      )}
      {/* High-Density 61-Column Data Grid with Pinned Code & Name */}
      <div className="border-t border-line rounded-b-xl overflow-hidden">
        <DataTable<CandidateRecord>
          id="candidates"
          maxHeight="max(360px, calc(100dvh - 140px))"
          rows={items}
          columns={columns}
          rowKey={(row) => row.id}
          loading={loading}
          failed={loadError ? { title: loadError, onRetry: () => void fetchCandidates() } : null}
          empty={isFiltered
            ? {
              kind: 'filtered', title: 'Không có hồ sơ khớp bộ lọc.', hint: `Đang bật ${activeFilterCount} ô lọc${debouncedSearch.trim() ? ' và ô tìm kiếm' : ''}.`,
              actions: [{ label: 'Xóa bộ lọc', icon: FilterX, onClick: clearAllFilters }],
            }
            : {
              icon: Users, title: 'Chưa có hồ sơ nào.', hint: 'Thêm ứng viên đầu tiên hoặc nhập từ Excel.',
              actions: [
                { label: 'Thêm ứng viên', icon: Plus, onClick: onCreateNew },
                ...(onImportExcel && user.role === 'admin' ? [{ label: 'Nhập Excel', icon: FileSpreadsheet, onClick: onImportExcel }] : []),
              ],
            }}
          selection={{
            has: (row) => picked.has(Number(row.id)),
            set: (rows, on) => setPicked((m) => {
              const next = new Map(m);
              for (const row of rows) if (on) next.set(Number(row.id), row); else next.delete(Number(row.id));
              return next;
            }),
            label: (row) => `Chọn ${String(row.full_name || row.candidate_code)}`,
          }}
          actionsLabel={(row) => `Thao tác với ${String(row.full_name || row.candidate_code)}`}
          actions={(row) => [
            { label: canUserEditRow(row) ? 'Mở hồ sơ để sửa' : 'Xem hồ sơ (chỉ xem)', icon: <Edit3 className="w-3.5 h-3.5" />, onClick: () => onEditCandidate(row), quick: true },
            { label: 'Bình luận nội bộ', icon: <MessageSquare className="w-3.5 h-3.5" />, onClick: () => setCommentRow(row), quick: true },
            { label: 'Xem toàn bộ thông tin', icon: <Eye className="w-3.5 h-3.5" />, onClick: () => openDetail(row) },
          ]}
          copyText={copyCell}
          grip={(row) => (canDragRow(row) ? 'Nắm vào đây, kéo vào thẻ R1 / Đạt R1 / LU / OB ở trên để chuyển bước' : null)}
          rowProps={(row, i) => {
            const pos = boardPosition(row as unknown as Record<string, unknown>);
            const canDrag = canDragRow(row);
            return {
              'data-tour': i === 0 ? 'cand-row' : undefined,
              draggable: canDrag,
              onDragStart: (e) => {
                dragRef.current = { id: Number(row.id), row_version: Number(row.row_version), full_name: String(row.full_name || ''), col: pos.col, failedAt: pos.failedAt };
                e.dataTransfer.setData('text/plain', String(row.id));
                e.dataTransfer.effectAllowed = 'move';
              },
              onDragEnd: () => { dragRef.current = null; },
              onDoubleClick: () => openDetail(row),
              onClick: (e) => {
                // Điện thoại/cảm ứng: chạm 1 lần vào dòng để xem chi tiết (không có nhấp đúp & kéo thả).
                if (!window.matchMedia('(max-width: 767px), (pointer: coarse)').matches) return;
                if ((e.target as HTMLElement).closest('button, a, input, select, textarea, label')) return;
                openDetail(row);
              },
              title: 'Kéo chuột qua các ô rồi Ctrl+C để copy. Nhấp đúp để xem toàn bộ thông tin',
              className: `cursor-pointer ${row.is_archived ? 'bg-slate-100/70 text-slate-500' : ''}`,
            };
          }}
          onHide={hideColumn}
          sort={{ by: sortBy, dir: sortDir, columns: SORT_COLS, onSort: handleSort }}
          widths={colPrefs.widths ?? NO_WIDTHS}
          onWidths={(widths) => setColPrefs((v) => ({ ...v, widths }))}
        />

        {/* Pagination Footer */}
        {!(loadError && items.length === 0) && (
        <Pagination
          className="border-t border-line"
          page={page}
          totalPages={totalPages}
          onPage={setPage}
          total={total}
          pageSize={pageSize}
          sizes={[25, 50, 100]}
          onPageSize={(n) => { setPageSize(n); setPage(1); }}
        >
          {refreshing && (
            <span className="inline-flex items-center gap-1 text-steel" title="Đang hiện dữ liệu lần trước, bản mới nhất đang được tải">
              <span className="h-2 w-2 animate-pulse rounded-full bg-steel" aria-hidden="true" />
              Đang cập nhật…
            </span>
          )}
          <span className="hidden lg:inline">Gợi ý: Nhấp đúp vào một dòng để xem toàn bộ thông tin.</span>
        </Pagination>
        )}
      </div>

      </div>
      {showCols && (
        <ColumnCustomizer
          fields={VISIBLE_FIELDS.filter((f) => !f.pinned)}
          current={scrollableFields.map((f) => f.key)}
          onSave={(visible, order) => saveView({ visible, order, widths: colPrefs.widths ?? {} })}
          onReset={() => saveView({ visible: null, order: [], widths: {} })}
          onClose={() => setShowCols(false)}
        />
      )}
      {detailRow && (
        <CandidateDetailModal
          candidate={detailRow}
          user={user}
          canEdit={canUserEditRow(detailRow)}
          error={detailError}
          onClose={() => setDetailRow(null)}
          onDeleted={() => {
            setDetailRow(null);
            fetchCandidates();
            setKpiKey((k) => k + 1);
          }}
          onEdit={() => onEditCandidate(detailRow)}
          onMove={async (target) => {
            const updated = await candidateService.moveCandidate(Number(detailRow.id), target, Number(detailRow.row_version));
            setDetailRow(updated);
            fetchCandidates();
            setKpiKey((k) => k + 1);
          }}
        />
      )}

      {commentRow && (
        <Modal onClose={() => setCommentRow(null)} title="Bình luận nội bộ" subtitle={<span data-no-i18n>{String(commentRow.full_name || '—')} ({String(commentRow.candidate_code || '')})</span>} bodyClassName="">
<CommentsPanel candidateId={Number(commentRow.id)} user={user} />
</Modal>
      )}

      {cvImport && (
        <CvBulkImport
          user={user}
          dropdowns={dropdowns}
          onClose={() => setCvImport(false)}
          onCreated={() => { fetchCandidates(); setKpiKey((k) => k + 1); }}
        />
      )}

      {formModal && (
        <Modal onClose={closeFormModal} label="Hồ sơ ứng viên" size="2xl" align="top" dismissable={false} className="!bg-ice">
<CandidateFormView
              user={user}
              dropdowns={dropdowns}
              editingCandidate={formModal.candidate}
              onDirtyChange={setFormDirty}
              onSaved={(_cand: CandidateRecord, stayForNext?: boolean) => {
                fetchCandidates();
                if (!stayForNext) {
                  setFormDirty(false);
                  setFormModal(null);
                } else {
                  setFormModal({ candidate: null });
                }
              }}
              onCancel={closeFormModal}
              onRefreshDropdowns={onRefreshDropdowns}
            />
</Modal>
      )}

      {/* Conflict Modal for Inline Editing */}
      {conflictState && editingCell && (
        <ConflictResolutionModal
          serverRow={conflictState.serverRow}
          localDraft={conflictState.localDraft}
          onAcceptServerVersion={(serverCand) => {
            setItems((prev) =>
              prev.map((it) => (it.id === serverCand.id ? serverCand : it))
            );
            setConflictState(null);
            setEditingCell(null);
          }}
          onForceSaveLocalVersion={(latestVersion) => {
            const targetRow = items.find((r) => r.id === editingCell.rowId);
            if (targetRow) {
              commitInlineEdit(
                targetRow,
                editingCell.fieldKey,
                editingCell.value,
                latestVersion
              );
            }
          }}
          onClose={() => setConflictState(null)}
        />
      )}
    </div>
  );
};
