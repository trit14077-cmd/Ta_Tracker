import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

// Bỏ dấu + chữ thường, để gõ "lai xe" vẫn ra "Nhân viên Lái xe nâng".
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase().trim();

interface Props {
  id: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  className: string;
  invalid?: boolean;
  placeholder: string;
  /** true: gõ gì cũng được (chỉ gợi ý); false: chỉ nhận giá trị khớp đúng một mục trong danh sách. */
  allowFree?: boolean;
  maxLength?: number;
  listLabel: string;
}

/** Ô vừa gõ để lọc gợi ý vừa bấm mũi tên để chọn. Ở chế độ chặt, giá trị chỉ được đặt khi khớp đúng một mục trong danh sách. */
export function ComboField({ id, value, options, onChange, className, invalid, placeholder, allowFree, maxLength, listLabel }: Props) {
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [filtering, setFiltering] = useState(false);

  useEffect(() => setText(value), [value]);

  // Đang gõ thì lọc; vừa chọn xong hoặc mới mở thì hiện hết.
  const shown = filtering ? options.filter((o) => norm(o).includes(norm(text))) : options;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const pick = (v: string) => {
    onChange(v);
    setText(v);
    setFiltering(false);
    setOpen(false);
  };

  const type = (v: string) => {
    setText(v);
    setOpen(true);
    setActive(0);
    setFiltering(true);
    onChange(allowFree ? v : (options.find((o) => norm(o) === norm(v)) ?? ''));
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, shown.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && open && shown[active]) { e.preventDefault(); pick(shown[active]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div ref={root} className="relative">
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && shown[active] ? `${listId}-${active}` : undefined}
        aria-invalid={invalid}
        autoComplete="off"
        value={text}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => type(e.target.value)}
        onFocus={() => { setFiltering(false); setOpen(true); }}
        onKeyDown={onKey}
        className={`${className} pr-11`}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label={listLabel}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((o) => !o)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#4C5678]"
      >
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && !(allowFree && shown.length === 0) && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1.5 max-h-60 w-full overflow-auto rounded-2xl border border-[#DDE4F2] bg-white py-1.5 shadow-[0_18px_40px_rgba(28,46,140,0.18)]"
        >
          {shown.length === 0 ? (
            <li className="px-4 py-2.5 text-sm text-slate-500">Không có gợi ý phù hợp</li>
          ) : (
            shown.map((o, i) => (
              <li
                key={o}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={o === value}
                onMouseDown={(e) => { e.preventDefault(); pick(o); }}
                onMouseEnter={() => setActive(i)}
                className={`cursor-pointer px-4 py-2.5 text-[15px] ${i === active ? 'bg-[#EEF2F9]' : ''} ${o === value ? 'font-semibold text-[#1C2E8C]' : 'text-[#0F1A3D]'}`}
              >
                {o}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
