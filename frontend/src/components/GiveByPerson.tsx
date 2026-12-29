// Chia thủ công theo người: chọn một người, rồi thêm nhiều kho · vị trí cho người đó.
import React, { useState } from 'react';
import { Plus, Trash2, Undo2 } from 'lucide-react';
import { BTN, FIELD, FIELD_BASE, ICON_BTN, ICON_BTN_DANGER, LABEL } from './ui.tsx';
import { Modal } from './overlay.tsx';
import type { TaSplitData } from '../services/taSplitService.ts';
import { needsOfWeek, splitForPerson, type SplitNeed } from '../../../shared/taSplit.ts';
import { weekNumberOf } from '../../../shared/targetSplit.ts';

/** was: số đang giao tay trước khi sửa (null = dòng mới thêm). off: bỏ giao khi lưu. locked: kho ngoài quyền chia. */
interface Line { id: number; site: string; position: string; value: string; was: number | null; off?: boolean; locked?: boolean }

let seq = 0;
const blank = (): Line => ({ id: ++seq, site: '', position: '', value: '', was: null });
const norm = (s: string) => (s || '').normalize('NFC').trim();

export const GiveByPerson: React.FC<{
  week: string;
  people: string[];
  data: TaSplitData;
  needs: SplitNeed[];
  sites: string[];
  canSplit: (region: string) => boolean;
  /** Đọc lại phần chia mới nhất ngay trước khi lưu, để không ghi đè số người khác vừa giao. */
  fresh: () => Promise<TaSplitData>;
  save: (unit: { site: string; position: string }, list: { pic: string; value: number }[]) => Promise<void>;
  onSaved: () => Promise<void>;
  onClose: () => void;
}> = ({ week, people, data, needs, sites, canSplit, fresh, save, onSaved, onClose }) => {
  const [pic, setPic] = useState('');
  const [lines, setLines] = useState<Line[]>(() => [blank()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const choose = (next: string) => {
    const current = data.manual.filter((m) => norm(m.pic) === norm(next) && next).map((m): Line => {
      const at = data.positions.filter((p) => norm(p.site) === norm(m.site));
      return { id: ++seq, site: norm(m.site), position: norm(m.position), value: String(m.value), was: m.value, locked: at.length > 0 && !at.some((p) => canSplit(p.region)) };
    });
    // Dòng mới đang nhập dở thì giữ lại khi đổi người.
    const typed = lines.filter((l) => l.was === null && (l.site || l.value));
    setLines([...current, ...typed, ...(current.length || typed.length ? [] : [blank()])]);
    setPic(next);
    setError('');
  };
  const put = (id: number, patch: Partial<Line>) => setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const positionsOf = (site: string) => [...new Set(data.positions.filter((p) => norm(p.site) === norm(site)).map((p) => p.position))].sort();
  const numberOf = (l: Line) => Math.round(Number(l.value) || 0);
  const live = lines.filter((l) => !l.off);
  const total = live.reduce((s, l) => s + numberOf(l), 0);

  const submit = async () => {
    const used = lines.filter((l) => l.was !== null || l.site || l.position || l.value);
    const keep = used.filter((l) => !l.off);
    if (!pic) { setError('Chọn người trước.'); return; }
    if (!used.length || keep.some((l) => !l.site || !l.position || l.value.trim() === '' || !(Number(l.value) >= 0))) { setError('Mỗi dòng cần có kho, vị trí và số target từ 0 trở lên.'); return; }
    if (new Set(used.map((l) => `${norm(l.site)}|${norm(l.position)}`)).size !== used.length) { setError('Một kho, vị trí đang xuất hiện ở hai dòng.'); return; }
    const changed = used.filter((l) => !l.locked && (l.off || l.was !== numberOf(l)));
    if (!changed.length) { onClose(); return; }
    setBusy(true);
    setError('');
    let done = 0;
    try {
      const now = await fresh();
      const nowNeeds = needsOfWeek(now.positions, weekNumberOf(week)?.week ?? 0);
      for (const l of changed) {
        await save(l, splitForPerson(nowNeeds, now.manual, now.settings, { ...l, pic }, l.off ? null : numberOf(l)).list);
        done += 1;
      }
      await onSaved();
      onClose();
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      if (done) {
        // Dòng đã lưu thành số hiện tại; bấm Lưu lại chỉ gửi phần còn thiếu.
        const saved = new Set(changed.slice(0, done).map((l) => l.id));
        setLines((prev) => prev.filter((l) => !(saved.has(l.id) && l.off)).map((l) => (saved.has(l.id) ? { ...l, was: numberOf(l) } : l)));
        await onSaved();
      }
      setError(done ? `Đã lưu ${done}/${changed.length} dòng. ${why}` : why);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} title="Chia thủ công" subtitle={<span data-no-i18n>{week}</span>} dismissable={false} size="lg" bodyClassName="space-y-3 p-5">
      <label className="block">
        <span className={LABEL}>Người phụ trách</span>
        <select className={FIELD} value={pic} disabled={busy} onChange={(e) => choose(e.target.value)}>
          <option value="">Chọn người</option>
          {people.map((p) => <option key={p} value={p} data-no-i18n>{p}</option>)}
        </select>
      </label>
      <div className="space-y-2">
        <span className={LABEL}>Kho, vị trí phụ trách</span>
        {lines.map((l) => {
          const after = pic && l.site && l.position && (l.value !== '' || l.off) ? splitForPerson(needs, data.manual, data.settings, { ...l, pic }, l.off ? null : numberOf(l)) : null;
          const sum = after ? after.others.reduce((s, x) => s + x.value, 0) + (l.off ? 0 : numberOf(l)) : 0;
          const fixed = l.was !== null;
          return (
            <div key={l.id} className="space-y-1">
              <div className={`flex flex-wrap items-center gap-2 ${l.off ? 'line-through opacity-50' : ''}`}>
                <select aria-label="Kho" className={`${FIELD_BASE} min-w-0 flex-1 basis-36`} value={l.site} disabled={busy || fixed} onChange={(e) => put(l.id, { site: e.target.value, position: '' })}>
                  <option value="">Chọn kho</option>
                  {[...new Set([...sites, ...(l.site ? [l.site] : [])])].map((s) => <option key={s} value={s} data-no-i18n>{s}</option>)}
                </select>
                <select aria-label="Vị trí" className={`${FIELD_BASE} min-w-0 flex-1 basis-36`} value={l.position} disabled={busy || fixed || !l.site} onChange={(e) => put(l.id, { position: e.target.value })}>
                  <option value="">Chọn vị trí</option>
                  {[...new Set([...positionsOf(l.site), ...(l.position ? [l.position] : [])])].map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <input aria-label="Target" className={`${FIELD_BASE} w-20 text-right`} type="number" min={0} inputMode="numeric" value={l.value} disabled={busy || l.off || l.locked} onChange={(e) => put(l.id, { value: e.target.value })} />
                {l.off
                  ? <button type="button" aria-label="Giữ lại" title="Giữ lại" disabled={busy} className={ICON_BTN} onClick={() => put(l.id, { off: false })}><Undo2 className="h-4 w-4" /></button>
                  : <button type="button" aria-label="Xóa dòng" title="Xóa dòng" disabled={busy || l.locked} className={ICON_BTN_DANGER} onClick={() => (fixed ? put(l.id, { off: true }) : setLines((prev) => prev.filter((x) => x.id !== l.id)))}><Trash2 className="h-4 w-4" /></button>}
              </div>
              {after && (
                <p className={`text-xs ${after.needs > 0 && sum !== after.needs ? 'text-amber-700' : 'text-ink-soft'}`}>
                  <span>Đã giao</span> <b>{sum}</b> / Needs <b>{after.needs}</b>
                  {after.others.length > 0 && <> · <span>Người khác</span>: <span data-no-i18n>{after.others.map((x) => `${x.pic} ${x.value}`).join(', ')}</span></>}
                </p>
              )}
            </div>
          );
        })}
        <button type="button" disabled={busy} className={BTN.outline} onClick={() => setLines((prev) => [...prev, blank()])}><Plus className="h-4 w-4" /> Thêm kho</button>
      </div>
      <p className="text-xs text-ink-soft"><span>Tổng target của người này</span>: <b>{total}</b></p>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={BTN.outline} disabled={busy} onClick={onClose}>Hủy</button>
        <button type="button" className={BTN.primary} disabled={busy} onClick={() => void submit()}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
      </div>
    </Modal>
  );
};
