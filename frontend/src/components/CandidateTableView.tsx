import { createPortal } from 'react-dom';
import { missingEmpId, valueLabel } from '../../../shared/formRules.ts';
import { useHeroTitleSlot } from './PageHero.tsx';
import { ColumnTools } from './ColumnTools.tsx';
import { SORT_COLS } from '../services/adminCatalog.ts';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { PipelineKpiStrip, type DraggedCandidate } from './PipelineKpiStrip.tsx';
import { BTN } from './ui.tsx';
import { boardPosition, BOARD_SUBS } from '../../../shared/pipelineRules.ts';
import {
  Filter,
  Plus,
  Edit3,
  MessageSquare,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  Columns,
  AlertTriangle,
  Save,
  ShieldAlert,
  Hourglass,
  FilterX,
  Users,
  FileSpreadsheet,
} from 'lucide-react';
import { STUCK_STATE_LABEL, stuckBadge, type StuckState } from '../services/stuckService.ts';
import { FIELD_CATALOG, VISIBLE_FIELDS, SECTIONS, sectionOfPart, type FieldDefinition } from '../../../shared/fieldCatalog.ts';
import { StageBadge } from './StageBadge.tsx';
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
import { StatusChip } from './StatusChip.tsx';
import { RowActionsMenu } from './RowActionsMenu.tsx';
import { SearchableSelect } from './SearchableSelect.tsx';
import { CandidateQuickSearch } from './CandidateQuickSearch.tsx';
import { ConflictResolutionModal } from './ConflictResolutionModal.tsx';
import { CandidateFormView } from './CandidateFormView.tsx';
import { CandidateDetailModal } from './CandidateDetailModal.tsx';
import { CommentsPanel } from './CommentsPanel.tsx';
import { requiredDocuments } from '../../../shared/documentRules.ts';
import { DateRangeField } from './DateRangeField.tsx';
import { MATCHED_BY_LABEL, rehireService } from '../services/rehireService.ts';
import { SavedFiltersBar } from './SavedFiltersBar.tsx';
import { EMPTY_FILTERS, type FilterValues } from '../services/savedFiltersService.ts';
import { REASON_GROUP_LABEL } from '../../../shared/reasonRules.ts';
import { countActive } from '../services/savedFiltersLogic.ts';
import { EmptyRow } from './EmptyState.tsx';

const NO_WIDTHS: Record<string, number> = {};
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
const TENOR_BUCKETS =['<1D', '<3D', '<7D', '<15D', '<30D', '>30D'];

export const CandidateTableView: React.FC<CandidateTableViewProps> = ({
  user,
  dropdowns,
  globalSearch,
  onRefreshDropdowns,
  initialStuck = '',
  onImportExcel,
  toolbarExtra,
}) => {
  // Popups: the entry form (new / edit) and the read-only detail opened by double-clicking a row.
  const [formModal, setFormModal] = useState<{ candidate: CandidateRecord | null } | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [detailRow, setDetailRow] = useState<CandidateRecord | null>(null);
  const [detailError, setDetailError] = useState('');
  const onCreateNew = () => setFormModal({ candidate: null });
  const onEditCandidate = (c: CandidateRecord) => {
    setDetailRow(null);
    setFormModal({ candidate: c });
  };
  const closeFormModal = () => {
    if (formDirty && !window.confirm('Có thay đổi chưa lưu. Đóng cửa sổ và bỏ các thay đổi?')) return;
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

  // Sorting
  const [sortBy, setSortBy] = useState<string>(initialStuck ? 'stuck_days' : 'id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Search & Filters
  const [localSearch, setLocalSearch] = useState<string>(globalSearch);
  const [showFilters, setShowFilters] = useState<boolean>(false); // bộ lọc nâng cao ẩn mặc định, bấm nút để mở
  const [showGroupBar, setShowGroupBar] = useState<boolean>(false); // hàng "Nhóm cột" (10 nhóm) ẩn mặc định, bấm nút để mở
  const [filters, setFilters] = useState<FilterValues>({ ...EMPTY_FILTERS, stuck: initialStuck });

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
  const activeFilterCount = countActive(filters);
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
      ob_month: filters.ob_month.trim(),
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
    try {
      const res = await candidateService.listCandidates(params);
      if (seq !== listSeq.current) return;
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err: unknown) {
      if (seq !== listSeq.current) return;
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách ứng viên.');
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
  const handleExport = async () => {
    setExporting(true);
    setErrorMsg('');
    try {
      await candidateService.downloadCandidatesExport(buildQueryParams());
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xuất file Excel.');
    } finally {
      setExporting(false);
    }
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
      <div className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm">
        <div className="p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {!searchInHero && <div className="w-full min-w-0">{quickSearch}</div>}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => { setShowFilters((prev) => !prev); setShowGroupBar(false); }}
                aria-expanded={showFilters}
                className={`inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg text-[#10205E] transition-colors whitespace-nowrap ${showFilters ? 'bg-[#E8ECF8] ring-1 ring-[#10205E]' : 'bg-[#F1F4FA] hover:bg-[#E8ECF8]'}`}
              >
                <Filter className="w-3.5 h-3.5" />
                <span>Bộ lọc</span>
                {activeFilterCount > 0 && (
                  <span className="min-w-[1.25rem] h-5 px-1 inline-flex items-center justify-center rounded-full bg-[#10205E] text-white text-[11px]" data-no-i18n>
                    {activeFilterCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => { setShowGroupBar((prev) => !prev); setShowFilters(false); }}
                aria-expanded={showGroupBar}
                className={`inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg text-[#10205E] transition-colors whitespace-nowrap ${showGroupBar ? 'bg-[#E8ECF8] ring-1 ring-[#10205E]' : 'bg-[#F1F4FA] hover:bg-[#E8ECF8]'}`}
              >
                <Columns className="w-3.5 h-3.5" />
                <span>Cột</span>
              </button>
              <button
                type="button"
                onClick={handleSaveView}
                disabled={!viewDirty || viewState === 'saving'}
                title={viewDirty ? 'Lưu cột đang hiện, thứ tự và độ rộng vào tài khoản của bạn' : 'View hiện tại đã được lưu'}
                className={`inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${viewDirty ? 'bg-[#10205E] text-white hover:bg-[#1B2F7A]' : 'bg-[#F1F4FA] text-slate-500'}`}
              >
                {viewState === 'saved' && !viewDirty ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                <span>{viewState === 'saving' ? 'Đang lưu...' : viewState === 'saved' && !viewDirty ? 'Đã lưu view' : 'Lưu view'}</span>
              </button>
            </div>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
              {toolbarExtra}
              <button
                type="button"
                disabled={exporting}
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-emerald-700 bg-white border border-[#D5DBE6] rounded-lg hover:bg-emerald-50 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{exporting ? 'Đang xuất...' : 'Xuất Excel'}</span>
              </button>
              <button
                type="button"
                data-tour="cand-new"
                onClick={onCreateNew}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-[#10205E] rounded-lg hover:bg-[#1B2F7A] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ứng viên mới</span>
              </button>
            </div>
          </div>

        {/* Task 29: bộ lọc đã lưu. Ẩn bằng CSS, không gỡ ra: lúc mount nó tự áp bộ lọc mặc định. */}
        <div className={showFilters ? 'mt-2.5' : 'hidden'}>
        <SavedFiltersBar
          isAdmin={user.role === 'admin'}
          filters={filters}
          sortBy={sortBy}
          sortDir={sortDir}
          skipDefault={Boolean(initialStuck)}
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
            <div className="fl">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                PIC phụ trách
              </label>
              <select
                value={filters.pic}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, pic: e.target.value }));
                  setPage(1);
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="">Tất cả PIC</option>
                {(dropdowns.lists.pic || []).filter((o) => o.active).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value}
                  </option>
                ))}
              </select>
            </div>

            <div className="fl">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Vị trí (Position)
              </label>
              <select
                value={filters.position}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, position: e.target.value }));
                  setPage(1);
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="">Tất cả vị trí</option>
                {(dropdowns.lists.position || []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value}
                  </option>
                ))}
              </select>
            </div>

            <div className="fl">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Điểm làm việc (Site)
              </label>
              <select
                value={filters.site}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, site: e.target.value }));
                  setPage(1);
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="">Tất cả Site</option>
                {(dropdowns.lists.site || []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value}
                  </option>
                ))}
              </select>
            </div>

            <div className="fl">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nguồn chính (Source)
              </label>
              <select
                value={filters.source}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, source: e.target.value }));
                  setPage(1);
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="">Tất cả Nguồn</option>
                {distinctSources.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="fl">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Kết quả V1 (R1_STT)
              </label>
              <select
                value={filters.r1_status}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, r1_status: e.target.value }));
                  setPage(1);
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="">Tất cả R1_STT</option>
                {(dropdowns.lists.r1_status || []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value}
                  </option>
                ))}
              </select>
            </div>

            <div className="fl">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Kết quả V2 (R2_STT)
              </label>
              <select
                value={filters.r2_status}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, r2_status: e.target.value }));
                  setPage(1);
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="">Tất cả R2_STT</option>
                {(dropdowns.lists.r2_status || []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value}
                  </option>
                ))}
              </select>
            </div>

            <div className="fl">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Trạng thái OB (OB Status)
              </label>
              <select
                value={filters.ob_status}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, ob_status: e.target.value }));
                  setPage(1);
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="">Tất cả OB Status</option>
                {(dropdowns.lists.ob_status || []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value}
                  </option>
                ))}
              </select>
            </div>

            <div className="fl">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Làm việc (Emp_STT)
              </label>
              <select
                value={filters.emp_status}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, emp_status: e.target.value }));
                  setPage(1);
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="">Tất cả Emp_STT</option>
                {(dropdowns.lists.emp_status || []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value}
                  </option>
                ))}
              </select>
            </div>

            <div className="fl">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Thâm niên (Tenor)
              </label>
              <select
                value={filters.tenor}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, tenor: e.target.value }));
                  setPage(1);
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="">Tất cả Tenor</option>
                {TENOR_BUCKETS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div className="fl">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tháng OB (VD: Nov&apos;26)
              </label>
              <input
                type="text"
                value={filters.ob_month}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, ob_month: e.target.value }));
                  setPage(1);
                }}
                placeholder="VD: Nov'26"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white font-mono-tabular"
              />
            </div>

            <div className="fl">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Lý do mất ứng viên
              </label>
              <select
                value={filters.loss}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, loss: e.target.value }));
                  setPage(1);
                }}
                title="Hồ sơ có ít nhất 1 bước bị loại / không đi tiếp thuộc nhóm lý do này"
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="">Tất cả</option>
                <option value="company">{REASON_GROUP_LABEL.company}</option>
                <option value="candidate">{REASON_GROUP_LABEL.candidate}</option>
                <option value="contact">{REASON_GROUP_LABEL.contact}</option>
                <option value="other">Khác / chưa ghi lý do</option>
              </select>
            </div>

            <div className="fl">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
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

            <div className="col-span-2 flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <DateRangeField
                  label="Khoảng ngày (V1 / OB)"
                  from={filters.date_from_display}
                  to={filters.date_to_display}
                  onChange={(a, b) => {
                    setFilters((f) => ({ ...f, date_from_display: a, date_to_display: b }));
                    setPage(1);
                  }}
                />
              </div>
              <button
                type="button"
                title="Xóa toàn bộ bộ lọc"
                onClick={clearAllFilters}
                className="h-10 px-3 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 shrink-0"
              >
                Xóa lọc
              </button>
            </div>
          </div>
        )}

        {showFilters && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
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
              className={`px-1.5 py-1 text-xs border rounded bg-white ${filters.stuck ? 'border-amber-400 text-amber-800' : 'border-slate-300 text-slate-700'}`}
              title="Hồ sơ nằm ở một bước chờ quá số ngày quy định (Cài đặt → Drop-list → Ngưỡng hồ sơ kẹt)"
            >
              <option value="">Kẹt bước: tất cả</option>
              <option value="stuck">Chỉ hồ sơ kẹt</option>
              <option value="treo">Hồ sơ treo (chờ quá lâu)</option>
            </select>
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 cursor-pointer">
            <input
              type="checkbox"
              checked={filters.dup}
              onChange={(e) => {
                setFilters((f) => ({ ...f, dup: e.target.checked }));
                setPage(1);
              }}
              className="rounded border-red-300 text-red-600"
            />
            <span>Chỉ hiện hồ sơ trùng SĐT</span>
          </label>

        </div>
        )}

        {showGroupBar && (
        <div className="mt-2.5 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowCols(true)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border mr-1 ${customCols ? 'bg-[#10205E] text-white border-[#10205E]' : 'bg-white text-blue-700 border-blue-300 hover:bg-blue-50'
              }`}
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
                className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${isHidden
                  ? 'bg-slate-100 text-slate-500 border-slate-200 line-through'
                  : 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
                  }`}
              >
                {sec.shortTitle}
              </button>
            );
          })}
        </div>
        )}
        </div>

      {errorMsg && (
        <div className="m-2.5 mt-0 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {hiddenCol && (
        <div className="flex flex-wrap items-center gap-3 px-3 py-1.5 text-xs text-slate-600 border-t border-[#E6EAF1]">
          <span>{`Đã ẩn cột ${hiddenCol.label}. Bấm "Lưu view" để giữ cho lần sau.`}</span>
          <button type="button" className="text-blue-700 hover:underline" onClick={() => { setColPrefs(hiddenCol.before); setHiddenCol(null); }}>Hoàn tác</button>
          <button type="button" className="text-slate-500 hover:underline" onClick={() => setHiddenCol(null)}>Đóng</button>
        </div>
      )}
      {/* High-Density 61-Column Data Grid with Pinned Code & Name */}
      <div className="border-t border-[#E6EAF1] rounded-b-xl overflow-hidden">
        <div className="overflow-auto relative max-h-[max(360px,calc(100dvh-140px))]">
<ColumnTools id="candidates" locked={['#0', ...pinnedFields.map((f) => f.key)]} onHide={hideColumn}
  sort={{ by: sortBy, dir: sortDir, columns: SORT_COLS, onSort: handleSort }}
  widths={colPrefs.widths ?? NO_WIDTHS} onWidths={(widths) => setColPrefs((v) => ({ ...v, widths }))}>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
                {/* Action column pinned at left 0 */}
                <th className="sticky left-0 top-0 z-30 bg-slate-100 py-2.5 px-2 border-r border-slate-200 w-[84px] min-w-[84px] text-center">
                  Thao tác
                </th>

                {pinnedFields.map((pf) => {
                  return (
                    <th
                      key={pf.key}
                      data-col={pf.key}
                      className={`sticky top-0 z-20 md:z-30 md:left-[84px] bg-slate-100 py-2.5 px-2 border-r border-slate-200 w-[180px] min-w-[180px]`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate">
                          <span className="text-slate-500 font-mono-tabular mr-1">
                            #{pf.index}
                          </span>
                          {pf.label}
                        </span>
                      </div>
                    </th>
                  );
                })}

                {/* Scrollable Fields */}
                {scrollableFields.map((field) => (
                  <th
                    key={field.key}
                    data-col={field.key}
                    className="sticky top-0 z-20 bg-slate-100 py-2.5 px-2 border-r border-slate-200 whitespace-nowrap"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span>
                        <span className="text-slate-500 font-mono-tabular mr-1">
                          #{field.index}
                        </span>
                        {field.label}
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-[#EEF1F6]">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3 px-3 bg-slate-50 border-r border-slate-100" />
                    <td className="py-3 px-3 bg-slate-50 border-r border-slate-100">
                      <div className="h-3.5 bg-slate-200 rounded w-20" />
                    </td>
                    <td className="py-3 px-3 bg-slate-50 border-r border-slate-100">
                      <div className="h-3.5 bg-slate-200 rounded w-32" />
                    </td>
                    {scrollableFields.slice(0, 8).map((f) => (
                      <td key={f.key} className="py-3 px-3 border-r border-slate-100">
                        <div className="h-3.5 bg-slate-100 rounded w-24" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : items.length === 0 ? (
                isFiltered ? (
                  <EmptyRow
                    colSpan={3 + scrollableFields.length}
                    kind="filtered"
                    title="Không có hồ sơ khớp bộ lọc."
                    hint={`Đang bật ${activeFilterCount} ô lọc${debouncedSearch.trim() ? ' và ô tìm kiếm' : ''}.`}
                    actions={[{ label: 'Xóa bộ lọc', icon: FilterX, onClick: clearAllFilters }]}
                  />
                ) : (
                  <EmptyRow
                    colSpan={3 + scrollableFields.length}
                    icon={Users}
                    title="Chưa có hồ sơ nào."
                    hint="Thêm ứng viên đầu tiên hoặc nhập từ Excel."
                    actions={[
                      { label: 'Thêm ứng viên', icon: Plus, onClick: onCreateNew },
                      ...(onImportExcel && user.role === 'admin' ? [{ label: 'Nhập Excel', icon: FileSpreadsheet, onClick: onImportExcel }] : []),
                    ]}
                  />
                )
              ) : (
                items.map((row) => {
                  const editable = canUserEditRow(row);
                  const renderCell = (field: FieldDefinition, isPinnedIdx?: number) => {
                    const isEditingThis =
                      editingCell?.rowId === row.id && editingCell?.fieldKey === field.key;
                    const rawVal = field.type === 'readonly_timestamp' ? fmtTimestamp(String(row[field.key] ?? '')) : String(row[field.key] ?? '');
                    const _isReadonly =
                      field.type === 'readonly_timestamp' ||
                      field.type === 'readonly_computed' ||
                      (field.key === 'pic' && user.role === 'pic');

                    const stickyClass =
                      isPinnedIdx === 0
                        ? 'md:sticky md:left-[84px] md:z-10 bg-white group-hover:bg-slate-50 w-[180px] min-w-[180px] font-semibold text-slate-900'
                        : '';

                    if (isEditingThis) {
                      return (
                        <td
                          key={field.key}
                          className={`py-1.5 px-2 border-r border-[#EEF1F6] bg-blue-50/50 align-top ${stickyClass}`}
                        >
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
                                  className="w-full px-2 py-1 text-xs bg-white border border-blue-500 rounded focus:outline-none"
                                />
                                <button
                                  type="button"
                                  disabled={savingInline}
                                  onClick={() =>
                                    commitInlineEdit(row, field.key, editingCell.value)
                                  }
                                  className="p-1 text-white bg-[#10205E] rounded hover:bg-[#1B2F7A]"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCell(null)}
                                  className="p-1 text-slate-500 bg-slate-200 rounded hover:bg-slate-300"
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
                        </td>
                      );
                    }

                    const isMono =
                      field.type === 'phone' ||
                      field.type === 'date' ||
                      field.type === 'time' ||
                      field.type === 'money' ||
                      field.type === 'percentage' ||
                      field.type === 'readonly_timestamp' ||
                      field.key === 'ob_month' ||
                      field.key === 'tenor';

                    return (
                      <td
                        key={field.key}
                        title={row.dup && (field.key === 'full_name' || field.key === 'phone') ? dupText(row.dup) : undefined}
                        style={row.dup && (field.key === 'full_name' || field.key === 'phone') ? { backgroundColor: '#fef2f2', color: '#b91c1c', fontWeight: 600 } : undefined}
                        className={`py-2 px-2 border-r border-[#EEF1F6] whitespace-nowrap ${stickyClass} ${isMono ? 'font-mono-tabular' : ''
                          } ${field.type === 'money' || field.type === 'percentage' ? 'text-right' : ''} ${''
                          }`}
                      >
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
                        {field.key === 'full_name' &&
                          (/^(Accepted|Joined)$/.test(String(row.ob_status || '')) || row.offer_status === 'Đã accept') &&
                          requiredDocuments(String(row.position || ''), String(row.rank || '')).some((k) => !String(row[k] || '')) && (
                            <span
                              className="ml-2 px-1.5 py-0.5 text-xs font-bold text-red-700 bg-red-100 rounded"
                              title="Thiếu giấy tờ bắt buộc (mục 7)"
                            >
                              Thiếu giấy tờ
                            </span>
                          )}
                        {field.key === 'full_name' && missingEmpId(row as unknown as Record<string, unknown>) && (
                          <span className="ml-2 px-1.5 py-0.5 text-xs font-bold text-amber-800 bg-amber-100 rounded" title="Đã Joined nhưng chưa có Emp_ID.">
                            Thiếu Emp_ID
                          </span>
                        )}
                        {field.key === 'full_name' && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-1">
                            <StageBadge candidate={row as unknown as Record<string, unknown>} />
                            {(row.stuck_level === 'stuck' || row.stuck_level === 'treo') && (
                              <span
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs font-bold ${
                                  row.stuck_level === 'stuck' ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-slate-100 text-slate-600 border border-slate-300'
                                }`}
                                title={`Đang ở bước "${STUCK_STATE_LABEL[row.stuck_state as StuckState] || ''}" ${row.stuck_days} ngày (ngưỡng ${row.stuck_limit} ngày)`}
                              >
                                <Hourglass className="w-3 h-3" />
                                {row.stuck_level === 'stuck' ? stuckBadge(Number(row.stuck_days)) : `Treo ${row.stuck_days} ngày`}
                              </span>
                            )}
                            {rehireFlags[String(row.id)] && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs font-bold bg-red-600 text-white"
                                title={`Không nên tuyển lại: ${rehireFlags[String(row.id)].reason_group} (khớp ${rehireFlags[String(row.id)].matched_by.map((k) => MATCHED_BY_LABEL[k] || k).join(', ')})`}
                              >
                                <ShieldAlert className="w-3 h-3" /> Không tuyển lại
                              </span>
                            )}
                            {row.cccd_dup && (
                              <span
                                className="px-1.5 py-0.5 rounded text-xs font-bold bg-red-50 text-red-700 border border-red-200"
                                title={dupText(row.cccd_dup).replace('số điện thoại', 'số CCCD')}
                              >
                                Trùng CCCD
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                    );
                  };

                  const pos = boardPosition(row as unknown as Record<string, unknown>);
                  const canDrag = kpiEnabled && editable && !row.is_archived;
                  return (
                    <tr
                      key={row.id}
                      data-tour={items[0] === row ? 'cand-row' : undefined}
                      draggable={canDrag}
                      onDragStart={(e) => {
                        dragRef.current = { id: Number(row.id), row_version: Number(row.row_version), full_name: String(row.full_name || ''), col: pos.col, failedAt: pos.failedAt };
                        e.dataTransfer.setData('text/plain', String(row.id));
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        dragRef.current = null;
                      }}
                      onDoubleClick={() => {
                        setDetailError('');
                        setDetailRow(row);
                      }}
                      onClick={(e) => {
                        // Điện thoại/cảm ứng: chạm 1 lần vào dòng để xem chi tiết (không có nhấp đúp & kéo thả).
                        if (!window.matchMedia('(max-width: 767px), (pointer: coarse)').matches) return;
                        if ((e.target as HTMLElement).closest('button, a, input, select, textarea, label')) return;
                        setDetailError('');
                        setDetailRow(row);
                      }}
                      title={canDrag ? 'Kéo thả vào thẻ R1 / Đạt R1 / LU / OB ở trên để chuyển bước. Nhấp đúp để xem toàn bộ thông tin' : 'Nhấp đúp để xem toàn bộ thông tin'}
                      className={`group h-11 transition-colors cursor-pointer ${row.is_archived ? 'bg-slate-100/70 text-slate-500' : 'hover:bg-slate-50'
                        }`}
                    >
                      {/* Row Action Cell */}
                      <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 py-2 px-2 border-r border-[#EEF1F6] text-center">
                        <RowActionsMenu
                          label={`Thao tác với ${String(row.full_name || row.candidate_code)}`}
                          actions={[
                            {
                              label: editable ? 'Mở hồ sơ để sửa' : 'Xem hồ sơ (chỉ xem)',
                              icon: <Edit3 className="w-3.5 h-3.5" />,
                              onClick: () => onEditCandidate(row),
                            },
                            {
                              label: 'Bình luận nội bộ',
                              icon: <MessageSquare className="w-3.5 h-3.5" />,
                              onClick: () => setCommentRow(row),
                            },
                          ]}
                        />
                      </td>

                      {/* Pinned Full Name */}
                      {pinnedFields.map((pf, idx) => renderCell(pf, idx))}

                      {/* Scrollable Columns */}
                      {scrollableFields.map((f) => renderCell(f))}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
</ColumnTools>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 bg-white border-t border-[#EEF1F6] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>
              Tổng số: <strong className="font-mono-tabular text-slate-900">{total}</strong> ứng viên
            </span>
            {refreshing && (
              <span className="inline-flex items-center gap-1 text-blue-700" title="Đang hiện dữ liệu lần trước, bản mới nhất đang được tải">
                <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" aria-hidden="true" />
                Đang cập nhật…
              </span>
            )}
            <span>·</span>
            <span>
              Gợi ý: Nhấp đúp vào một dòng để xem toàn bộ thông tin.
            </span>
          </div>

          <div className="flex items-center gap-3">
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 px-2 rounded-md border border-[#D5DBE6] bg-white text-xs text-slate-800 focus:outline-none focus:border-[#10205E]"
            >
              <option value={25}>25 dòng / trang</option>
              <option value={50}>50 dòng / trang</option>
              <option value={100}>100 dòng / trang</option>
            </select>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className={`${BTN.outlineSm} !px-2`}
                aria-label="Trang trước"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2.5 font-mono-tabular font-medium text-slate-800">
                Trang {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className={`${BTN.outlineSm} !px-2`}
                aria-label="Trang sau"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCommentRow(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setCommentRow(null);
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="comment-dialog-title" className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 id="comment-dialog-title" className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-blue-600" /> Bình luận nội bộ
                </h2>
                <p className="text-xs text-slate-500 truncate" data-no-i18n>
                  {String(commentRow.full_name || '—')} ({String(commentRow.candidate_code || '')})
                </p>
              </div>
              <button type="button" onClick={() => setCommentRow(null)} title="Đóng" autoFocus className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200 rounded">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-5">
              <CommentsPanel candidateId={Number(commentRow.id)} user={user} />
            </div>
          </div>
        </div>
      )}

      {formModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-3 sm:p-6 overflow-y-auto">
          <div className="relative w-full max-w-6xl bg-slate-50 rounded-lg shadow-xl border border-slate-200">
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
          </div>
        </div>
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
