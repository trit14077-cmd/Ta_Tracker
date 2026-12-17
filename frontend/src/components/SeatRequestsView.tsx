// Quy trình 1 – Mã ghế. TA nhập dòng ở tài khoản riêng, gửi HRBP; HRSS (admin) xác nhận, cấp mã và xuất file.
// Quy tắc: shared/seatCodeRules.ts, shared/seatOrgTree.ts (docs/SEAT_CODE_RULES.md). Dữ liệu: seatService (0038, 0041).
import { BTN, FIELD, FilterField } from './ui.tsx';
import { useHeroKpis } from './PageHero.tsx';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Briefcase, CheckCircle2, Download, Hash, Network, Plus, RotateCcw, Send, Trash2 } from 'lucide-react';
import { seatService, type SeatRequest, type SeatSummaryRow } from '../services/seatService.ts';
import { SeatOrgTreeAdmin } from './SeatOrgTreeAdmin.tsx';
import { SeatPositionAdmin } from './SeatPositionAdmin.tsx';
import { SeatSheetGrid } from './SeatSheetGrid.tsx';
import type { UserProfile } from '../services/authService.ts';
import {
  SEAT_REGIONS,
  SEAT_STATUS_LABEL,
  SEAT_STATUSES,
  type SeatStatus,
} from '../../../shared/seatCodeRules.ts';

/** Tab "Tổng hợp" (bước 1, TongHop): số ghế theo tháng gửi × TA, tách theo trạng thái. Dữ liệu từ RPC seat_summary (0039). */
const SeatSummaryPanel: React.FC<{ rows: SeatSummaryRow[] }> = ({ rows }) => {
  const groups = useMemo(() => {
    const m = new Map<string, { thang: string; ta: string; total: number; by: Partial<Record<SeatStatus, number>> }>();
    rows.forEach((r) => {
      const k = `${r.thang}|${r.ta}`;
      const g = m.get(k) ?? { thang: r.thang, ta: r.ta, total: 0, by: {} };
      g.total += Number(r.so_ghe);
      g.by[r.status] = (g.by[r.status] ?? 0) + Number(r.so_ghe);
      m.set(k, g);
    });
    return [...m.values()];
  }, [rows]);
  const sum = (s?: SeatStatus) => groups.reduce((n, g) => n + (s ? g.by[s] ?? 0 : g.total), 0);
  return (
    <div className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm overflow-x-auto">
      <div className="px-3 pt-3 text-xs font-semibold text-slate-700">Tổng hợp số ghế theo tháng gửi</div>
      <table className="min-w-full text-xs mt-2">
        <thead className="bg-slate-50 text-slate-600">
          <tr>
            <th className="px-3 py-2 text-left">Tháng</th>
            <th className="px-3 py-2 text-left">TA</th>
            {SEAT_STATUSES.map((s) => <th key={s} className="px-3 py-2 text-right">{SEAT_STATUS_LABEL[s]}</th>)}
            <th className="px-3 py-2 text-right">Tổng ghế</th>
          </tr>
        </thead>
        <tbody>
          {groups.length === 0 && <tr><td colSpan={SEAT_STATUSES.length + 3} className="px-3 py-4 text-center text-slate-500">Chưa có dữ liệu.</td></tr>}
          {groups.map((g) => (
            <tr key={`${g.thang}|${g.ta}`} className="border-t border-slate-100">
              <td className="px-3 py-1.5">{g.thang.slice(5)}/{g.thang.slice(0, 4)}</td>
              <td className="px-3 py-1.5">{g.ta || '—'}</td>
              {SEAT_STATUSES.map((s) => <td key={s} className="px-3 py-1.5 text-right tabular-nums">{g.by[s] ?? 0}</td>)}
              <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{g.total}</td>
            </tr>
          ))}
        </tbody>
        {groups.length > 0 && (
          <tfoot className="bg-slate-50 font-semibold">
            <tr>
              <td className="px-3 py-2" colSpan={2}>Cộng</td>
              {SEAT_STATUSES.map((s) => <td key={s} className="px-3 py-2 text-right tabular-nums">{sum(s)}</td>)}
              <td className="px-3 py-2 text-right tabular-nums">{sum()}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
};

export const SeatRequestsView: React.FC<{ user: UserProfile; dropdowns?: import('../services/candidateService').DropdownDataResponse }> = ({ user, dropdowns }) => {
  const isAdmin = user.role === 'admin';
  const [rows, setRows] = useState<SeatRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | SeatStatus>('all');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [addSignal, setAddSignal] = useState(0);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [counter, setCounter] = useState<number | null>(null);
  const [taFilter, setTaFilter] = useState('');
  const [vungFilter, setVungFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [q, setQ] = useState('');
  const [summary, setSummary] = useState<SeatSummaryRow[] | null>(null);
  const [orgAdmin, setOrgAdmin] = useState(false);
  const [posAdmin, setPosAdmin] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await seatService.list());
      if (isAdmin) setCounter(await seatService.counterGet());
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => { void reload(); }, [reload]);

  const monthOf = (r: SeatRequest) => (r.ngay_gui || r.created_at || '').slice(0, 7);
  const taOf = (r: SeatRequest) => r.owner?.username ?? '';
  const taList = useMemo(() => [...new Set(rows.map(taOf))].filter(Boolean).sort(), [rows]);
  const monthList = useMemo(() => [...new Set(rows.map(monthOf))].filter(Boolean).sort().reverse(), [rows]);
  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) =>
      (filter === 'all' || r.status === filter)
      && (!taFilter || taOf(r) === taFilter)
      && (!vungFilter || r.vung === vungFilter)
      && (!monthFilter || monthOf(r) === monthFilter)
      && (!needle || [r.ban, r.don_vi, r.phong, r.doi, r.vi_tri_ap, r.quan_ly_truc_tiep, r.note, r.ma_ghe.join(' ')]
        .some((v) => String(v ?? '').toLowerCase().includes(needle))));
  }, [rows, filter, taFilter, vungFilter, monthFilter, q]);
  const visibleSeats = useMemo(() => visible.reduce((n, r) => n + r.so_luong, 0), [visible]);

  const toggleSummary = async () => {
    if (summary) { setSummary(null); return; }
    try {
      setSummary(await seatService.summary());
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    }
  };
  const selected = useMemo(() => rows.filter((r) => picked.has(r.id)), [rows, picked]);
  const countBy = useMemo(() => {
    const c: Record<string, number> = {};
    rows.forEach((r) => { c[r.status] = (c[r.status] ?? 0) + 1; });
    return c;
  }, [rows]);

  const canEdit = (r: SeatRequest) => (r.status === 'nhap' && r.owner_id === user.id) || (isAdmin && r.status !== 'da_cap_ma');
  const ids = (list: SeatRequest[], pred: (r: SeatRequest) => boolean) => list.filter(pred).map((r) => r.id);
  const mine = (r: SeatRequest) => r.owner_id === user.id;

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setNotice(null);
    try {
      const msg = await fn();
      setNotice({ ok: true, text: msg });
      setPicked(new Set());
      await reload();
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const toggle = (id: number) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allVisiblePicked = visible.length > 0 && visible.every((r) => picked.has(r.id));
  const toggleAll = () => setPicked(allVisiblePicked ? new Set() : new Set(visible.map((r) => r.id)));

  const sendToHrbp = () => run(async () => {
    const list = ids(selected, (r) => r.status === 'nhap' && mine(r));
    const n = await seatService.move(list, 'nhap', 'gui');
    return `Đã gửi ${n} dòng cho HRBP. Ngày gửi ghi theo hôm nay.`;
  });
  const removeDrafts = () => run(async () => {
    const n = await seatService.remove(ids(selected, (r) => r.status === 'nhap' && mine(r)));
    return `Đã xóa ${n} dòng nháp.`;
  });
  const hrbpConfirm = () => run(async () => {
    const n = await seatService.move(ids(selected, (r) => r.status === 'gui'), 'gui', 'xac_nhan');
    return `HRBP đã xác nhận ${n} dòng.`;
  });
  const returnToTa = () => run(async () => {
    const n = await seatService.move(ids(selected, (r) => r.status === 'gui'), 'gui', 'nhap');
    return `Đã trả ${n} dòng về TA để chỉnh sửa.`;
  });
  const issue = () => run(async () => {
    const issued = await seatService.issueCodes(ids(selected, (r) => r.status === 'xac_nhan'));
    const codes = issued.flatMap((r) => r.ma_ghe);
    if (!codes.length) return 'Không có dòng nào đủ điều kiện cấp mã (cần trạng thái HRBP xác nhận).';
    return `Đã cấp ${codes.length} mã ghế: ${codes[0]} → ${codes[codes.length - 1]}.`;
  });
  const exportFile = async () => {
    const list = selected.length ? selected : visible;
    if (!list.length) { setNotice({ ok: false, text: 'Không có dòng nào để xuất.' }); return; }
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    try {
      await seatService.exportXlsx(list, `TA_TRACKER_MaGhe_${stamp}.xlsx`);
      setNotice({ ok: true, text: `Đã xuất ${list.length} dòng (đúng cột tab NhapLieu).` });
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    }
  };
  const setCounterValue = () => run(async () => {
    const raw = window.prompt('Mã đã cấp gần nhất (8 chữ số). Chỉ được tăng, không được lùi:', counter ? String(counter) : '');
    if (raw === null) return 'Đã hủy.';
    const v = await seatService.counterSet(Number(raw.trim()));
    setCounter(v);
    return `Bộ đếm mã đặt tại ${v}. Mã cấp tiếp theo: ${v + 1}.`;
  });

  const selMine = selected.filter((r) => r.status === 'nhap' && mine(r)).length;
  const selGui = selected.filter((r) => r.status === 'gui').length;
  const selXn = selected.filter((r) => r.status === 'xac_nhan').length;
  // Giao diện mới: số dòng / ghế đang hiện lên đầu trang.
  useHeroKpis([
    { label: 'Dòng đang hiện', value: visible.length },
    { label: 'Số ghế', value: visibleSeats },
    { label: 'Tổng dòng', value: rows.length },
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div data-tour="seat-flow" className="text-xs text-slate-500">
          Nhập ở tài khoản của bạn → gửi HRBP → HRBP xác nhận → HRSS cấp mã. Xuất file để đổ về sheet chung.
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button type="button" onClick={() => setOrgAdmin(true)} className={BTN.outline}>
              <Network className="w-4 h-4" /> Cây đơn vị
            </button>
          )}
          {isAdmin && (
            <button type="button" onClick={() => setPosAdmin(true)} className={BTN.outline}>
              <Briefcase className="w-4 h-4" /> Vị trí – Ranking
            </button>
          )}
          {isAdmin && (
            <button type="button" onClick={setCounterValue} disabled={busy} className={BTN.outline}>
              <Hash className="w-4 h-4" /> Mã đã cấp gần nhất: {counter ?? '—'}
            </button>
          )}
          <button type="button" data-tour="seat-export" onClick={exportFile} disabled={busy || loading} className={BTN.excel}>
            <Download className="w-4 h-4" /> Xuất Excel{selected.length ? ` (${selected.length})` : ''}
          </button>
          <button type="button" data-tour="seat-add" onClick={() => setAddSignal((n) => n + 1)} className={BTN.primary}>
            <Plus className="w-4 h-4" /> Thêm dòng
          </button>
        </div>
      </div>

      {notice && (
        <div className={`rounded-md px-3 py-2 text-xs border ${notice.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
          {notice.text}
        </div>
      )}

      <div className="bg-white rounded-xl border border-[#E6EAF1] shadow-sm px-4 pt-5 pb-4 flex flex-wrap items-end gap-x-3 gap-y-5">
        <FilterField label="Trạng thái" className="w-56">
          <select className={FIELD} value={filter} onChange={(e) => setFilter(e.target.value as 'all' | SeatStatus)}>
            <option value="all">Tất cả trạng thái ({rows.length})</option>
            {SEAT_STATUSES.map((s) => <option key={s} value={s}>{SEAT_STATUS_LABEL[s]} ({countBy[s] ?? 0})</option>)}
          </select>
        </FilterField>
        {isAdmin && (
          <FilterField label="TA" className="w-40">
            <select className={FIELD} value={taFilter} onChange={(e) => setTaFilter(e.target.value)}>
              <option value="">Tất cả TA</option>
              {taList.filter((t) => !dropdowns?.lists.pic?.some((o) => o.value === t && !o.active)).map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </FilterField>
        )}
        <FilterField label="Vùng" className="w-40">
          <select className={FIELD} value={vungFilter} onChange={(e) => setVungFilter(e.target.value)}>
            <option value="">Tất cả vùng</option>
            {SEAT_REGIONS.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </FilterField>
        <FilterField label="Tháng gửi" className="w-44">
          <select className={FIELD} value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)}>
            <option value="">Tất cả tháng gửi</option>
            {monthList.map((m) => <option key={m} value={m}>{m.slice(5)}/{m.slice(0, 4)}</option>)}
          </select>
        </FilterField>
        <FilterField label="Tìm kiếm" className="w-56">
          <input className={FIELD} placeholder="Ban, vị trí, QL, mã ghế…" value={q} onChange={(e) => setQ(e.target.value)} />
        </FilterField>
        <button type="button" onClick={toggleSummary} className={BTN.outline}>
          <BarChart3 className="w-4 h-4" /> {summary ? 'Ẩn tổng hợp' : 'Tổng hợp'}
        </button>
        <span className="text-xs text-slate-500 mr-auto self-center">Đang hiện {visible.length} dòng / {visibleSeats} ghế · Đã chọn: {selected.length}</span>
        {selMine > 0 && (
          <>
            <button type="button" data-tour="seat-send" onClick={sendToHrbp} disabled={busy} className={BTN.primary}>
              <Send className="w-4 h-4" /> Gửi HRBP ({selMine})
            </button>
            <button type="button" onClick={removeDrafts} disabled={busy} className={BTN.danger}>
              <Trash2 className="w-4 h-4" /> Xóa nháp ({selMine})
            </button>
          </>
        )}
        {isAdmin && selGui > 0 && (
          <>
            <button type="button" onClick={hrbpConfirm} disabled={busy} className={BTN.primary}>
              <CheckCircle2 className="w-4 h-4" /> HRBP xác nhận ({selGui})
            </button>
            <button type="button" onClick={returnToTa} disabled={busy} className={BTN.outline}>
              <RotateCcw className="w-4 h-4" /> Trả về TA ({selGui})
            </button>
          </>
        )}
        {isAdmin && selXn > 0 && (
          <button type="button" onClick={issue} disabled={busy} className={BTN.primary}>
            <Hash className="w-4 h-4" /> Cấp mã ghế ({selXn})
          </button>
        )}
      </div>

      {summary && <SeatSummaryPanel rows={summary} />}

      {!loading && rows.length > 0 && visible.length === 0 && (
        <div className="flex items-center gap-3 text-xs text-slate-500">
          Không có yêu cầu khớp bộ lọc.
          <button type="button" className={BTN.outline} onClick={() => { setFilter('all'); setTaFilter(''); setVungFilter(''); setMonthFilter(''); setQ(''); }}>Xóa bộ lọc</button>
        </div>
      )}

      <SeatSheetGrid
        rows={visible}
        loading={loading && rows.length === 0}
        isAdmin={isAdmin}
        canEdit={canEdit}
        picked={picked}
        onToggle={toggle}
        allPicked={allVisiblePicked}
        onToggleAll={toggleAll}
        addSignal={addSignal}
        onSaved={(msg) => { setNotice({ ok: true, text: msg }); void reload(); }}
      />
      {orgAdmin && <SeatOrgTreeAdmin onClose={() => setOrgAdmin(false)} />}
      {posAdmin && <SeatPositionAdmin onClose={() => setPosAdmin(false)} />}
      {busy && <div className="fixed bottom-4 right-4 bg-slate-800 text-white text-xs px-3 py-2 rounded-md shadow">Đang xử lý...</div>}
    </div>
  );
};
