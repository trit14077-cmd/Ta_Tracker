// Thêm chức danh Việt – Anh kèm Site, hoặc gắn thêm Site cho chức danh đã có (migration 0132).
// Mỗi Site được chọn thành một dòng trên bảng FFM năm mới nhất, số bằng 0. Bỏ Site thì xóa dòng đó trên bảng FFM.
import React, { useMemo, useState } from 'react';
import { DROP_UNITS } from '../../../shared/ffmDropList.ts';
import { RANK_LOW_TO_HIGH } from '../../../shared/positionMap.ts';
import { englishTitle } from '../../../shared/positionCatalog.ts';
import { positionKey, sitePositionRows, siteKey, sitesOfPosition } from '../../../shared/sitePositions.ts';
import { adminService } from '../services/adminService.ts';
import { Modal } from './overlay.tsx';
import { Banner, BTN, FIELD, LABEL } from './ui.tsx';

export function PositionSiteModal({ value, titles, onClose, onSaved }: {
  /** Tên vừa gõ, hoặc chức danh đang có. */
  value: string;
  titles: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [name, setName] = useState(value);
  const known = titles.find((t) => positionKey(t) === positionKey(name));
  const [en, setEn] = useState(englishTitle(value) ?? '');
  const [picked, setPicked] = useState<string[]>([]);
  const [rank, setRank] = useState('');
  const [unit, setUnit] = useState('');
  const [sub, setSub] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const allSites = useMemo(() => [...new Set(sitePositionRows().map((r) => r.site))].sort((a, b) => a.localeCompare(b, 'vi')), []);
  const linked = new Set(sitesOfPosition(name));
  const add = picked.filter((s) => !linked.has(s));
  // Văn phòng có nhiều Unit nên phải chọn; kho thì lấy Unit của kho.
  const office = add.some((s) => siteKey(s).startsWith('ho '));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Nhập tên tiếng Việt.');
    if (!known && !add.length) return setError('Chọn ít nhất một Site.');
    if (office && !unit) return setError('Site văn phòng (HO) có nhiều Unit. Chọn Unit cho chức danh này.');
    setBusy(true);
    setError('');
    try {
      const r = await adminService.addPosition({ value: name, labelEn: en, sites: add, rank, dept: unit, subDept: sub });
      onSaved(r.sites_added.length
        ? `Đã lưu chức danh "${r.value}" và gắn với ${r.sites_added.length} Site trên bảng FFM.`
        : `Đã lưu chức danh "${r.value}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được chức danh.');
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} title={known ? 'Chức danh và Site' : 'Thêm chức danh'} subtitle="Site được chọn sẽ có một dòng của chức danh này trên bảng FFM, số bằng 0." size="lg" align="top" dismissable={!busy}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Banner tone="error">{error}</Banner>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={LABEL} htmlFor="pos-vi">Tên tiếng Việt <span className="text-bad">*</span></label>
            <input id="pos-vi" className={FIELD} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} disabled={titles.includes(value)} />
            {known && known !== value && <p className="mt-1 text-xs text-muted">Đã có trong Drop-list, sẽ dùng lại tên đang có.</p>}
          </div>
          <div>
            <label className={LABEL} htmlFor="pos-en">Tên tiếng Anh</label>
            <input id="pos-en" className={FIELD} value={en} maxLength={200} onChange={(e) => setEn(e.target.value)} />
          </div>
        </div>
        <fieldset>
          <legend className={LABEL}>Site (theo bảng FFM)</legend>
          {allSites.length === 0 && <p className="text-xs text-muted">Chưa có bảng FFM từ năm 2027 nên chưa gắn được Site.</p>}
          <div className="grid max-h-64 grid-cols-1 gap-x-4 gap-y-1.5 overflow-y-auto rounded-lg border border-line p-3 sm:grid-cols-3">
            {allSites.map((s) => (
              <label key={s} className="flex items-center gap-2 text-xs text-ink">
                <input type="checkbox" checked={linked.has(s) || picked.includes(s)} disabled={linked.has(s)}
                  onChange={(e) => setPicked((p) => (e.target.checked ? [...p, s] : p.filter((x) => x !== s)))} />
                <span translate="no">{s}</span>
              </label>
            ))}
          </div>
          {linked.size > 0 && <p className="mt-1 text-xs text-muted">Site đã gắn thì khóa ở đây. Muốn bỏ, xóa dòng đó trên bảng FFM.</p>}
        </fieldset>
        {add.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className={LABEL} htmlFor="pos-rank">Rank</label>
              <select id="pos-rank" className={FIELD} value={rank} onChange={(e) => setRank(e.target.value)}>
                <option value="">Chưa chọn</option>
                {[...RANK_LOW_TO_HIGH].reverse().map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL} htmlFor="pos-unit">Unit{office && <span className="text-bad"> *</span>}</label>
              <select id="pos-unit" className={FIELD} value={unit} onChange={(e) => { setUnit(e.target.value); setSub(''); }}>
                <option value="">Theo Site</option>
                {Object.keys(DROP_UNITS).map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL} htmlFor="pos-sub">Dept</label>
              <select id="pos-sub" className={FIELD} value={sub} onChange={(e) => setSub(e.target.value)} disabled={!unit}>
                <option value="">Để trống</option>
                {(DROP_UNITS[unit] ?? []).map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={BTN.outline} onClick={onClose} disabled={busy}>Hủy</button>
          <button type="submit" className={BTN.primary} disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
        </div>
      </form>
    </Modal>
  );
}
