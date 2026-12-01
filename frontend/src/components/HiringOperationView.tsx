// Tab "Hiring Operation" (task 17, migration 0053): JD và điều kiện từng vị trí theo site (sheet Hiring Operation).
// Danh sách gọn + bảng chi tiết khi bấm một dòng. Mọi tài khoản xem được; chỉ admin thêm / sửa / xóa / dán từ Google Sheets.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardPaste, ExternalLink, MapPin, Pencil, Plus, Search, Table2, Trash2, X } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { hiringOperationService } from '../services/hiringOperationService.ts';
import {
  HO_COLUMNS,
  HO_LABELS,
  HO_LONG,
  emptyHoInput,
  filterHo,
  parseHoPaste,
  safeHref,
  type HoInput,
  type HoKey,
  type HoRow,
} from '../../../shared/hiringOperation.ts';

type Notice = { ok: boolean; text: string } | null;

const btn = 'inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md border disabled:opacity-40';
const btnGhost = `${btn} border-slate-300 text-slate-700 hover:bg-slate-50`;
const btnPrimary = `${btn} border-blue-600 bg-blue-600 text-white hover:bg-blue-700`;
const input = 'w-full border border-slate-300 rounded-md px-2 py-1 text-xs';
const LINKS: HoKey[] = ['map_link', 'jd_link'];

const Value: React.FC<{ k: HoKey; v: string }> = ({ k, v }) => {
  if (!v) return <span className="text-slate-300">-</span>;
  const href = LINKS.includes(k) ? safeHref(v) : null;
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline inline-flex items-center gap-1 break-all">{v}<ExternalLink className="w-3 h-3 shrink-0" /></a>;
  return <span className="whitespace-pre-line break-words">{v}</span>;
};

const Detail: React.FC<{ row: HoRow; onClose: () => void }> = ({ row, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-3 sm:p-6 overflow-y-auto">
    <div className="w-full max-w-3xl bg-white rounded-lg shadow-xl border border-slate-200 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-slate-800">{row.position}{row.ranking ? ` (${row.ranking})` : ''}</div>
          <div className="text-xs text-slate-500">{[row.dept, row.region, row.site].filter(Boolean).join(' · ')}</div>
        </div>
        <button className="text-slate-500 hover:text-slate-800" onClick={onClose} aria-label="Đóng"><X className="w-4 h-4" /></button>
      </div>
      <dl className="grid grid-cols-1 sm:grid-cols-[170px_1fr] gap-x-3 gap-y-2 text-xs">
        {HO_COLUMNS.filter((k) => !['dept', 'region', 'site', 'position', 'ranking'].includes(k)).map((k) => (
          <React.Fragment key={k}>
            <dt className="text-slate-500">{HO_LABELS[k]}</dt>
            <dd className="text-slate-800"><Value k={k} v={row[k]} /></dd>
          </React.Fragment>
        ))}
      </dl>
    </div>
  </div>
);

const RowForm: React.FC<{ init: HoInput; title: string; busy: boolean; onCancel: () => void; onSave: (v: HoInput) => void }> = ({ init, title, busy, onCancel, onSave }) => {
  const [v, setV] = useState<HoInput>(init);
  const set = (k: HoKey) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-4xl bg-white rounded-lg shadow-xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-800">{title}</div>
          <button className="text-slate-500 hover:text-slate-800" onClick={onCancel} aria-label="Đóng"><X className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {HO_COLUMNS.filter((k) => !HO_LONG.includes(k)).map((k) => (
            <label key={k} className={`block ${k === 'address' || k === 'work_time' ? 'col-span-2' : ''}`}>
              <span className="block text-[11px] text-slate-600 mb-0.5">{HO_LABELS[k]}{k === 'position' ? ' *' : ''}</span>
              <input className={input} value={v[k]} onChange={set(k)} />
            </label>
          ))}
        </div>
        {HO_LONG.map((k) => (
          <label key={k} className="block">
            <span className="block text-[11px] text-slate-600 mb-0.5">{HO_LABELS[k]}</span>
            <textarea rows={k === 'requirements' ? 6 : 3} className={input} value={v[k]} onChange={set(k)} />
          </label>
        ))}
        <div className="flex gap-2 justify-end">
          <button className={btnGhost} onClick={onCancel}>Hủy</button>
          <button className={btnPrimary} disabled={busy || !v.position.trim()} onClick={() => onSave(v)}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
        </div>
      </div>
    </div>
  );
};

const ImportPanel: React.FC<{ hasData: boolean; onDone: (msg: string) => void; onCancel: () => void }> = ({ hasData, onDone, onCancel }) => {
  const [text, setText] = useState('');
  const [replace, setReplace] = useState(hasData);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const parsed = useMemo(() => parseHoPaste(text), [text]);

  const submit = async () => {
    if (replace && hasData && !window.confirm(`Xóa toàn bộ dữ liệu hiện tại và nạp lại ${parsed.rows.length} dòng?`)) return;
    setBusy(true);
    setErr('');
    try {
      const n = await hiringOperationService.importRows(parsed.rows, replace);
      onDone(`Đã nạp ${n} dòng${replace ? ' (thay toàn bộ)' : ''}.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border border-blue-200 bg-blue-50/40 rounded-lg p-3 space-y-2">
      <div className="text-xs font-semibold text-slate-700">Dán dữ liệu từ Google Sheets</div>
      <p className="text-[11px] text-slate-600">
        Trong sheet <b>Hiring Operation</b>, chọn vùng A:W (có thể kèm dòng tiêu đề), nhấn Ctrl+C rồi dán vào ô dưới.
        Ô gộp để trống Dept / Vùng / Site sẽ tự lấy từ dòng trước.
      </p>
      <textarea rows={6} className={`${input} font-mono`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Dán vào đây..." />
      {text.trim() && (
        <div className="text-xs text-slate-700">
          Đọc được <b>{parsed.rows.length}</b> dòng.
          {parsed.skipped.length > 0 && (
            <span className="text-amber-700"> Bỏ {parsed.skipped.length} dòng ({parsed.skipped.slice(0, 5).map((s) => `dòng ${s.line}: ${s.reason}`).join('; ')}{parsed.skipped.length > 5 ? '...' : ''}).</span>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="inline-flex items-center gap-1"><input type="radio" checked={replace} onChange={() => setReplace(true)} /> Thay toàn bộ dữ liệu</label>
        <label className="inline-flex items-center gap-1"><input type="radio" checked={!replace} onChange={() => setReplace(false)} /> Thêm vào cuối</label>
      </div>
      {err && <div className="text-xs text-red-700">{err}</div>}
      <div className="flex gap-2 justify-end">
        <button className={btnGhost} onClick={onCancel}>Hủy</button>
        <button className={btnPrimary} disabled={busy || parsed.rows.length === 0} onClick={() => void submit()}>{busy ? 'Đang nạp...' : 'Nạp dữ liệu'}</button>
      </div>
    </div>
  );
};

const Section: React.FC<{ title: string; keys: HoKey[]; row: HoRow }> = ({ title, keys, row }) => {
  const shown = keys.filter((k) => row[k]);
  if (shown.length === 0) return null;
  return (
    <section className="border-t border-slate-100 pt-3">
      <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">{title}</h4>
      <dl className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-x-3 gap-y-1.5 text-xs">
        {shown.map((k) => (
          <React.Fragment key={k}>
            <dt className="text-slate-500">{HO_LABELS[k]}</dt>
            <dd className="text-slate-800"><Value k={k} v={row[k]} /></dd>
          </React.Fragment>
        ))}
      </dl>
    </section>
  );
};

/** Khung xem JD kiểu trang tìm việc: tiêu đề, nút mở JD / bản đồ, rồi các nhóm thông tin. */
const JdPanel: React.FC<{ row: HoRow; onEdit?: () => void }> = ({ row, onEdit }) => {
  const jd = safeHref(row.jd_link);
  const map = safeHref(row.map_link);
  return (
    <article className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
      <header className="space-y-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-900">{row.position}</h3>
          {onEdit && <button title="Sửa" className="p-1 text-slate-500 hover:text-blue-700" onClick={onEdit}><Pencil className="w-4 h-4" /></button>}
        </div>
        <div className="text-xs text-slate-600">{[row.site, row.region, row.dept].filter(Boolean).join(' · ')}</div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {row.ranking && <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px]">Rank {row.ranking}</span>}
          {row.salary && <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[11px]">{row.salary}</span>}
          {row.work_time && <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 text-[11px] max-w-full truncate">{row.work_time.split('\n')[0]}</span>}
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          {jd ? <a href={jd} target="_blank" rel="noopener noreferrer" className={btnPrimary}><ExternalLink className="w-3.5 h-3.5" /> Xem JD</a>
            : row.jd_link ? <span className="text-[11px] text-slate-500 self-center">JD: {row.jd_link}</span> : null}
          {map && <a href={map} target="_blank" rel="noopener noreferrer" className={btnGhost}><MapPin className="w-3.5 h-3.5" /> Định vị</a>}
        </div>
        {row.address && <div className="text-xs text-slate-600 pt-1">{row.address}</div>}
      </header>
      <Section title="Thu nhập" row={row} keys={['peer_salary', 'salary', 'lcb', 'meal_allowance', 'attraction_allowance', 'seniority_allowance']} />
      <Section title="Điều kiện làm việc" row={row} keys={['work_time', 'insurance', 'overtime']} />
      <Section title="Yêu cầu" row={row} keys={['requirements']} />
      <Section title="Quy trình phỏng vấn" row={row} keys={['interview_process']} />
      <Section title="Chính sách giới thiệu" row={row} keys={['referral', 'signon', 'title_sap']} />
    </article>
  );
};

export const HiringOperationView: React.FC<{ user: UserProfile }> = ({ user }) => {
  const isAdmin = user.role === 'admin';
  const [rows, setRows] = useState<HoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [filter, setFilter] = useState({ region: '', dept: '', site: '', q: '' });
  const [detail, setDetail] = useState<HoRow | null>(null);
  const [form, setForm] = useState<{ id: number | null; init: HoInput } | null>(null);
  const [importing, setImporting] = useState(false);
  const [mode, setMode] = useState<'search' | 'table'>('search');
  const [selId, setSelId] = useState<number | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try { setRows(await hiringOperationService.list()); }
    catch (e) { setNotice({ ok: false, text: (e as Error).message }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const uniq = (k: 'region' | 'dept' | 'site') => [...new Set(rows.map((r) => r[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
  const regions = useMemo(() => uniq('region'), [rows]);
  const depts = useMemo(() => uniq('dept'), [rows]);
  const sites = useMemo(() => uniq('site'), [rows]);
  const list = useMemo(() => filterHo(rows, filter), [rows, filter]);
  const selected = useMemo(() => list.find((r) => r.id === selId) ?? list[0] ?? null, [list, selId]);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setNotice(null);
    try { setNotice({ ok: true, text: await fn() }); setForm(null); await reload(); }
    catch (e) { setNotice({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };

  const th = 'px-2 py-1.5 text-left font-medium text-slate-600 whitespace-nowrap';
  const td = 'px-2 py-1.5 align-top';
  const sel = `${input} max-w-[170px]`;
  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs" role="tablist">
        {([['search', 'Tra cứu', Search], ['table', 'Bảng', Table2]] as const).map(([id, label, Icon]) => (
          <button key={id} role="tab" aria-selected={mode === id} onClick={() => setMode(id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md ${mode === id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${input} max-w-[220px]`} placeholder="Tìm vị trí, site, yêu cầu..." value={filter.q}
          onChange={(e) => setFilter((f) => ({ ...f, q: e.target.value }))} />
        <select className={sel} value={filter.region} onChange={(e) => setFilter((f) => ({ ...f, region: e.target.value }))}>
          <option value="">Mọi vùng</option>{regions.map((r) => <option key={r}>{r}</option>)}
        </select>
        <select className={sel} value={filter.dept} onChange={(e) => setFilter((f) => ({ ...f, dept: e.target.value }))}>
          <option value="">Mọi Dept</option>{depts.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select className={sel} value={filter.site} onChange={(e) => setFilter((f) => ({ ...f, site: e.target.value }))}>
          <option value="">Mọi site</option>{sites.map((s) => <option key={s}>{s}</option>)}
        </select>
        <span className="text-xs text-slate-500">{list.length}/{rows.length} dòng</span>
        {isAdmin && (
          <div className="ml-auto flex gap-2">
            <button className={btnGhost} onClick={() => setImporting((v) => !v)}><ClipboardPaste className="w-3.5 h-3.5" /> Dán từ Sheets</button>
            <button className={btnPrimary} onClick={() => setForm({ id: null, init: emptyHoInput() })}><Plus className="w-3.5 h-3.5" /> Thêm dòng</button>
          </div>
        )}
      </div>
      {notice && <div className={`text-xs rounded-md px-3 py-2 ${notice.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{notice.text}</div>}
      {importing && isAdmin && (
        <ImportPanel hasData={rows.length > 0} onCancel={() => setImporting(false)}
          onDone={(msg) => { setImporting(false); setNotice({ ok: true, text: msg }); void reload(); }} />
      )}
      {loading ? (
        <div className="text-xs text-slate-500 p-4">Đang tải...</div>
      ) : rows.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-xs text-slate-600">
          Chưa có dữ liệu Hiring Operation. {isAdmin ? 'Bấm "Dán từ Sheets" để nạp từ sheet Hiring Operation.' : 'Liên hệ admin để nạp dữ liệu.'}
        </div>
      ) : mode === 'search' ? (
        list.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-xs text-slate-600">Không có vị trí nào khớp bộ lọc.</div>
        ) : (
          <div className="grid md:grid-cols-[minmax(280px,360px)_1fr] gap-3 items-start">
            <ul className="space-y-2 md:max-h-[calc(100vh-15rem)] md:overflow-y-auto md:pr-1">
              {list.map((r) => {
                const on = r.id === (selected?.id ?? null);
                return (
                  <li key={r.id}>
                    <button type="button"
                      onClick={() => { setSelId(r.id); if (window.matchMedia('(max-width: 767px)').matches) setDetail(r); }}
                      className={`w-full text-left rounded-lg border p-3 transition-colors ${on ? 'border-blue-500 bg-blue-50/60' : 'border-slate-200 bg-white hover:border-slate-300'} ${r.active ? '' : 'opacity-50'}`}>
                      <div className="text-sm font-semibold text-slate-900">{r.position}</div>
                      <div className="text-xs text-slate-600 mt-0.5">{[r.site, r.region].filter(Boolean).join(' · ')}</div>
                      <div className="text-[11px] text-slate-500">{r.dept}</div>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {r.ranking && <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]">Rank {r.ranking}</span>}
                        {(r.salary || r.peer_salary) && <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[11px]">{r.salary || r.peer_salary}</span>}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="hidden md:block md:sticky md:top-0">
              {selected && (
                <JdPanel row={selected}
                  onEdit={isAdmin ? () => setForm({ id: selected.id, init: Object.fromEntries(HO_COLUMNS.map((k) => [k, selected[k]])) as HoInput }) : undefined} />
              )}
            </div>
          </div>
        )
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {HO_COLUMNS.map((k) => <th key={k} className={th}>{HO_LABELS[k]}</th>)}{isAdmin && <th className={th} />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((r) => (
                <tr key={r.id} className={`cursor-pointer hover:bg-blue-50/40 ${r.active ? '' : 'opacity-50'}`} onClick={() => setDetail(r)}>
                  {HO_COLUMNS.map((k) => (
                    <td key={k} className={`${td} ${k === 'position' ? 'min-w-[200px] font-medium text-slate-800' : HO_LONG.includes(k) ? 'min-w-[280px] max-w-[380px]' : 'min-w-[110px]'}`}
                      onClick={LINKS.includes(k) ? (e) => e.stopPropagation() : undefined}>
                      {HO_LONG.includes(k) ? <div className="line-clamp-4 whitespace-pre-line break-words">{r[k]}</div> : <Value k={k} v={r[k]} />}
                    </td>
                  ))}
                  {isAdmin && (
                    <td className={`${td} whitespace-nowrap`} onClick={(e) => e.stopPropagation()}>
                      <button title="Sửa" className="p-1 text-slate-600 hover:text-blue-700"
                        onClick={() => setForm({ id: r.id, init: Object.fromEntries(HO_COLUMNS.map((k) => [k, r[k]])) as HoInput })}>
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button title="Xóa" className="p-1 text-slate-600 hover:text-red-700"
                        onClick={() => {
                          if (!window.confirm(`Xóa dòng "${r.position}" (${r.site})?`)) return;
                          void run(async () => { await hiringOperationService.remove(r.id); return 'Đã xóa dòng.'; });
                        }}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {detail && <Detail row={detail} onClose={() => setDetail(null)} />}
      {form && (
        <RowForm init={form.init} busy={busy} title={form.id === null ? 'Thêm dòng Hiring Operation' : 'Sửa dòng Hiring Operation'}
          onCancel={() => setForm(null)}
          onSave={(v) => void run(async () => {
            if (form.id === null) await hiringOperationService.add(v);
            else await hiringOperationService.update(form.id, v);
            return 'Đã lưu.';
          })} />
      )}
    </div>
  );
};
