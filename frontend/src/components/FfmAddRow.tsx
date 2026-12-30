// Form thêm một dòng vị trí vào bảng FFM 2027 (admin, migration 0124). Ô nào cũng chọn từ danh sách đang dùng hoặc gõ giá trị mới.
import React, { useMemo, useState } from 'react';
import { DROP_UNITS, dropOptions, isDropKey } from '../../../shared/ffmDropList.ts';
import { ffmPositionOptions } from '../../../shared/sitePositions.ts';
import { picChoices, type PicNames } from '../../../shared/ffmPic.ts';
import type { FfmPosition } from '../../../shared/ffm.ts';
import { ComboField } from './ComboField.tsx';
import { Modal } from './overlay.tsx';
import { Banner, BTN, FIELD, LABEL } from './ui.tsx';

export type FfmNewRow = Pick<FfmPosition, 'region' | 'dept' | 'site' | 'position' | 'pic' | 'rank' | 'ap'> & { location: string; sub_dept: string };
type TextKey = Exclude<keyof FfmNewRow, 'ap'>;

const FIELDS: { key: TextKey; label: string; need?: boolean }[] = [
  { key: 'site', label: 'Site', need: true }, { key: 'position', label: 'Position', need: true },
  { key: 'dept', label: 'Unit', need: true }, { key: 'sub_dept', label: 'Dept' },
  { key: 'region', label: 'Region', need: true }, { key: 'location', label: 'Location' },
  { key: 'rank', label: 'Rank' }, { key: 'pic', label: 'PIC' },
];
const EMPTY: Record<TextKey, string> = { site: '', position: '', dept: '', sub_dept: '', region: '', location: '', rank: '', pic: '' };

export function FfmAddRow({ positions, pics, onAdd, onClose }: {
  positions: FfmPosition[];
  pics: PicNames;
  /** Trả về câu báo lỗi, null là đã thêm xong. */
  onAdd: (row: FfmNewRow) => Promise<string | null>;
  onClose: () => void;
}) {
  const [row, setRow] = useState(EMPTY);
  const [ap, setAp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const options = useMemo(() => Object.fromEntries(FIELDS.map(({ key }) => [key, isDropKey(key) ? dropOptions(key, positions, row.dept) : key === 'pic' ? picChoices(positions, pics)
    : key === 'position' ? ffmPositionOptions([...new Set(positions.map((p) => p.position.trim()).filter(Boolean))])
    : [...new Set(positions.map((p) => (p[key] ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'))])) as Record<TextKey, string[]>, [positions, pics, row.dept]);

  // Chọn kho đang có thì điền luôn vùng và địa điểm của kho đó. Đổi Unit thì bỏ Dept của Unit cũ; Unit chỉ có một Dept thì điền luôn.
  const put = (key: TextKey, v: string) => setRow((r) => {
    const same = key === 'site' ? positions.find((p) => p.site === v) : undefined;
    const depts = key === 'dept' ? DROP_UNITS[v] : undefined;
    const sub = depts && !depts.includes(r.sub_dept) ? { sub_dept: depts.length === 1 ? depts[0] : '' } : {};
    return { ...r, [key]: v, ...sub, ...(same ? { region: same.region, location: same.location ?? '' } : {}) };
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const missing = FIELDS.filter((f) => f.need && !row[f.key].trim()).map((f) => f.label);
    if (missing.length) { setError(`Chưa nhập: ${missing.join(', ')}.`); return; }
    if (ap.trim() && !/^\d{1,5}$/.test(ap.trim())) { setError('AP phải là số nguyên không âm.'); return; }
    setBusy(true);
    const failed = await onAdd({ ...row, pic: pics.code(row.pic), ap: Number(ap.trim() || 0) });
    setBusy(false);
    if (failed) setError(failed); else onClose();
  };

  return (
    <Modal onClose={onClose} title="Thêm dòng FFM" subtitle="Dòng mới tự vào đúng kho, đúng phòng, xếp theo rank cao xuống thấp." size="lg" align="top" dismissable={!busy}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Banner tone="error">{error}</Banner>}
        <div className="grid grid-cols-1 gap-3 pb-24 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <div key={f.key}>
              <label className={LABEL} htmlFor={`ffm-add-${f.key}`}>{f.label}{f.need && <span className="text-bad"> *</span>}</label>
              <ComboField id={`ffm-add-${f.key}`} value={row[f.key]} options={options[f.key]} onChange={(v) => put(f.key, v)} className={FIELD}
                placeholder="Chọn hoặc gõ" allowFree={f.key !== 'region'} maxLength={200} listLabel={`Mở danh sách ${f.label}`} />
            </div>
          ))}
          <div>
            <label className={LABEL} htmlFor="ffm-add-ap">AP</label>
            <input id="ffm-add-ap" className={FIELD} inputMode="numeric" value={ap} onChange={(e) => setAp(e.target.value)} placeholder="0" />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className={BTN.outline} onClick={onClose} disabled={busy}>Hủy</button>
          <button type="submit" className={BTN.primary} disabled={busy}>{busy ? 'Đang lưu...' : 'Thêm dòng'}</button>
        </div>
      </form>
    </Modal>
  );
}
