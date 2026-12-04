// Task 21: trang Admin "Không tuyển lại" (nhóm Cài đặt) – 3 mục: Chờ duyệt, Đang áp dụng, Đã gỡ / từ chối.
// Duyệt (chọn 12 tháng / vĩnh viễn), từ chối (ghi lý do), gỡ (ghi lý do); tìm theo tên, mã UV hoặc SĐT.
import React, { useCallback, useEffect, useState } from 'react';
import { Search, ShieldAlert } from 'lucide-react';
import { fmtRehireDate, rehireService, type RehireEntry } from '../services/rehireService.ts';

type Tab = 'pending' | 'active' | 'closed';
const TABS: { id: Tab; label: string }[] = [
  { id: 'pending', label: 'Chờ duyệt' },
  { id: 'active', label: 'Đang áp dụng' },
  { id: 'closed', label: 'Đã gỡ / từ chối' },
];
const CLOSED_LABEL: Record<string, string> = { rejected: 'Bị từ chối', removed: 'Đã gỡ', expired: 'Hết hiệu lực' };

export const RehireAdminView: React.FC<{ onOpenCandidate: (id: number) => void }> = ({ onOpenCandidate }) => {
  const [tab, setTab] = useState<Tab>('pending');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<RehireEntry[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  // ô nhập theo dòng: ghi chú (từ chối / gỡ / duyệt) và thời hạn khi duyệt
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [perm, setPerm] = useState<Record<number, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await rehireService.adminList(tab, query);
      setItems(r.items);
      setCounts(r.counts);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách không tuyển lại.');
    } finally {
      setLoading(false);
    }
  }, [tab, query]);
  useEffect(() => { void load(); }, [load]);

  const act = async (id: number, fn: () => Promise<unknown>) => {
    setBusyId(id);
    setError('');
    try {
      await fn();
      setNotes((n) => ({ ...n, [id]: '' }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thực hiện được.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm text-xs">
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center gap-3">
        <ShieldAlert className="w-5 h-5 text-red-600" />
        <div className="flex-1 min-w-[200px]">
          <p className="font-bold text-sm text-slate-900">Danh sách ứng viên không nên tuyển lại</p>
          <p className="text-slate-500">TA đề xuất từ hồ sơ, Admin duyệt. Ai nhập lại ứng viên trùng SĐT, email hoặc CCCD sẽ thấy cảnh báo đỏ.</p>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }} className="flex items-center gap-1.5">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-2.5 top-3 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên, mã UV hoặc SĐT" className="h-10 pl-8 pr-2 w-60 border border-[#D5DBE6] rounded-lg focus:outline-none focus:border-[#10205E]" />
          </div>
          <button type="submit" className="h-10 px-4 text-sm font-semibold rounded-lg bg-[#10205E] text-white hover:bg-[#1B2F7A]">Tìm</button>
        </form>
      </div>
      <div className="px-4 pt-3 flex gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 -mb-px border-b-2 font-semibold ${tab === t.id ? 'border-red-600 text-red-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {t.label} ({counts[t.id] ?? 0})
          </button>
        ))}
      </div>
      {error && <p className="px-4 py-2 text-red-700 bg-red-50 border-b border-red-200">{error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-slate-50 text-slate-600 text-left">
            <tr>
              <th className="px-3 py-2 font-semibold">Ứng viên</th>
              <th className="px-3 py-2 font-semibold">SĐT / Email / CCCD</th>
              <th className="px-3 py-2 font-semibold">Nhóm lý do và ghi chú</th>
              <th className="px-3 py-2 font-semibold">Đề xuất</th>
              <th className="px-3 py-2 font-semibold w-[300px]">{tab === 'closed' ? 'Kết quả' : 'Thao tác'}</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-500">Đang tải...</td></tr>}
            {!loading && items.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-500">Không có dòng nào.</td></tr>}
            {!loading && items.map((d) => (
              <tr key={d.id} className="border-t border-slate-100 align-top">
                <td className="px-3 py-2">
                  <p className="font-semibold text-slate-900" data-no-i18n>{d.full_name}</p>
                  {d.record_id ? (
                    <button type="button" onClick={() => onOpenCandidate(d.record_id!)} className="font-mono-tabular text-blue-700 hover:underline" data-no-i18n>
                      {d.candidate_code}
                    </button>
                  ) : <span className="font-mono-tabular text-slate-500" data-no-i18n>{d.candidate_code}</span>}
                  {d.pic && <span className="text-slate-500" data-no-i18n> · {d.pic}</span>}
                </td>
                <td className="px-3 py-2 text-slate-700" data-no-i18n>
                  {[d.phone, d.email, d.id_number].filter(Boolean).map((v) => <div key={v}>{v}</div>)}
                </td>
                <td className="px-3 py-2 max-w-[320px]">
                  <p className="font-semibold text-red-800">{d.reason_group}</p>
                  <p className="text-slate-700 whitespace-pre-wrap" data-no-i18n>{d.note}</p>
                </td>
                <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                  <span data-no-i18n>{d.proposed_by}</span>
                  <div>{fmtRehireDate(d.proposed_at)}</div>
                  {d.status === 'active' && <div className="text-red-700">{d.expires_at ? `Đến ${fmtRehireDate(d.expires_at)}` : 'Vĩnh viễn'}</div>}
                </td>
                <td className="px-3 py-2">
                  {d.status === 'pending' && (
                    <div className="space-y-1.5">
                      <input value={notes[d.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [d.id]: e.target.value }))} placeholder="Ghi chú (bắt buộc khi từ chối)" className="w-full h-8 px-2 border border-slate-300 rounded-md" />
                      <div className="flex items-center gap-1.5">
                        <select value={perm[d.id] ? 'p' : '12'} onChange={(e) => setPerm((p) => ({ ...p, [d.id]: e.target.value === 'p' }))} className="h-8 px-1.5 border border-slate-300 rounded-md bg-white">
                          <option value="12">12 tháng</option>
                          <option value="p">Vĩnh viễn</option>
                        </select>
                        <button type="button" disabled={busyId === d.id} onClick={() => act(d.id, () => rehireService.review(d.id, true, notes[d.id] ?? '', Boolean(perm[d.id])))} className="h-8 px-3 font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50">
                          Duyệt
                        </button>
                        <button
                          type="button"
                          disabled={busyId === d.id || !(notes[d.id] ?? '').trim()}
                          onClick={() => act(d.id, () => rehireService.review(d.id, false, notes[d.id] ?? ''))}
                          className="h-8 px-3 border border-slate-300 rounded-md bg-white hover:bg-slate-50 disabled:opacity-50"
                          title="Ghi lý do từ chối trước"
                        >
                          Từ chối
                        </button>
                      </div>
                    </div>
                  )}
                  {d.status === 'active' && tab === 'active' && (
                    <div className="space-y-1.5">
                      <p className="text-slate-500">Duyệt bởi <span data-no-i18n>{d.reviewed_by}</span>, {fmtRehireDate(d.approved_at)}</p>
                      <div className="flex items-center gap-1.5">
                        <input value={notes[d.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [d.id]: e.target.value }))} placeholder="Lý do gỡ" className="flex-1 h-8 px-2 border border-slate-300 rounded-md" />
                        <button
                          type="button"
                          disabled={busyId === d.id || !(notes[d.id] ?? '').trim()}
                          onClick={() => act(d.id, () => rehireService.remove(d.id, notes[d.id] ?? ''))}
                          className="h-8 px-3 border border-slate-300 rounded-md bg-white hover:bg-slate-50 disabled:opacity-50"
                        >
                          Gỡ
                        </button>
                      </div>
                    </div>
                  )}
                  {tab === 'closed' && (
                    <div className="text-slate-600">
                      <p className="font-semibold">{CLOSED_LABEL[d.status] || d.status}</p>
                      {d.status === 'rejected' && <p><span data-no-i18n>{d.reviewed_by}</span>: <span data-no-i18n>{d.review_note}</span></p>}
                      {d.status === 'removed' && <p><span data-no-i18n>{d.removed_by}</span>, {fmtRehireDate(d.removed_at)}: <span data-no-i18n>{d.remove_note}</span></p>}
                      {d.status === 'expired' && <p>{fmtRehireDate(d.expires_at)}</p>}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
