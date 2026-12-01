// Tab "Hiring Operation" (task 17, migration 0053): JD và điều kiện từng vị trí theo site (sheet Hiring Operation).
// Danh sách gọn + bảng chi tiết khi bấm một dòng. Mọi tài khoản xem được; chỉ admin thêm / sửa / xóa / dán từ Google Sheets.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardPaste, ExternalLink, Pencil, Plus, Trash2, X } from 'lucide-react';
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
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className={th}>Dept</th><th className={th}>Vùng</th><th className={th}>Site</th><th className={th}>Vị trí</th>
                <th className={th}>Ranking</th><th className={th}>Mức lương</th><th className={th}>Link JD</th>{isAdmin && <th className={th} />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((r) => (
                <tr key={r.id} className={`cursor-pointer hover:bg-blue-50/40 ${r.active ? '' : 'opacity-50'}`} onClick={() => setDetail(r)}>
                  <td className={td}>{r.dept}</td><td className={td}>{r.region}</td><td className={td}>{r.site}</td>
                  <td className={`${td} min-w-[200px] font-medium text-slate-800`}>{r.position}</td>
                  <td className={td}>{r.ranking}</td><td className={td}>{r.salary || r.peer_salary}</td>
                  <td className={td} onClick={(e) => e.stopPropagation()}><Value k="jd_link" v={r.jd_link} /></td>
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
