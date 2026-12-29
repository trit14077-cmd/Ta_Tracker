// Ô lọc TA tự thêm vào bộ lọc bảng Ứng viên: chọn trường, mỗi loại trường có kiểu lọc riêng.
import React, { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { type FieldDefinition } from '../../../shared/fieldCatalog.ts';
import { formatIsoDateToDisplay, parseDisplayDateToIso } from '../../../shared/validation.ts';
import { BUILTIN_FILTERS, EXTRA_FIELDS, extraKind, type ExtraCond } from '../services/extraFilters.ts';
import { DateRangeField } from './DateRangeField.tsx';
import { HeaderFilter } from './HeaderFilter.tsx';
import { FIELD_SM, LABEL, LINK_BTN } from './ui.tsx';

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

export const ExtraFilterField: React.FC<{ field: FieldDefinition; cond: ExtraCond; options: string[]; onChange: (c: ExtraCond | undefined) => void}> = ({ field, cond, options, onChange }) => {
  const kind = extraKind(field);
  const has = cond.has === undefined ? '' : cond.has ? 'yes' : 'no';
  return (
    <div className="fl flex items-start gap-1">
      <label className={LABEL}>{field.label}</label>
      {kind === 'list' ? (
        <HeaderFilter label={field.label} all="Tất cả" keepAll className="!h-9 w-full min-w-0 !text-[13px]" options={() => [...options, '']} value={cond.in} onChange={(v) => onChange(v ? { in: v } : undefined)} />
      ) : (
        <>
          <select value={has} aria-label={field.label} onChange={(e) => onChange(e.target.value ? { has: e.target.value === 'yes' } : undefined)}
            className={`${FIELD_SM} ${kind === 'has' ? 'w-full min-w-0' : 'w-32 shrink-0'}`}>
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
    </div>
  );
};

/** Khung một ô lọc, có nút ✕ ở góc để xóa ô. onRemove trống = không ở chế độ bớt ô, hoặc chưa tải được bố cục. */
export const FilterCell: React.FC<{ wide?: boolean; onRemove?: () => void; children: React.ReactNode }> = ({ wide, onRemove, children }) => (
  <div className={`relative ${wide ? 'col-span-2' : ''}`}>
    {children}
    {onRemove && (
      <button type="button" onClick={onRemove} title="Xóa ô lọc này" aria-label="Xóa ô lọc này"
        className="absolute -right-1.5 -top-2.5 z-[2] inline-flex h-5 w-5 items-center justify-center rounded-full border border-line-strong bg-white text-red-700 hover:border-red-700 hover:bg-red-50">
        <X className="h-3 w-3" />
      </button>
    )}
  </div>
);
export const isWide = (f: FieldDefinition): boolean => !['list', 'has'].includes(extraKind(f));

const CHOICES = [...BUILTIN_FILTERS, ...EXTRA_FIELDS].map(({ key, label }) => ({ key, label }));
/** Nút "Thêm / bớt ô lọc": tick để hiện, bỏ tick để xóa, cả ô có sẵn lẫn ô tự thêm. */
export const AddFilterButton: React.FC<{ shown: string[]; custom: boolean; onChange: (keys: string[]) => void }> = ({ shown, custom, onChange }) => (
  <div className="flex flex-wrap items-center gap-1">
    <Plus className="h-3.5 w-3.5 shrink-0 text-brand" />
    <HeaderFilter label="trường" all="Thêm / bớt ô lọc" keepAll fixedText className="!h-9 min-w-0 flex-1 !text-[13px]" options={() => CHOICES.map((o) => o.label)}
      value={shown.length ? CHOICES.filter((o) => shown.includes(o.key)).map((o) => o.label) : undefined}
      onChange={(v) => onChange(CHOICES.filter((o) => v?.includes(o.label)).map((o) => o.key))} />
    {custom && <button type="button" onClick={() => onChange(BUILTIN_FILTERS.map((b) => b.key))} className={`${LINK_BTN} w-full pl-4 text-left text-xs`}>Về mặc định</button>}
  </div>
);
