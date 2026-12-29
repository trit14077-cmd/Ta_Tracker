// Ô lọc TA tự thêm vào bộ lọc bảng Ứng viên: chọn trường, mỗi loại trường có kiểu lọc riêng.
import React, { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { FIELD_BY_KEY, type FieldDefinition } from '../../../shared/fieldCatalog.ts';
import { formatIsoDateToDisplay, parseDisplayDateToIso } from '../../../shared/validation.ts';
import { EXTRA_FIELDS, extraKind, type ExtraCond } from '../services/extraFilters.ts';
import { DateRangeField } from './DateRangeField.tsx';
import { HeaderFilter } from './HeaderFilter.tsx';
import { FIELD_SM, ICON_BTN, LABEL } from './ui.tsx';

/** Gõ xong 400ms mới lọc. */
const LazyInput: React.FC<{ value: string; label: string; placeholder: string; numeric?: boolean; onChange: (v: string) => void }> = ({ value, label, placeholder, numeric, onChange }) => {
  const [text, setText] = useState(value);
  const apply = useRef(onChange);
  useEffect(() => { apply.current = onChange; });
  useEffect(() => setText((t) => (t.trim() === value ? t : value)), [value]);
  useEffect(() => {
    if (text.trim() === value) return;
    const t = window.setTimeout(() => apply.current(text.trim()), 400);
    return () => window.clearTimeout(t);
  }, [text, value]);
  return (
    <input type="text" inputMode={numeric ? 'decimal' : undefined} value={text} maxLength={200} aria-label={label} placeholder={placeholder}
      onChange={(e) => setText(numeric ? e.target.value.replace(/[^\d]/g, '') : e.target.value)} className={`${FIELD_SM} w-full min-w-0`} />
  );
};

export const ExtraFilterField: React.FC<{ field: FieldDefinition; cond: ExtraCond; options: string[]; onChange: (c: ExtraCond | undefined) => void; onRemove: () => void }> = ({ field, cond, options, onChange, onRemove }) => {
  const kind = extraKind(field);
  const has = cond.has === undefined ? '' : cond.has ? 'yes' : 'no';
  return (
    <div className={`fl flex items-start gap-1 ${kind === 'list' || kind === 'has' ? '' : 'col-span-2'}`}>
      <label className={LABEL}>{field.label}</label>
      {kind === 'list' ? (
        <HeaderFilter label={field.label} all="Tất cả" keepAll className="!h-9 w-full min-w-0 !text-[13px]" options={() => [...options, '']} value={cond.in} onChange={(v) => onChange(v ? { in: v } : undefined)} />
      ) : (
        <>
          <select value={has} aria-label={field.label} onChange={(e) => onChange(e.target.value ? { has: e.target.value === 'yes' } : undefined)}
            className={`${FIELD_SM} ${kind === 'has' ? 'w-full min-w-0' : 'w-28 shrink-0'}`}>
            <option value="">{kind === 'has' ? 'Tất cả' : kind === 'text' ? 'Có chứa' : 'Trong khoảng'}</option>
            <option value="yes">Đã có</option>
            <option value="no">Chưa có</option>
          </select>
          {!has && kind === 'text' && <LazyInput value={cond.like ?? ''} label={field.label} placeholder="Gõ để lọc" onChange={(like) => onChange({ like })} />}
          {!has && kind === 'number' && (
            <>
              <LazyInput numeric value={cond.from ?? ''} label={field.label} placeholder="Từ" onChange={(from) => onChange({ ...cond, from })} />
              <LazyInput numeric value={cond.to ?? ''} label={field.label} placeholder="Đến" onChange={(to) => onChange({ ...cond, to })} />
            </>
          )}
          {!has && kind === 'date' && (
            <div className="min-w-0 flex-1">
              <DateRangeField label="Khoảng ngày" from={cond.from ? formatIsoDateToDisplay(cond.from) : ''} to={cond.to ? formatIsoDateToDisplay(cond.to) : ''}
                onChange={(a, b) => onChange({ from: parseDisplayDateToIso(a).iso || '', to: parseDisplayDateToIso(b).iso || '' })} />
            </div>
          )}
        </>
      )}
      <button type="button" onClick={onRemove} title="Bỏ ô lọc này" aria-label="Bỏ ô lọc này" className={`${ICON_BTN} shrink-0`}><X className="h-3.5 w-3.5" /></button>
    </div>
  );
};

/** Nút "Thêm ô lọc": tick các trường muốn có ô lọc. */
export const AddFilterButton: React.FC<{ shown: string[]; onChange: (keys: string[]) => void }> = ({ shown, onChange }) => {
  const labels = shown.map((k) => FIELD_BY_KEY[k].label);
  return (
    <div className="flex items-center gap-1">
      <Plus className="h-3.5 w-3.5 shrink-0 text-brand" />
      <HeaderFilter label="trường" all="Thêm ô lọc" keepAll className="!h-9 w-full !text-[13px]" options={() => EXTRA_FIELDS.map((f) => f.label)}
        value={labels.length ? labels : undefined}
        onChange={(v) => onChange((v ?? []).flatMap((l) => EXTRA_FIELDS.filter((f) => f.label === l).map((f) => f.key)))} />
    </div>
  );
};
