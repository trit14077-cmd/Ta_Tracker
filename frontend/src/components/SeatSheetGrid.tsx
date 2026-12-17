// Lưới nhập mã ghế, dựng theo tab NhapLieu của sheet "Request_Job Requisition": cùng 19 cột A→S, cùng màu header theo bên nhập.
// Sửa thẳng trong ô; mỗi lần sửa 1 dòng, bấm ✓ (hoặc Enter) để lưu. Quyền và quy tắc vẫn do seatService + DB kiểm.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, EyeOff, X } from 'lucide-react';
import { BTN } from './ui.tsx';
import { ToneChip, type Tone } from './StatusChip.tsx';
import { seatService, SeatValidationError, type SeatRequest } from '../services/seatService.ts';
import {
  SEAT_RANKING_CODES,
  SEAT_RANKS,
  SEAT_REGIONS,
  SEAT_STATUS_LABEL,
  formatSheetDate,
  normText,
  validateSeatRequest,
  type SeatInputKey,
  type SeatStatus,
} from '../../../shared/seatCodeRules.ts';
import { SEAT_ORG_LEVELS, seatOrgOptions, seatOrgSet, seatVungRequired, type SeatOrgLevel, type SeatOrgPath } from '../../../shared/seatOrgTree.ts';
import { seatPositionOptions, seatRankGroup, seatRankingOptions, type SeatPositionPair } from '../../../shared/seatPositions.ts';

type EditKey = SeatInputKey | 'cost_center';
type ColKey = EditKey | 'ngay_gui' | 'ma_ghe';
type Owner = 'TA' | 'HRSS' | 'HRBP' | 'Note chung';

const OWNER_COLOR: Record<Owner, string> = { TA: '#156082', HRSS: '#34A853', HRBP: '#FF6D01', 'Note chung': '#073763' };

const COLS: { key: ColKey; letter: string; owner: Owner; label: string; width: number; hidden?: boolean }[] = [
  { key: 'ngay_gui', letter: 'A', owner: 'TA', label: 'Ngày gửi', width: 88 },
  { key: 'ma_ghe', letter: 'B', owner: 'HRSS', label: 'Mã ghế', width: 88 },
  { key: 'ban', letter: 'C', owner: 'TA', label: 'Ban/ Chuỗi/ Khối', width: 170 },
  { key: 'don_vi', letter: 'D', owner: 'TA', label: 'Các đơn vị thành viên', width: 210 },
  { key: 'phong', letter: 'E', owner: 'TA', label: 'Phòng/ Bộ Phận/ Nhóm', width: 165 },
  { key: 'doi', letter: 'F', owner: 'TA', label: 'Đội', width: 205 },
  { key: 'to_nhom', letter: 'G', owner: 'TA', label: 'Tổ (PP/IB/OB/IN/GV)', width: 140 },
  { key: 'nhom_site', letter: 'H', owner: 'TA', label: 'Nhóm (Site)', width: 84 },
  { key: 'vung', letter: 'I', owner: 'TA', label: 'Phòng/Vùng/Miền', width: 145 },
  { key: 'nhom_chuc_danh', letter: 'J', owner: 'TA', label: 'Nhóm Chức Danh', width: 125 },
  { key: 'ranking_ap', letter: 'K', owner: 'HRBP', label: 'Ranking theo AP', width: 120 },
  { key: 'ranking_offer', letter: 'L', owner: 'TA', label: 'Ranking Offer', width: 110, hidden: true },
  { key: 'vi_tri_ap', letter: 'M', owner: 'HRBP', label: 'VỊ TRÍ THEO AP (JOB)', width: 265 },
  { key: 'vi_tri_offer_vi', letter: 'N', owner: 'TA', label: 'VỊ TRÍ THEO OFFER (Tiếng Việt)', width: 265, hidden: true },
  { key: 'vi_tri_offer_en', letter: 'O', owner: 'TA', label: 'VỊ TRÍ THEO OFFER (Tiếng Anh)', width: 240, hidden: true },
  { key: 'so_luong', letter: 'P', owner: 'TA', label: 'Số lượng', width: 70 },
  { key: 'quan_ly_truc_tiep', letter: 'Q', owner: 'TA', label: 'Quản lý trực tiếp', width: 155 },
  { key: 'cost_center', letter: 'R', owner: 'HRBP', label: 'Cost center', width: 110 },
  { key: 'note', letter: 'S', owner: 'Note chung', label: 'Note', width: 170 },
];

type Values = Record<EditKey, string>;
const EMPTY: Values = {
  ban: '', don_vi: '', phong: '', doi: '', to_nhom: '', nhom_site: '', vung: '', nhom_chuc_danh: '', ranking_ap: '', ranking_offer: '',
  vi_tri_ap: '', vi_tri_offer_vi: '', vi_tri_offer_en: '', so_luong: '1', quan_ly_truc_tiep: '', note: '', cost_center: '',
};
const valuesOf = (r: SeatRequest | null): Values => {
  const v = { ...EMPTY };
  if (r) (Object.keys(v) as EditKey[]).forEach((k) => { v[k] = String(r[k] ?? ''); });
  return v;
};

const STATUS_TONE: Record<SeatStatus, Tone> = { nhap: 'other', gui: 'info', xac_nhan: 'wait', da_cap_ma: 'ok' };
const isOrgLevel = (k: string): k is SeatOrgLevel => (SEAT_ORG_LEVELS as readonly string[]).includes(k);
const BLANK_ROWS = 5;
const cellBorder = 'border-r border-b border-[#E2E2E2]';

export const SeatSheetGrid: React.FC<{
  rows: SeatRequest[];
  loading: boolean;
  isAdmin: boolean;
  canEdit: (r: SeatRequest) => boolean;
  picked: Set<number>;
  onToggle: (id: number) => void;
  allPicked: boolean;
  onToggleAll: () => void;
  /** Tăng lên 1 mỗi lần bấm "Thêm dòng" ở trên lưới. */
  addSignal: number;
  onSaved: (msg: string) => void;
}> = ({ rows, loading, isAdmin, canEdit, picked, onToggle, allPicked, onToggleAll, addSignal, onSaved }) => {
  const [showHidden, setShowHidden] = useState(false);
  // id null = dòng mới.
  const [edit, setEdit] = useState<{ id: number | null; initial: SeatRequest | null; values: Values; focus: ColKey } | null>(null);
  const [errors, setErrors] = useState<Partial<Record<EditKey, string>>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  // Danh mục 0041 / 0043. null = chưa tải hoặc lỗi → nhập tay (DB vẫn kiểm).
  const [orgPaths, setOrgPaths] = useState<SeatOrgPath[] | null>(null);
  const [positions, setPositions] = useState<SeatPositionPair[] | null>(null);
  useEffect(() => {
    let alive = true;
    seatService.orgPaths().then((p) => { if (alive && p.length) setOrgPaths(p); }).catch(() => undefined);
    seatService.positions().then((p) => { if (alive && p.length) setPositions(p); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const positionList = useMemo(() => (positions ? seatPositionOptions(positions) : []), [positions]);

  // Như sheet: dòng cũ ở trên, dòng mới ở dưới cùng.
  const sorted = useMemo(() => [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id), [rows]);
  const cols = useMemo(() => COLS.filter((c) => showHidden || !c.hidden), [showHidden]);

  const dirty = !!edit && JSON.stringify(edit.values) !== JSON.stringify(valuesOf(edit.initial));
  const open = (r: SeatRequest | null, focus: ColKey) => {
    if (busy || (edit && edit.id === (r ? r.id : null))) return;
    if (dirty) { setFormError('Lưu hoặc hủy dòng đang sửa trước.'); return; }
    setErrors({});
    setFormError('');
    setEdit({ id: r ? r.id : null, initial: r, values: valuesOf(r), focus });
  };
  const cancel = () => { setEdit(null); setErrors({}); setFormError(''); };

  const seenSignal = useRef(addSignal);
  useEffect(() => {
    if (addSignal === seenSignal.current) return;
    seenSignal.current = addSignal;
    open(null, 'ban');
    requestAnimationFrame(() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight }));
  });

  const set = (k: EditKey, v: string) => setEdit((e) => {
    if (!e) return e;
    const s = e.values;
    let next: Values;
    if (k === 'vi_tri_ap' && positions && positionList.includes(v)) {
      // Chọn vị trí: ranking cũ không thuộc vị trí mới thì bỏ; vị trí chỉ có 1 ranking thì điền luôn.
      const ranks = seatRankingOptions(positions, v);
      const ranking = ranks.length === 1 ? ranks[0] : ranks.includes(s.ranking_ap) ? s.ranking_ap : '';
      next = { ...s, vi_tri_ap: v, ranking_ap: ranking, nhom_chuc_danh: seatRankGroup(ranking) || s.nhom_chuc_danh };
    } else if (k === 'ranking_ap') {
      next = { ...s, ranking_ap: v, nhom_chuc_danh: seatRankGroup(v) || s.nhom_chuc_danh };
    } else if (isOrgLevel(k)) {
      // Đổi 1 cấp tổ chức: xóa cấp dưới; nhánh mới khóa vùng (0042) thì điền luôn Vùng.
      next = seatOrgSet(s, k, v);
      const locked = orgPaths ? seatVungRequired(orgPaths, next) : null;
      if (locked) next = { ...next, vung: locked };
    } else {
      next = { ...s, [k]: v };
    }
    return { ...e, values: next };
  });

  const save = async () => {
    if (!edit || busy) return;
    const { initial, values } = edit;
    // Như DB: chỉ kiểm nhánh/vùng và vị trí khi thêm mới hoặc khi đổi các cột đó (dòng cũ không bị khóa nếu danh mục đổi sau).
    const orgChanged = !initial || [...SEAT_ORG_LEVELS, 'vung' as const].some((k) => normText(values[k]) !== normText(initial[k]));
    const posChanged = !initial || (['vi_tri_ap', 'ranking_ap'] as const).some((k) => normText(values[k]) !== normText(initial[k]));
    setBusy(true);
    setFormError('');
    setErrors({});
    try {
      await seatService.save(
        edit.id,
        values,
        orgChanged ? orgPaths ?? undefined : undefined,
        posChanged ? positions ?? undefined : undefined,
        isAdmin ? normText(values.cost_center) : undefined,
      );
      setEdit(null);
      onSaved(initial ? 'Đã lưu dòng mã ghế.' : 'Đã thêm dòng mã ghế (nháp). Gửi HRBP khi đã đủ.');
    } catch (err) {
      if (err instanceof SeatValidationError) {
        setErrors(err.errors);
        setFormError('Kiểm lại các ô viền đỏ.');
      } else {
        setFormError((err as Error).message);
      }
    } finally {
      setBusy(false);
    }
  };

  const warnings = useMemo(() => (edit ? validateSeatRequest(edit.values).warnings : []), [edit]);

  const editor = (key: EditKey, label: string) => {
    if (!edit) return null;
    const v = edit.values[key];
    const common = {
      'aria-label': label.replace('\n', ' '),
      autoFocus: edit.focus === key,
      value: v,
      className: `w-full h-7 px-1.5 text-xs bg-white text-slate-900 outline-none ring-inset focus:ring-2 ${errors[key] ? 'ring-2 ring-red-500' : 'focus:ring-[#1A73E8]'}`,
      title: errors[key],
    };
    const select = (options: readonly string[], disabled = false) => (
      <select {...common} disabled={disabled} onChange={(ev) => set(key, ev.target.value)}>
        <option value="" />
        {v && !options.includes(v) && <option value={v}>{v}</option>}
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
    if (isOrgLevel(key) && orgPaths) return select(seatOrgOptions(orgPaths, key, edit.values));
    if (key === 'vung') return select(SEAT_REGIONS, !!(orgPaths && seatVungRequired(orgPaths, edit.values)));
    if (key === 'nhom_chuc_danh') return select(SEAT_RANKS);
    if (key === 'ranking_ap') return select(positions && positionList.includes(edit.values.vi_tri_ap) ? seatRankingOptions(positions, edit.values.vi_tri_ap) : SEAT_RANKING_CODES);
    if (key === 'ranking_offer') return select(SEAT_RANKING_CODES);
    return (
      <input
        {...common}
        list={key === 'vi_tri_ap' && positionList.length ? 'seat-grid-positions' : undefined}
        inputMode={key === 'so_luong' ? 'numeric' : undefined}
        onChange={(ev) => set(key, ev.target.value)}
      />
    );
  };

  const display = (r: SeatRequest, key: ColKey) => {
    if (key === 'ngay_gui') return formatSheetDate(r.ngay_gui);
    if (key === 'ma_ghe') return r.ma_ghe.join(', ');
    return String(r[key] ?? '');
  };

  const editable = (key: ColKey): key is EditKey => key !== 'ngay_gui' && key !== 'ma_ghe' && (key !== 'cost_center' || isAdmin);

  const editRow = (rowNo: number | string) => edit && (
    <React.Fragment key={edit.id ?? 'new'}>
      <tr
        className="bg-[#E8F0FE]"
        onKeyDown={(ev) => {
          if (ev.key === 'Escape') cancel();
          if (ev.key === 'Enter' && !ev.nativeEvent.isComposing && (ev.target as HTMLElement).tagName !== 'BUTTON') { ev.preventDefault(); void save(); }
        }}
      >
        <td className={`${cellBorder} bg-[#D3E3FD] text-center`} />
        <td className={`${cellBorder} bg-[#D3E3FD] text-center text-slate-600`}>{rowNo}</td>
        {cols.map((c) => (
          <td key={c.key} className={`${cellBorder} p-0`}>
            {editable(c.key)
              ? editor(c.key, c.label)
              : <div className="px-1.5 py-1 text-slate-500">{edit.initial ? display(edit.initial, c.key) : ''}</div>}
          </td>
        ))}
        {isAdmin && <td className={`${cellBorder} px-1.5 whitespace-nowrap`}>{edit.initial?.owner?.username ?? ''}</td>}
        <td className={`${cellBorder} px-1.5 whitespace-nowrap sticky right-0 bg-[#E8F0FE]`}>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => void save()} disabled={busy} className="p-1 rounded text-emerald-700 hover:bg-emerald-100 disabled:opacity-50" aria-label="Lưu dòng" title="Lưu dòng">
              <Check className="w-4 h-4" />
            </button>
            <button type="button" onClick={cancel} disabled={busy} className="p-1 rounded text-slate-600 hover:bg-slate-200 disabled:opacity-50" aria-label="Hủy" title="Hủy">
              <X className="w-4 h-4" />
            </button>
          </div>
        </td>
      </tr>
    </React.Fragment>
  );

  const messages = [...new Set(Object.values(errors))];
  const extraCols = isAdmin ? 2 : 1;

  return (
    <div data-testid="seat-grid" className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-[#E6EAF1]">
        <span className="text-xs font-semibold text-slate-700">NhapLieu</span>
        <button type="button" onClick={() => setShowHidden((s) => !s)} className={BTN.outline}>
          {showHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />} {showHidden ? 'Ẩn cột L, N, O' : 'Hiện cột L, N, O'}
        </button>
        <span className="text-xs text-slate-500">Bấm vào ô để sửa, Enter để lưu, Esc để hủy.</span>
      </div>
      {(formError || (edit && warnings.length > 0)) && (
        <div className="px-3 py-2 text-xs border-b border-[#E6EAF1] space-y-0.5" role="status">
          {formError && <div className="text-red-700">{formError}</div>}
          {messages.map((m) => <div key={m} className="text-red-700">• {m}</div>)}
          {edit && warnings.map((w) => <div key={w} className="text-amber-700">⚠ {w}</div>)}
        </div>
      )}
      <div ref={scroller} className="overflow-auto max-h-[70vh]">
        <table className="border-separate border-spacing-0 text-xs table-fixed">
          <colgroup>
            <col style={{ width: 30 }} />
            <col style={{ width: 40 }} />
            {cols.map((c) => <col key={c.key} style={{ width: c.width }} />)}
            {isAdmin && <col style={{ width: 110 }} />}
            <col style={{ width: 140 }} />
          </colgroup>
          <thead className="sticky top-0 z-10">
            <tr className="bg-[#F8F9FA] text-slate-500">
              <th className={cellBorder} />
              <th className={cellBorder} />
              {cols.map((c) => <th key={c.key} className={`${cellBorder} py-0.5 font-normal`}>{c.letter}</th>)}
              <th className={cellBorder} colSpan={extraCols} />
            </tr>
            <tr className="text-white">
              <th className={`${cellBorder} bg-[#F8F9FA]`} />
              <th className={`${cellBorder} bg-[#F8F9FA] text-slate-500 font-normal`}>1</th>
              {cols.map((c) => <th key={c.key} className={`${cellBorder} px-1 py-1 font-normal`} style={{ background: OWNER_COLOR[c.owner] }}>{c.owner}</th>)}
              <th className={`${cellBorder} bg-[#F8F9FA]`} colSpan={extraCols} />
            </tr>
            <tr className="text-white">
              <th className={`${cellBorder} bg-[#F8F9FA]`}>
                <input type="checkbox" aria-label="Chọn tất cả" checked={allPicked} onChange={onToggleAll} />
              </th>
              <th className={`${cellBorder} bg-[#F8F9FA] text-slate-500 font-normal`}>2</th>
              {cols.map((c) => <th key={c.key} className={`${cellBorder} px-1.5 py-1.5 font-bold whitespace-pre-line align-middle`} style={{ background: OWNER_COLOR[c.owner] }}>{c.label}</th>)}
              {isAdmin && <th className={`${cellBorder} bg-[#F1F3F4] text-slate-600`}>Người nhập</th>}
              <th className={`${cellBorder} bg-[#F1F3F4] text-slate-600 sticky right-0`}>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={cols.length + 2 + extraCols} className="px-3 py-6 text-slate-500">Đang tải...</td></tr>}
            {!loading && sorted.map((r, i) => (edit?.id === r.id ? editRow(i + 3) : (
              <tr key={r.id} className="bg-white hover:bg-[#F8FAFD]">
                <td className={`${cellBorder} bg-[#F8F9FA] text-center`}>
                  <input type="checkbox" aria-label={`Chọn dòng ${r.id}`} checked={picked.has(r.id)} onChange={() => onToggle(r.id)} />
                </td>
                <td className={`${cellBorder} bg-[#F8F9FA] text-center text-slate-500`}>{i + 3}</td>
                {cols.map((c) => {
                  const text = display(r, c.key);
                  const can = canEdit(r) && editable(c.key);
                  return (
                    <td
                      key={c.key}
                      title={text}
                      tabIndex={can ? 0 : undefined}
                      onClick={can ? () => open(r, c.key) : undefined}
                      onKeyDown={can ? (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); open(r, c.key); } } : undefined}
                      className={`${cellBorder} px-1.5 py-1 truncate text-slate-800 ${can ? 'cursor-cell hover:outline hover:outline-1 hover:-outline-offset-1 hover:outline-[#1A73E8]' : ''} ${c.key === 'so_luong' ? 'text-right tabular-nums' : ''}`}
                    >
                      {text}
                    </td>
                  );
                })}
                {isAdmin && <td className={`${cellBorder} px-1.5 truncate`}>{r.owner?.username ?? ''}</td>}
                <td className={`${cellBorder} px-1.5 py-0.5 sticky right-0 bg-white`}>
                  <ToneChip tone={STATUS_TONE[r.status]}>{SEAT_STATUS_LABEL[r.status]}</ToneChip>
                </td>
              </tr>
            )))}
            {!loading && edit && edit.id === null && editRow(sorted.length + 3)}
            {!loading && Array.from({ length: BLANK_ROWS }, (_, n) => {
              const no = sorted.length + 3 + n + (edit && edit.id === null ? 1 : 0);
              return (
                <tr key={`blank-${n}`} data-testid="seat-blank-row">
                  <td className={`${cellBorder} bg-[#F8F9FA]`} />
                  <td className={`${cellBorder} bg-[#F8F9FA] text-center text-slate-500`}>{no}</td>
                  {cols.map((c) => (
                    <td key={c.key} onClick={() => open(null, editable(c.key) ? c.key : 'ban')} className={`${cellBorder} h-7 cursor-cell hover:outline hover:outline-1 hover:-outline-offset-1 hover:outline-[#1A73E8]`} />
                  ))}
                  <td className={cellBorder} colSpan={extraCols} />
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <datalist id="seat-grid-positions">
        {positionList.map((p) => <option key={p} value={p} />)}
      </datalist>
    </div>
  );
};
