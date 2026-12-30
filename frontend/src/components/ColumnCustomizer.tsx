import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { BTN, FIELD_SM, ICON_BTN, Banner } from './ui.tsx';
import { type FieldDefinition, sectionOfPart } from '../../../shared/fieldCatalog.ts';
import { Modal } from './overlay.tsx';
import { edgeScroll, moveColumn } from '../services/columnOrder.ts';

interface Props {
  /** Every column the user may show (candidate code and name are always shown and not listed). */
  fields: FieldDefinition[];
  /** Keys currently shown, in the current order. */
  current: string[];
  onSave: (visible: string[], order: string[]) => Promise<void>;
  onReset: () => Promise<void>;
  onClose: () => void;
}

/** Choose which columns of the candidate list to show and in what order. Hiding a column never deletes data. */
export const ColumnCustomizer: React.FC<Props> = ({ fields, current, onSave, onReset, onClose }) => {
  // One ordered list: the shown columns first (in their order), then the rest in catalog order.
  const [order, setOrder] = useState<string[]>(() => {
    const byKey = new Map(fields.map((f) => [f.key, f]));
    const shown = current.filter((k) => byKey.has(k));
    const rest = fields.filter((f) => !shown.includes(f.key)).map((f) => f.key);
    return [...shown, ...rest];
  });
  const [checked, setChecked] = useState<Set<string>>(() => new Set(current));
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const byKey = useMemo(() => new Map(fields.map((f) => [f.key, f])), [fields]);
  const sectionOf = (f: FieldDefinition) => sectionOfPart(f.sectionId).shortTitle;

  const move = (key: string, dir: -1 | 1) =>
    setOrder((o) => {
      const i = o.indexOf(key);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= o.length) return o;
      const next = [...o];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  // Kéo thả: chuột nắm chỗ nào trên dòng cũng được; cảm ứng phải nắm biểu tượng ⠿ để vuốt vẫn cuộn danh sách.
  // Chỉ vẽ vạch chỗ sẽ thả, thả tay mới đổi thứ tự. Tới gần mép thì danh sách tự cuộn.
  const listRef = useRef<HTMLUListElement>(null);
  const stopDrag = useRef<(() => void) | null>(null);
  const [drag, setDrag] = useState<{ key: string; target: string; after: boolean } | null>(null);
  useEffect(() => () => stopDrag.current?.(), []);

  const startDrag = (e: React.PointerEvent<HTMLLIElement>, key: string) => {
    const from = e.target as HTMLElement;
    if (e.button !== 0 || stopDrag.current || from.closest('button, input')) return;
    if (e.pointerType !== 'mouse' && !from.closest('[data-grip]')) return;
    const { pointerId, clientY: startY } = e;
    let y = startY;
    let frame = 0;
    let drop: { target: string; after: boolean } | null = null;

    const tick = () => {
      const list = listRef.current;
      if (!list) return;
      const box = list.getBoundingClientRect();
      list.scrollTop += edgeScroll(y, box.top, box.bottom);
      const rows = [...list.querySelectorAll<HTMLElement>('[data-col]')];
      const below = rows.find((row) => {
        const b = row.getBoundingClientRect();
        return y < b.top + b.height / 2;
      });
      const row = below ?? rows[rows.length - 1];
      if (row) {
        const next = { target: row.dataset.col!, after: !below };
        if (next.target !== drop?.target || next.after !== drop.after) {
          drop = next;
          setDrag({ key, ...next });
        }
      }
      frame = requestAnimationFrame(tick);
    };
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      y = ev.clientY;
      if (!frame && Math.abs(y - startY) > 4) frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey, true);
      stopDrag.current = null;
      setDrag(null);
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const at = drop;
      stop();
      if (at) setOrder((o) => moveColumn(o, key, at.target, at.after));
    };
    const onCancel = (ev: PointerEvent) => { if (ev.pointerId === pointerId) stop(); };
    // Esc lúc đang kéo chỉ hủy lần kéo, không đóng cửa sổ.
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || !frame) return;
      ev.preventDefault();
      stop();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey, true);
    stopDrag.current = stop;
  };

  const toggle = (key: string) =>
    setChecked((c) => {
      const n = new Set(c);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được cấu hình cột.');
      setBusy(false);
    }
  };

  const shownList = order.filter((k) => {
    const f = byKey.get(k);
    if (!f) return false;
    const needle = q.trim().toLowerCase();
    return !needle || f.label.toLowerCase().includes(needle) || f.key.includes(needle);
  });

  return (
    <Modal onClose={onClose} title="Tùy chỉnh cột" subtitle="Chọn cột hiển thị, kéo thả để đổi thứ tự. Cấu hình lưu riêng cho tài khoản của bạn, ẩn cột không xóa dữ liệu." scroll={false}>
<div className="px-5 pt-3">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm cột..."
            className={`${FIELD_SM} w-full`}
          />
          <div className="mt-1 text-xs text-slate-500">
            <span>Đã chọn</span> {checked.size} / {fields.length}
          </div>
        </div>
        <ul ref={listRef} className="flex-1 overflow-y-auto px-5 py-2 divide-y divide-slate-100">
          {shownList.map((k) => {
            const f = byKey.get(k)!;
            return (
              <li
                key={k}
                data-col={k}
                onPointerDown={(e) => startDrag(e, k)}
                className={`relative flex select-none items-center gap-2 py-1.5 ${drag ? 'cursor-grabbing' : 'cursor-grab'} ${drag?.key === k ? 'bg-tint opacity-60' : ''}`}
              >
                {drag?.target === k && (
                  <span aria-hidden="true" className={`pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-brand ${drag.after ? 'bottom-0' : 'top-0'}`} />
                )}
                <span data-grip title="Kéo để đổi thứ tự" className="-my-1.5 flex h-10 w-6 shrink-0 touch-none items-center justify-center text-muted">
                  <GripVertical className="h-4 w-4" aria-hidden="true" />
                </span>
                <input type="checkbox" checked={checked.has(k)} onChange={() => toggle(k)} className="rounded-sm border-slate-300 text-blue-600" />
                <span className={`flex-1 text-sm ${checked.has(k) ? 'text-slate-900' : 'text-slate-500'}`}>{f.label}</span>
                <span className="text-xs text-slate-500 whitespace-nowrap">{sectionOf(f)}</span>
                <button type="button" title="Lên" className={ICON_BTN} onClick={() => move(k, -1)}>
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button type="button" title="Xuống" className={ICON_BTN} onClick={() => move(k, 1)}>
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
        {error && <Banner tone="error" className="mx-5 mb-2">{error}</Banner>}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center gap-2">
          <button type="button" disabled={busy} onClick={() => run(onReset)} className={BTN.outlineSm}>
            Về mặc định
          </button>
          <span className="flex-1" />
          <button type="button" onClick={onClose} className={BTN.outlineSm}>
            Hủy
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => onSave(order.filter((k) => checked.has(k)), order))}
            className={BTN.primarySm}
          >
            Lưu cấu hình
          </button>
        </div>
</Modal>
  );
};
