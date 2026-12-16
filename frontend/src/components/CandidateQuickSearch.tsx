// Ô tìm nhanh ứng viên: gõ tên / mã / mã NV / SĐT → xổ danh sách người, bấm một dòng là mở hồ sơ.
import React, { useEffect, useRef, useState } from 'react';
import { Search, UserRound, XCircle } from 'lucide-react';
import { candidateService, type CandidateSuggestion } from '../services/candidateService.ts';

export const CandidateQuickSearch: React.FC<{
  value: string; onChange: (v: string) => void; onPick: (id: number) => void;
}> = ({ value, onChange, onPick }) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CandidateSuggestion[] | null>(null);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const q = value.trim();

  useEffect(() => {
    setItems(null);
    setActive(0);
    if (!open || q.length < 2) return;
    let stale = false;
    const t = window.setTimeout(() => {
      candidateService.suggestCandidates(q)
        .then((list) => { if (!stale) setItems(list); })
        .catch(() => { if (!stale) setItems([]); });
    }, 250);
    return () => { stale = true; window.clearTimeout(t); };
  }, [q, open]);

  const pick = (s: CandidateSuggestion) => { setOpen(false); input.current?.blur(); onPick(s.id); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { setOpen(false); return; }
    if (!items?.length || !open) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => (i + 1) % items.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (i + items.length - 1) % items.length); }
    else if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); pick(items[active]); }
  };

  return (
    <div className="relative w-full min-w-0">
      <div className="flex items-center gap-2.5 h-10 px-4 bg-[#F4F6FA] border border-[#DCE2EE] focus-within:bg-white rounded-full focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
        <Search className="w-4 h-4 text-slate-500 shrink-0" />
        <input
          ref={input}
          value={value}
          onChange={(e) => { onChange(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKey}
          placeholder="Tìm tên, mã, mã NV, SĐT…"
          aria-label="Tìm tên, mã, mã NV, SĐT…"
          className="w-full min-w-0 text-sm text-slate-900 outline-none bg-transparent"
        />
        {value && (
          <button type="button" aria-label="Xóa chữ đang tìm" className="shrink-0 text-slate-400 hover:text-slate-700"
            onClick={() => { onChange(''); input.current?.focus(); }}>
            <XCircle className="w-5 h-5" />
          </button>
        )}
      </div>
      {open && q.length >= 2 && items && (
        <ul role="listbox" className="absolute left-0 right-0 top-full mt-1 z-40 max-h-96 overflow-y-auto bg-white border border-[#E6EAF1] rounded-xl shadow-lg py-1">
          {items.length === 0 && <li className="px-4 py-3 text-xs text-slate-500">Không tìm thấy ứng viên nào</li>}
          {items.map((s, i) => (
            <li key={s.id} role="option" aria-selected={i === active}
              // mousedown: chạy trước blur của ô nhập, không thì danh sách đóng trước khi kịp bấm
              onMouseDown={(e) => { e.preventDefault(); pick(s); }}
              onMouseEnter={() => setActive(i)}
              className={`flex items-center gap-3 px-4 py-2 cursor-pointer ${i === active ? 'bg-[#F1F4FA]' : ''}`}>
              <UserRound className="w-5 h-5 text-slate-600 shrink-0" />
              <div className="min-w-0" data-no-i18n>
                <div className="text-sm font-semibold text-slate-900 truncate">{s.full_name || s.candidate_code}</div>
                <div className="text-xs text-slate-500 truncate">{[s.position, s.site, s.emp_id || s.candidate_code].filter(Boolean).join(' | ')}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
