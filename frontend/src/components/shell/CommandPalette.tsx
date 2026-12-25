// Tìm nhanh toàn app (Ctrl+K): gõ tên màn hình để mở, gõ tên / mã / SĐT để mở thẳng hồ sơ ứng viên.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search, UserRound } from 'lucide-react';
import { candidateService, type CandidateSuggestion } from '../../services/candidateService.ts';
import { translateAll } from '../../i18nNew.ts';
import { Modal } from '../overlay.tsx';
import { searchScreens, type NavGroup, type ScreenHit } from './navModel.ts';

type Row = { kind: 'screen'; hit: ScreenHit } | { kind: 'person'; hit: CandidateSuggestion };

export const CommandPalette: React.FC<{
  groups: NavGroup[];
  /** false: tài khoản không xem được tab Ứng viên thì không tìm hồ sơ. */
  withCandidates: boolean;
  onClose: () => void;
  onOpenScreen: (id: string, child?: string) => void;
  onOpenCandidate: (id: number) => void;
}> = ({ groups, withCandidates, onClose, onOpenScreen, onOpenCandidate }) => {
  const [q, setQ] = useState('');
  const [people, setPeople] = useState<CandidateSuggestion[] | null>([]);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const text = q.trim();

  useEffect(() => {
    if (!withCandidates || text.length < 2) { setPeople([]); return undefined; }
    let stale = false;
    setPeople(null);
    const t = window.setTimeout(() => {
      candidateService.suggestCandidates(text).then((l) => { if (!stale) setPeople(l); }, () => { if (!stale) setPeople([]); });
    }, 250);
    return () => { stale = true; window.clearTimeout(t); };
  }, [text, withCandidates]);

  // Tìm được cả tên tiếng Anh khi đang dùng giao diện tiếng Anh.
  const searchable = useMemo(() => groups.map((g) => ({ ...g, items: g.items.map((it) => ({ ...it, keywords: `${it.keywords ?? ''} ${translateAll(it.label)}` })) })), [groups]);
  const screens = useMemo(() => searchScreens(searchable, text).slice(0, text ? 7 : 40), [searchable, text]);
  const rows: Row[] = [...screens.map((hit): Row => ({ kind: 'screen', hit })), ...(people ?? []).slice(0, 8).map((hit): Row => ({ kind: 'person', hit }))];
  const at = Math.min(active, Math.max(0, rows.length - 1));

  const run = (r: Row | undefined) => {
    if (!r) return;
    onClose();
    if (r.kind === 'screen') onOpenScreen(r.hit.id, r.hit.child);
    else onOpenCandidate(r.hit.id);
  };
  const move = (d: number) => {
    if (!rows.length) return;
    const n = (at + d + rows.length) % rows.length;
    setActive(n);
    list.current?.querySelector(`[data-row="${n}"]`)?.scrollIntoView({ block: 'nearest' });
  };
  const rowCls = (i: number) => `flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${i === at ? 'bg-tint text-brand' : 'text-ink'}`;
  const head = 'px-3 pb-1 pt-3 text-2xs font-semibold uppercase tracking-wider text-muted';

  return (
    <Modal onClose={onClose} label="Tìm nhanh" size="md" align="top" scroll={false}>
      <div className="flex shrink-0 items-center gap-3 border-b border-line px-4">
        <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden />
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls="cmdk-list"
          aria-activedescendant={rows.length ? `cmdk-${at}` : undefined}
          value={q}
          onChange={(e) => { setQ(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
            else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
            else if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); run(rows[at]); }
          }}
          placeholder={withCandidates ? 'Tìm màn hình, tên hoặc SĐT ứng viên' : 'Tìm màn hình'}
          aria-label="Tìm nhanh"
          className="h-12 w-full bg-transparent text-base outline-none"
        />
        <kbd className="hidden shrink-0 rounded-sm border border-line-strong bg-ice px-1.5 text-2xs text-muted sm:block" data-no-i18n>Esc</kbd>
      </div>
      <div ref={list} id="cmdk-list" role="listbox" aria-label="Tìm nhanh" className="min-h-0 flex-1 overflow-y-auto p-2 pt-0 sm:max-h-[56vh]">
        {screens.length > 0 && <div className={head}>Màn hình</div>}
        {rows.map((r, i) => r.kind === 'screen' && (
          <button key={`s-${r.hit.id}-${r.hit.child ?? ''}`} id={`cmdk-${i}`} data-row={i} role="option" aria-selected={i === at} type="button" tabIndex={-1} onMouseMove={() => setActive(i)} onClick={() => run(r)} className={rowCls(i)}>
            <r.hit.icon className="h-4 w-4 shrink-0 text-steel" />
            <span className="min-w-0 flex-1 truncate font-medium">{r.hit.label}</span>
            <span className="shrink-0 text-xs text-muted">{r.hit.group}</span>
            {i === at && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-steel" aria-hidden />}
          </button>
        ))}
        {text.length >= 2 && withCandidates && <div className={head}>Ứng viên</div>}
        {rows.map((r, i) => r.kind === 'person' && (
          <button key={`p-${r.hit.id}`} id={`cmdk-${i}`} data-row={i} role="option" aria-selected={i === at} type="button" tabIndex={-1} onMouseMove={() => setActive(i)} onClick={() => run(r)} className={rowCls(i)}>
            <UserRound className="h-4 w-4 shrink-0 text-steel" />
            <span className="min-w-0 flex-1" data-no-i18n>
              <span className="block truncate font-medium">{r.hit.full_name || r.hit.candidate_code}</span>
              <span className="block truncate text-xs text-muted">{[r.hit.position, r.hit.site, r.hit.emp_id || r.hit.candidate_code].filter(Boolean).join(' · ')}</span>
            </span>
            {i === at && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-steel" aria-hidden />}
          </button>
        ))}
        {people === null && <p className="px-3 py-2 text-sm text-muted" role="status">Đang tìm...</p>}
        {text.length >= 2 && withCandidates && people?.length === 0 && <p className="px-3 py-2 text-sm text-muted">Không tìm thấy ứng viên nào</p>}
        {text.length > 0 && !withCandidates && rows.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted">Không có màn hình nào khớp</p>}
      </div>
    </Modal>
  );
};
