// Task 29: hàng nút nhanh "Bộ lọc đã lưu" trên đầu bảng ứng viên.
// Bấm 1 nút = áp bộ lọc + cách sắp xếp đã lưu. Bộ lọc riêng (tối đa 10) + bộ lọc dùng chung (Admin tạo, TA chỉ dùng).
import React, { useEffect, useRef, useState } from 'react';
import { Bookmark, Pencil, Plus, Star, Trash2, Users, X } from 'lucide-react';
import {
  addPersonal, countActive, expandFilters, MAX_PERSONAL_FILTERS, removePersonal, renamePersonal, savedFiltersService, toSaved,
  type FilterValues, type PersonalStore, type SavedFilter,
} from '../services/savedFiltersService.ts';

interface Props {
  isAdmin: boolean;
  filters: FilterValues;
  sortBy: string;
  sortDir: 'asc' | 'desc';
  /** Áp bộ lọc đã lưu (thay toàn bộ ô lọc + sắp xếp). */
  onApply: (filters: FilterValues, sortBy: string, sortDir: 'asc' | 'desc') => void;
  /** Không tự áp bộ lọc mặc định (VD mở bảng từ chuông "hồ sơ kẹt"). */
  skipDefault?: boolean;
}

type Mode = { kind: 'save' } | { kind: 'rename'; f: SavedFilter } | null;

function sameFilters(a: FilterValues, b: Partial<FilterValues>): boolean {
  return JSON.stringify(expandFilters(a)) === JSON.stringify(expandFilters(b));
}

export const SavedFiltersBar: React.FC<Props> = ({ isAdmin, filters, sortBy, sortDir, onApply, skipDefault }) => {
  const [store, setStore] = useState<PersonalStore>({ items: [], default: null });
  const [shared, setShared] = useState<SavedFilter[]>([]);
  const [mode, setMode] = useState<Mode>(null);
  const [name, setName] = useState('');
  const [asShared, setAsShared] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [manage, setManage] = useState(false);
  const appliedDefault = useRef(false);

  const reload = async (applyDefault: boolean) => {
    try {
      const r = await savedFiltersService.load();
      setStore(r.personal);
      setShared(r.shared);
      if (applyDefault && !appliedDefault.current && !skipDefault && r.personal.default) {
        const all = [...toSaved(r.personal), ...r.shared];
        const d = all.find((x) => x.key === r.personal.default);
        if (d) onApply(expandFilters(d.filters), d.sortBy, d.sortDir);
      }
    } catch {
      // không tải được: hàng nút vẫn cho lưu bộ lọc riêng
    } finally {
      appliedDefault.current = true;
    }
  };
  useEffect(() => {
    void reload(true);
  }, []);

  const all = [...shared, ...toSaved(store)];
  const activeKey = all.find((x) => sameFilters(filters, x.filters) && x.sortBy === sortBy && x.sortDir === sortDir)?.key;

  const persist = async (next: PersonalStore) => {
    const prev = store;
    setStore(next);
    try {
      await savedFiltersService.savePersonal(next);
    } catch (e) {
      setStore(prev);
      setErr(e instanceof Error ? e.message : 'Không lưu được bộ lọc.');
    }
  };

  const submit = async () => {
    setErr('');
    setBusy(true);
    try {
      if (mode?.kind === 'save') {
        if (asShared) {
          await savedFiltersService.saveShared(null, name, filters, sortBy, sortDir);
          await reload(false);
        } else {
          const next = addPersonal(store, name, filters, sortBy, sortDir, savedFiltersService.newId());
          if (typeof next === 'string') return setErr(next);
          await persist(next);
        }
      } else if (mode?.kind === 'rename') {
        const f = mode.f;
        if (f.shared) {
          await savedFiltersService.renameShared(Number(f.key.slice(2)), f, name);
          await reload(false);
        } else {
          const next = renamePersonal(store, f.key.slice(2), name);
          if (typeof next === 'string') return setErr(next);
          await persist(next);
        }
      }
      setMode(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không lưu được bộ lọc.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (f: SavedFilter) => {
    if (!window.confirm(`Xóa bộ lọc "${f.name}"${f.shared ? ' (dùng chung cho cả team)' : ''}?`)) return;
    setErr('');
    if (f.shared) {
      try {
        await savedFiltersService.deleteShared(Number(f.key.slice(2)));
        if (store.default === f.key) await persist({ ...store, default: null });
        await reload(false);
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Không xóa được bộ lọc.');
      }
    } else {
      await persist(removePersonal(store, f.key.slice(2)));
    }
  };

  const toggleDefault = (f: SavedFilter) => void persist({ ...store, default: store.default === f.key ? null : f.key });

  const openSave = () => {
    setErr('');
    setName('');
    setAsShared(false);
    setMode({ kind: 'save' });
  };
  const canSave = countActive(filters) > 0 || sortBy !== 'id' || sortDir !== 'desc';

  return (
    <div className="pt-3 border-t border-slate-100">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 mr-1">
          <Bookmark className="w-3.5 h-3.5" /> Bộ lọc đã lưu:
        </span>
        {all.length === 0 && <span className="text-xs text-slate-400">chưa có</span>}
        {all.map((f) => {
          const on = f.key === activeKey;
          return (
            <span key={f.key} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => onApply(expandFilters(f.filters), f.sortBy, f.sortDir)}
                title={`${countActive(f.filters)} ô lọc${f.shared ? ' – dùng chung cho cả team' : ''}${store.default === f.key ? ' – mặc định khi mở bảng' : ''}`}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${on
                  ? 'bg-[#10205E] text-white border-[#10205E]'
                  : f.shared ? 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'}`}
              >
                {f.shared && <Users className="w-3 h-3" />}
                {store.default === f.key && <Star className="w-3 h-3 fill-current" />}
                {f.name}
              </button>
              {manage && (
                <span className="inline-flex items-center ml-0.5">
                  <button type="button" title={store.default === f.key ? 'Bỏ mặc định' : 'Đặt làm mặc định khi mở bảng'} onClick={() => toggleDefault(f)}
                    className="p-1 text-amber-600 hover:bg-amber-50 rounded"><Star className={`w-3 h-3 ${store.default === f.key ? 'fill-current' : ''}`} /></button>
                  {(!f.shared || isAdmin) && (<>
                    <button type="button" title="Đổi tên" onClick={() => { setErr(''); setName(f.name); setMode({ kind: 'rename', f }); }}
                      className="p-1 text-slate-500 hover:bg-slate-100 rounded"><Pencil className="w-3 h-3" /></button>
                    <button type="button" title="Xóa" onClick={() => void remove(f)}
                      className="p-1 text-red-600 hover:bg-red-50 rounded"><Trash2 className="w-3 h-3" /></button>
                  </>)}
                </span>
              )}
            </span>
          );
        })}
        <button
          type="button"
          onClick={openSave}
          disabled={!canSave}
          title={canSave ? 'Lưu các ô lọc và cách sắp xếp đang dùng (không lưu ô tìm kiếm)' : 'Chọn ít nhất 1 ô lọc rồi lưu'}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-white border border-blue-300 rounded hover:bg-blue-50 disabled:opacity-50"
        >
          <Plus className="w-3 h-3" /> Lưu bộ lọc
        </button>
        {all.length > 0 && (
          <button type="button" onClick={() => setManage((m) => !m)}
            className="px-2 py-1 text-xs text-slate-500 hover:text-slate-800 underline">
            {manage ? 'Xong' : 'Quản lý'}
          </button>
        )}
        <span className="text-[11px] text-slate-400 ml-1">{store.items.length}/{MAX_PERSONAL_FILTERS} bộ riêng</span>
      </div>

      {mode && (
        <div className="mt-2 flex flex-wrap items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded">
          <input
            autoFocus
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void submit(); if (e.key === 'Escape') setMode(null); }}
            placeholder='Tên bộ lọc, VD "R1 Pending miền Bắc"'
            className="w-64 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
          />
          {mode.kind === 'save' && isAdmin && (
            <label className="inline-flex items-center gap-1 text-xs text-slate-700 cursor-pointer">
              <input type="checkbox" checked={asShared} onChange={(e) => setAsShared(e.target.checked)} />
              Dùng chung cho cả team
            </label>
          )}
          <button type="button" disabled={busy} onClick={() => void submit()}
            className="px-3 py-1 text-xs font-semibold text-white bg-[#10205E] rounded hover:bg-[#1B2F7A] disabled:opacity-60">
            {mode.kind === 'save' ? 'Lưu' : 'Đổi tên'}
          </button>
          <button type="button" onClick={() => setMode(null)} className="p-1 text-slate-500 hover:text-slate-800" title="Hủy">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {err && <div className="mt-1 text-xs text-red-600">{err}</div>}
    </div>
  );
};
