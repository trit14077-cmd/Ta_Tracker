// Tab "Help / Góp ý" (migration 0074): TA báo lỗi, góp ý, hỏi đáp để cải thiện hệ thống.
// Mọi tài khoản: gửi phản hồi và xem phản hồi của mình (kèm trạng thái, trả lời của admin).
// Admin: thêm danh sách tất cả phản hồi, lọc, đổi trạng thái và ghi chú trả lời.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, MessageSquarePlus, Search, X, Trash2 } from 'lucide-react';
import { BTN, FIELD, FilterActions, FilterCard, FilterField, subTab } from './ui.tsx';
import { useHeroKpis } from './PageHero.tsx';
import { EmptyState } from './EmptyState.tsx';
import { ToneChip, type Tone } from './StatusChip.tsx';
import type { UserProfile } from '../services/authService.ts';
import { feedbackService } from '../services/feedbackService.ts';
import {
  BODY_MAX, DEFAULT_FEEDBACK_FILTER, FEEDBACK_KINDS, FEEDBACK_SEVERITIES, FEEDBACK_STATUSES, KIND_LABELS, NOTE_MAX, PAGE_MAX,
  SEVERITY_LABELS, STATUS_LABELS, TITLE_MAX, filterFeedback, summarizeFeedback, validateFeedback,
  type FeedbackFilter, type FeedbackItem, type FeedbackKind, type FeedbackSeverity, type FeedbackStatus,
} from '../../../shared/feedback.ts';

type Notice = { ok: boolean; text: string } | null;
type Sub = 'send' | 'mine' | 'all';

const STATUS_TONE: Record<FeedbackStatus, Tone> = { new: 'wait', in_progress: 'info', done: 'ok', wont: 'hold' };
const KIND_TONE: Record<FeedbackKind, Tone> = { bug: 'fail', suggestion: 'info', question: 'other' };
const input = 'w-full px-2.5 py-2 rounded-lg border border-[#D5DBE6] bg-white text-[13px] text-slate-800 focus:outline-none focus:border-[#10205E]';

const when = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

const StatusChip: React.FC<{ s: FeedbackStatus }> = ({ s }) => <ToneChip tone={STATUS_TONE[s]}>{STATUS_LABELS[s]}</ToneChip>;
const KindChip: React.FC<{ k: FeedbackKind }> = ({ k }) => <ToneChip tone={KIND_TONE[k]}>{KIND_LABELS[k]}</ToneChip>;

const Banner: React.FC<{ n: Notice }> = ({ n }) =>
  n ? <div role="status" className={`text-sm rounded-lg px-3 py-2 border ${n.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{n.text}</div> : null;

const SendForm: React.FC<{ onSent: () => void }> = ({ onSent }) => {
  const [kind, setKind] = useState<FeedbackKind>('bug');
  const [severity, setSeverity] = useState<FeedbackSeverity>('low');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [page, setPage] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const submit = async () => {
    const err = validateFeedback({ title, body, page });
    if (err) { setNotice({ ok: false, text: err }); return; }
    setBusy(true);
    setNotice(null);
    try {
      await feedbackService.submit({ kind, severity: kind === 'bug' ? severity : 'low', title: title.trim(), body: body.trim(), page: page.trim() });
      setTitle(''); setBody(''); setPage(''); setSeverity('low');
      setNotice({ ok: true, text: 'Đã gửi. Cảm ơn bạn! Bạn có thể xem trạng thái ở mục "Phản hồi của tôi".' });
      onSent();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Không gửi được phản hồi.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-tour="fb-form" className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 max-w-3xl">
      <p className="text-sm text-slate-600">Gặp lỗi, có ý tưởng hay thắc mắc? Hãy cho nhóm biết để hệ thống tốt hơn. Càng mô tả cụ thể càng dễ xử lý.</p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Loại phản hồi">
        {FEEDBACK_KINDS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
            className={kind === k ? BTN.outlineOn : BTN.outline}>
            {kind === k && <Check className="w-4 h-4" />} {KIND_LABELS[k]}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="text-xs font-semibold text-[#56607F]">Tiêu đề</span>
        <input className={`${input} mt-1`} value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)}
          placeholder="Ví dụ: Bấm Lưu hồ sơ nhưng không thấy thay đổi" />
      </label>
      <label className="block">
        <span className="text-xs font-semibold text-[#56607F]">Mô tả</span>
        <textarea className={`${input} mt-1`} rows={6} value={body} maxLength={BODY_MAX} onChange={(e) => setBody(e.target.value)}
          placeholder="Bạn đang làm gì, thấy gì xảy ra, mong muốn điều gì. Không ghi mật khẩu hay thông tin cá nhân ứng viên." />
        <span className="text-[11px] text-slate-400">{body.length}/{BODY_MAX}</span>
      </label>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="text-xs font-semibold text-[#56607F]">Màn hình / chức năng liên quan (không bắt buộc)</span>
          <input className={`${input} mt-1`} value={page} maxLength={PAGE_MAX} onChange={(e) => setPage(e.target.value)} placeholder="Ví dụ: Ứng viên, Báo cáo, Bonus" />
        </label>
        {kind === 'bug' && (
          <label className="block">
            <span className="text-xs font-semibold text-[#56607F]">Mức độ ảnh hưởng</span>
            <select className={`${input} mt-1 h-10`} value={severity} onChange={(e) => setSeverity(e.target.value as FeedbackSeverity)}>
              {FEEDBACK_SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_LABELS[s]}</option>)}
            </select>
          </label>
        )}
      </div>
      <Banner n={notice} />
      <button type="button" data-tour="fb-send" className={BTN.primary} disabled={busy} onClick={() => void submit()}>
        <MessageSquarePlus className="w-4 h-4" /> {busy ? 'Đang gửi...' : 'Gửi phản hồi'}
      </button>
    </div>
  );
};

const MineList: React.FC<{ items: FeedbackItem[]; loading: boolean; onSend: () => void }> = ({ items, loading, onSend }) => {
  if (loading) return <div className="text-sm text-slate-500">Đang tải...</div>;
  if (!items.length) {
    return <EmptyState title="Bạn chưa gửi phản hồi nào" hint="Gửi lỗi hoặc góp ý đầu tiên của bạn." actions={[{ label: 'Gửi phản hồi', onClick: onSend }]} />;
  }
  return (
    <div className="space-y-3 max-w-3xl">
      {items.map((it) => (
        <div key={it.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <div className="flex items-center gap-3"><KindChip k={it.kind} /><StatusChip s={it.status} /></div>
            <span className="text-xs text-slate-400">{when(it.created_at)}</span>
          </div>
          <div className="text-sm font-semibold text-[#0F1A3D]">{it.title}</div>
          <p className="text-sm text-slate-600 whitespace-pre-wrap">{it.body}</p>
          {it.page && <div className="text-xs text-slate-400">{`Màn hình: ${it.page}`}</div>}
          {it.admin_note && (
            <div className="text-sm bg-[#F3F6FB] border border-[#D5DBE6] rounded-lg px-3 py-2">
              <div className="text-xs font-semibold text-[#56607F] mb-0.5">Trả lời từ nhóm</div>
              <div className="whitespace-pre-wrap text-slate-700">{it.admin_note}</div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

const DetailModal: React.FC<{ item: FeedbackItem; onClose: () => void; onSaved: () => void }> = ({ item, onClose, onSaved }) => {
  const [status, setStatus] = useState<FeedbackStatus>(item.status);
  const [note, setNote] = useState(item.admin_note);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const save = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await feedbackService.update(item.id, status, note.trim());
      onSaved();
      onClose();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Không lưu được xử lý phản hồi.' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm('Xóa phản hồi này? Người gửi cũng sẽ không còn thấy nó.')) return;
    setBusy(true);
    setNotice(null);
    try {
      await feedbackService.remove(item.id);
      onSaved();
      onClose();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Không xóa được phản hồi.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-3 sm:p-6 overflow-y-auto" onClick={onClose}>
      <div className="w-full max-w-2xl bg-white rounded-xl shadow-xl border border-slate-200 p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold text-[#0F1A3D]">{item.title}</h3>
          <button className="text-slate-500 hover:text-slate-800" onClick={onClose} aria-label="Đóng"><X className="w-5 h-5" /></button>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <KindChip k={item.kind} />
          <span>{SEVERITY_LABELS[item.severity]}</span>
          <span>{`${item.author || item.author_username || ''} · ${when(item.created_at)}`}</span>
          {item.page && <span>{`Màn hình: ${item.page}`}</span>}
        </div>
        <p className="text-sm text-slate-700 whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-lg p-3">{item.body}</p>
        <div className="grid sm:grid-cols-[200px_1fr] gap-3">
          <label className="block">
            <span className="text-xs font-semibold text-[#56607F]">Trạng thái</span>
            <select className={`${input} mt-1 h-10`} value={status} onChange={(e) => setStatus(e.target.value as FeedbackStatus)}>
              {FEEDBACK_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-[#56607F]">Trả lời cho người gửi (họ sẽ thấy)</span>
            <textarea className={`${input} mt-1`} rows={3} value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>
        {item.handled_by_name && item.handled_at && <div className="text-xs text-slate-400">{`Xử lý gần nhất: ${item.handled_by_name} · ${when(item.handled_at)}`}</div>}
        <Banner n={notice} />
        <div className="flex justify-end gap-2">
          <button type="button" className="mr-auto inline-flex items-center gap-1.5 h-10 px-3 text-sm font-semibold text-red-700 rounded-lg hover:bg-red-50 disabled:opacity-50" disabled={busy} onClick={() => void remove()}>
            <Trash2 className="w-4 h-4" /> Xóa
          </button>
          <button className={BTN.outline} onClick={onClose}>Hủy</button>
          <button className={BTN.primary} disabled={busy} onClick={() => void save()}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
        </div>
      </div>
    </div>
  );
};

const AllList: React.FC<{ items: FeedbackItem[]; loading: boolean; onChanged: () => void }> = ({ items, loading, onChanged }) => {
  const [filter, setFilter] = useState<FeedbackFilter>(DEFAULT_FEEDBACK_FILTER);
  const [open, setOpen] = useState<FeedbackItem | null>(null);
  const shown = useMemo(() => filterFeedback(items, filter), [items, filter]);
  const filtered = filter.kind !== '' || filter.status !== DEFAULT_FEEDBACK_FILTER.status || filter.q.trim() !== '';

  return (
    <div className="space-y-4">
      <FilterCard>
        <FilterField label="Loại">
          <select className={FIELD} value={filter.kind} onChange={(e) => setFilter({ ...filter, kind: e.target.value as FeedbackFilter['kind'] })}>
            <option value="">Tất cả</option>
            {FEEDBACK_KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
          </select>
        </FilterField>
        <FilterField label="Trạng thái">
          <select className={FIELD} value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value as FeedbackFilter['status'] })}>
            <option value="not_done">Chưa xong</option>
            <option value="">Tất cả</option>
            {FEEDBACK_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </FilterField>
        <FilterField label="Tìm" className="w-64">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-3" />
            <input className={`${FIELD} pl-8`} value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} placeholder="Tiêu đề, nội dung, người gửi" />
          </div>
        </FilterField>
        <FilterActions>
          <button className={BTN.outline} onClick={() => setFilter(DEFAULT_FEEDBACK_FILTER)} disabled={!filtered}>Xóa bộ lọc</button>
        </FilterActions>
      </FilterCard>
      {loading ? <div className="text-sm text-slate-500">Đang tải...</div> : !items.length ? (
        <EmptyState title="Chưa có phản hồi nào" hint="Khi TA gửi lỗi hoặc góp ý, danh sách sẽ hiện ở đây." />
      ) : !shown.length && !filtered ? (
        <EmptyState title="Không còn phản hồi nào cần xử lý" actions={[{ label: 'Xem cả phản hồi đã xong', onClick: () => setFilter({ ...filter, status: '' }) }]} />
      ) : !shown.length ? (
        <EmptyState kind="filtered" title="Không có phản hồi nào khớp bộ lọc" actions={[{ label: 'Xóa bộ lọc', onClick: () => setFilter(DEFAULT_FEEDBACK_FILTER) }]} />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200">
                {['Thời gian', 'Loại', 'Tiêu đề', 'Người gửi', 'Mức độ', 'Trạng thái'].map((h) => (
                  <th key={h} className="px-3 py-2 font-semibold text-xs text-[#56607F] text-left whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((it) => (
                <tr key={it.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 cursor-pointer" onClick={() => setOpen(it)}>
                  <td className="px-3 py-2 text-xs text-slate-500 whitespace-nowrap">{when(it.created_at)}</td>
                  <td className="px-3 py-2"><KindChip k={it.kind} /></td>
                  <td className="px-3 py-2 font-medium text-[#0F1A3D] max-w-md truncate">{it.title}</td>
                  <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{it.author || it.author_username}</td>
                  <td className="px-3 py-2 text-xs text-slate-500 whitespace-nowrap">{it.kind === 'bug' ? SEVERITY_LABELS[it.severity] : ''}</td>
                  <td className="px-3 py-2"><StatusChip s={it.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && <DetailModal item={open} onClose={() => setOpen(null)} onSaved={onChanged} />}
    </div>
  );
};

export const FeedbackView: React.FC<{ user: UserProfile }> = ({ user }) => {
  const isAdmin = user.role === 'admin';
  const [sub, setSub] = useState<Sub>('send');
  const [mine, setMine] = useState<FeedbackItem[]>([]);
  const [all, setAll] = useState<FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [m, a] = await Promise.all([feedbackService.listMine(), isAdmin ? feedbackService.listAll() : Promise.resolve(null)]);
      setMine(m);
      if (a) setAll(a.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được dữ liệu.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);
  useEffect(() => { void load(); }, [load]);

  const sum = useMemo(() => summarizeFeedback(isAdmin ? all : mine), [isAdmin, all, mine]);
  useHeroKpis(loading ? undefined : [
    { label: isAdmin ? 'Tổng phản hồi' : 'Đã gửi', value: sum.total },
    { label: 'Mới', value: sum.byStatus.new },
    { label: 'Đang xử lý', value: sum.byStatus.in_progress },
    { label: 'Đã xong', value: sum.byStatus.done },
  ]);

  return (
    <div className="space-y-4">
      <div data-tour="fb-tabs" className="flex flex-wrap border-b border-slate-200">
        <button className={subTab(sub === 'send')} onClick={() => setSub('send')}>Gửi phản hồi</button>
        <button className={subTab(sub === 'mine')} onClick={() => setSub('mine')}>{`Phản hồi của tôi (${mine.length})`}</button>
        {isAdmin && <button className={subTab(sub === 'all')} onClick={() => setSub('all')}>{`Tất cả phản hồi (${all.length})`}</button>}
      </div>
      {error && <Banner n={{ ok: false, text: error }} />}
      {sub === 'send' && <SendForm onSent={() => void load()} />}
      {sub === 'mine' && <MineList items={mine} loading={loading} onSend={() => setSub('send')} />}
      {sub === 'all' && isAdmin && <AllList items={all} loading={loading} onChanged={() => void load()} />}
    </div>
  );
};
