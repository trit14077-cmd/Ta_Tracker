import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { candidateService } from '../services/candidateService.ts';
import { useHeroSlot } from './PageHero.tsx';
import { BOARD_SUBS, type BoardCol, FAIL_LABEL, type FailStage } from '../../../shared/pipelineRules.ts';

const ORDER: Record<string, number> = { lead: 0, r1: 1, lusu: 2, r2: 3, ob: 4 };
/** The three R2 results; clicking the R2 card lists all of them. */
export const R2_RESULTS = 'r2_passed,r2_failed,r2_canceled';

/** What is being dragged out of the list below. */
export interface DraggedCandidate {
  id: number;
  row_version: number;
  full_name: string;
  col: BoardCol;
  failedAt: FailStage | null;
}

/**
 * The six KPI cards. SU and LU are two small cards side by side (they share the place of the old "LU / SU" card).
 */
type TileKey = 'lead' | 'r1' | 'su' | 'lu' | 'r2' | 'ob';
interface Tile {
  key: TileKey;
  label: string;
  hint: string;
  /** Màu chấm nhỏ cạnh nhãn thẻ (thẻ nền royal, chữ trắng như thẻ đầu trang). */
  cls: string;
  filter: { box?: BoardCol; sub?: string };
  drop: BoardCol | null;
}
const TILES: Tile[] = [
  { key: 'lead', label: 'Lead', hint: 'Chưa Screening', cls: 'bg-slate-300', filter: { box: 'lead' }, drop: 'lead' },
  { key: 'r1', label: 'R1', hint: 'Đang ở vòng 1 (Screening)', cls: 'bg-sky-300', filter: { box: 'r1' }, drop: 'r1' },
  { key: 'su', label: 'SU', hint: 'Đạt R1, chưa lên lịch R2', cls: 'bg-blue-300', filter: { sub: 'su' }, drop: 'lusu' },
  { key: 'lu', label: 'LU', hint: 'Đã lên lịch R2, chưa có KQ', cls: 'bg-indigo-300', filter: { sub: 'lu' }, drop: 'r2' },
  { key: 'r2', label: 'R2', hint: 'Đã có kết quả vòng 2', cls: 'bg-violet-300', filter: { sub: R2_RESULTS }, drop: null },
  { key: 'ob', label: 'OB', hint: 'Onboard', cls: 'bg-emerald-300', filter: { box: 'ob' }, drop: 'ob' },
];
const TILE_OF_DROP: Record<string, string> = { lead: 'Lead', r1: 'R1', lusu: 'SU', r2: 'LU', ob: 'OB' };
/** Small clickable lines under a card (sub-indicators that are only a part of the card). */
const LINES: Partial<Record<TileKey, string[]>> = { r1: ['r1_wait'], ob: ['ob_wait'] };
const R2_TILES = ['r2_passed', 'r2_failed', 'r2_canceled'];

/** Text of the active filter, for the banner under the cards. */
export function kpiFilterLabel(box: string, sub: string): string {
  if (sub) {
    const t = TILES.find((x) => x.filter.sub === sub);
    if (t) return `${t.label}: ${t.hint}`;
    const s = BOARD_SUBS.find((x) => x.key === sub);
    const parent = s ? TILES.find((x) => x.filter.box === s.col || (s.col === 'r2' && x.key === 'r2')) : null;
    return s ? `${parent ? parent.label + ', ' : ''}${s.label} (${s.hint})` : sub;
  }
  const t = TILES.find((x) => x.filter.box === box);
  return t ? `${t.label}: ${t.hint}` : box;
}

interface Props {
  /** Admin: the TA picked in the list filter ('' = all). A TA always sees only their own candidates. */
  pic: string;
  /** Changes whenever the list was reloaded, so the numbers are read again. */
  refreshKey: number;
  /** The row being dragged (set by the list). */
  dragRef: React.MutableRefObject<DraggedCandidate | null>;
  onMoved: () => void;
  /** The box / sub-indicator(s) the list below is filtered to ('' = none). */
  activeBox: string;
  activeSub: string;
  /** Clicking a card or a line: show only those candidates (clicking it again shows everyone). */
  onSelectBox: (box: BoardCol) => void;
  onSelectSub: (sub: string) => void;
}

export const PipelineKpiStrip: React.FC<Props> = ({ pic, refreshKey, dragRef, onMoved, activeBox, activeSub, onSelectBox, onSelectSub }) => {
  const [counts, setCounts] = useState<Record<string, { total: number; failed: number }> | null>(() => candidateService.peekBoardCounts(pic)?.counts || null);
  const [subs, setSubs] = useState<Record<string, number> | null>(() => candidateService.peekBoardCounts(pic)?.subs || null);
  const [over, setOver] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // 6 thẻ đặt lên ảnh nền đầu trang (kính mờ như tab Tổng quan); chưa có chỗ thì hiện tại chỗ.
  const heroSlot = useHeroSlot();

  const load = useCallback(async () => {
    const copy = candidateService.peekBoardCounts(pic);
    if (copy) {
      setCounts(copy.counts);
      setSubs(copy.subs || null);
    }
    try {
      const r = await candidateService.getBoardCounts(pic);
      setCounts(r.counts);
      setSubs(r.subs || null);
    } catch {
      if (!copy) {
        setCounts(null);
        setSubs(null);
      }
    }
  }, [pic]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const flash = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 6000);
  };

  const canDrop = (t: Tile) => {
    const d = dragRef.current;
    return Boolean(d) && Boolean(t.drop) && !d!.failedAt && ORDER[t.drop!] > ORDER[d!.col];
  };

  const drop = async (t: Tile) => {
    const d = dragRef.current;
    dragRef.current = null;
    setOver('');
    if (!d) return;
    if (!t.drop) {
      flash('err', 'Kết quả R2 (Passed / Failed / Canceled) nhập trong hồ sơ. Kéo vào LU để hẹn phỏng vấn vòng 2.');
      return;
    }
    if (d.failedAt) {
      flash('err', `${d.full_name} đã rớt ở ${FAIL_LABEL[d.failedAt]} nên không chuyển tiếp được. Muốn mở lại, hãy đổi trạng thái ${FAIL_LABEL[d.failedAt]} trong hồ sơ.`);
      return;
    }
    if (ORDER[t.drop] === ORDER[d.col]) return;
    if (ORDER[t.drop] < ORDER[d.col]) {
      flash('err', 'Chỉ kéo tiến lên. Muốn lùi lại, hãy sửa trạng thái trong hồ sơ.');
      return;
    }
    setBusy(true);
    try {
      await candidateService.moveCandidate(d.id, t.drop, d.row_version);
      const what = t.drop === 'r2' ? ' (R2 = Pending, chờ kết quả)' : t.drop === 'lusu' ? ' (R1 = Passed)' : '';
      flash('ok', `Đã chuyển ${d.full_name} sang ${TILE_OF_DROP[t.drop]}${what}. Mở hồ sơ để nhập ngày, giờ.`);
      onMoved();
    } catch (e) {
      flash('err', e instanceof Error ? e.message : 'Không chuyển được.');
      onMoved();
    } finally {
      setBusy(false);
    }
  };

  const numberOf = (t: Tile): number | null => {
    if (!counts) return null;
    if (t.key === 'su' || t.key === 'lu') return subs ? subs[t.key] ?? 0 : null;
    if (t.key === 'r2') return subs ? R2_TILES.reduce((s, k) => s + (subs[k] ?? 0), 0) : null;
    return counts[t.filter.box!]?.total ?? 0;
  };
  const isOn = (t: Tile) => (t.filter.sub ? activeSub === t.filter.sub : activeBox === t.filter.box && !activeSub);
  const click = (t: Tile) => (t.filter.sub ? onSelectSub(t.filter.sub) : onSelectBox(t.filter.box!));

  const subButton = (key: string, tile: boolean) => {
    const s = BOARD_SUBS.find((x) => x.key === key)!;
    const on = activeSub === key;
    const n = subs?.[key] ?? 0;
    const red = key === 'r2_failed' || key === 'r2_canceled';
    return (
      <button
        key={key}
        type="button"
        aria-pressed={on}
        title={`${s.hint}. ${on ? 'Bấm lại để hiện tất cả.' : 'Bấm để xem danh sách.'}`}
        onClick={() => onSelectSub(key)}
        className={`w-full rounded px-1.5 py-0.5 text-xs leading-tight transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${
          tile ? 'flex flex-col items-center text-center' : 'flex items-center justify-between gap-2 text-left'
        } ${on ? 'bg-white text-[#10205E]' : 'text-[#E2E8F0] hover:bg-white/10'}`}
      >
        <span className={tile ? 'font-semibold' : ''}>{s.label}</span>
        <span className={`font-bold tabular-nums ${on ? 'text-[#10205E]' : red ? 'text-[#FFB27A]' : 'text-white'}`} data-no-i18n>
          {n.toLocaleString('vi-VN')}
        </span>
      </button>
    );
  };

  const card = (t: Tile) => {
    const n = numberOf(t);
    const hot = over === t.key;
    const ok = hot && canDrop(t);
    const refused = hot && dragRef.current !== null && !canDrop(t);
    const on = isOn(t);
    const failed = t.filter.box ? counts?.[t.filter.box]?.failed || 0 : 0;
    return (
      <div
        key={t.key}
        onDragOver={(e) => {
          if (!dragRef.current) return;
          e.preventDefault();
          if (over !== t.key) setOver(t.key);
        }}
        onDragLeave={() => setOver((o) => (o === t.key ? '' : o))}
        onDrop={(e) => {
          e.preventDefault();
          drop(t);
        }}
        className={`min-w-0 rounded-2xl border backdrop-blur-md text-white px-4 py-3 transition flex flex-col h-full ${on ? 'border-white/80 bg-[#10205E]/70 ring-2 ring-white/60' : 'border-white/20 bg-[#10205E]/45 hover:bg-[#10205E]/60'} ${ok ? '!border-emerald-300 ring-2 ring-emerald-300' : ''} ${refused ? '!border-red-300 ring-2 ring-red-300' : ''} ${busy ? 'opacity-60' : ''}`}
      >
        <button
          type="button"
          aria-pressed={on}
          title={on ? 'Bấm lại để hiện tất cả ứng viên' : `Bấm để chỉ xem ứng viên ${t.label} (${t.hint.toLowerCase()})`}
          onClick={() => click(t)}
          className="text-left w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 rounded"
        >
          <span className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap text-[#F1F5F9]">
            <span className={`h-2 w-2 rounded-full ${t.cls}`} aria-hidden />
            {t.label}
          </span>
          <span className="mt-1.5 block text-3xl font-extrabold leading-none text-white tabular-nums" data-no-i18n>
            {n === null ? '–' : n.toLocaleString('vi-VN')}
          </span>
          <span className="mt-1.5 block min-h-[2rem] text-xs text-[#E2E8F0] leading-4">{t.hint}</span>
          <span className="block min-h-[1rem] text-xs font-semibold text-[#FFB27A] leading-4">{failed > 0 ? `${failed} đã rớt` : ''}</span>
        </button>
        {/* Chân thẻ: luôn dính đáy, cùng chiều cao ở mọi thẻ để các dòng thẳng hàng */}
        <div className="mt-auto pt-1.5">
          <div className="min-h-[2.75rem] border-t border-white/20 pt-1.5">
            {subs && LINES[t.key] && <div className="space-y-0.5">{LINES[t.key]!.map((k) => subButton(k, false))}</div>}
            {subs && t.key === 'r2' && <div className="grid grid-cols-3 gap-1">{R2_TILES.map((k) => subButton(k, true))}</div>}
          </div>
        </div>
      </div>
    );
  };

  const tile = (k: TileKey) => TILES.find((t) => t.key === k)!;
  const filterLabel = activeSub || activeBox ? kpiFilterLabel(activeBox, activeSub) : '';
  const grid = (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 items-stretch">
      {(['lead', 'r1', 'su', 'lu', 'r2', 'ob'] as TileKey[]).map((k) => card(tile(k)))}
    </div>
  );

  return (
    <div className="space-y-2">
      {heroSlot ? createPortal(grid, heroSlot) : grid}
      {filterLabel ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-1.5 text-xs leading-5 rounded border border-blue-200 bg-blue-50 text-blue-900">
          <span>
            Đang xem: <strong>{filterLabel}</strong>. Kéo dòng sang thẻ khác khi ứng viên đạt yêu cầu.
          </span>
          <button
            type="button"
            onClick={() => (activeSub ? onSelectSub(activeSub) : onSelectBox(activeBox as BoardCol))}
            className="ml-auto underline"
          >
            Hiện tất cả
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-1.5 text-xs leading-5 rounded border border-slate-200 bg-slate-50 text-slate-600">
          <span>Bấm vào thẻ để chỉ xem ứng viên ở đó.</span>
          <span>
            Kéo ứng viên thả vào thẻ để chuyển bước (chỉ tiến lên): <strong>SU</strong> = đạt R1, <strong>LU</strong> = đã hẹn R2, <strong>OB</strong> = đạt R2.
          </span>
          <span>Kết quả R2 nhập trong hồ sơ.</span>
        </div>
      )}
      {msg && (
        <div className={`px-3 py-1.5 text-xs leading-5 rounded border ${msg.type === 'ok' ? 'text-emerald-800 bg-emerald-50 border-emerald-200' : 'text-red-700 bg-red-50 border-red-200'}`}>{msg.text}</div>
      )}
    </div>
  );
};
