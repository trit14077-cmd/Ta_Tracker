// Task 37 (phần 4): Đơn ứng tuyển online trên điện thoại – 3 nhóm Mới / Đã nhận / Đã bỏ, link ứng tuyển để copy,
// "Nhận thành hồ sơ" mở màn Thêm nhanh điền sẵn, lưu xong đánh dấu đơn (application_convert) như bản máy tính.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Inbox, RefreshCw, RotateCcw } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { applicationsService, type ApplicationItem } from '../services/applicationsService.ts';
import { EmptyState } from '../components/EmptyState.tsx';
import { useLang } from '../i18n.tsx';
import { TopBar } from './MobileShell.tsx';
import { MobileQuickAdd } from './MobileQuickAdd.tsx';
import { timeAgo } from './noticesLogic.ts';

type Status = 'new' | 'done' | 'skipped';
const TABS: { key: Status; label: string }[] = [
  { key: 'new', label: 'Mới' },
  { key: 'done', label: 'Đã nhận' },
  { key: 'skipped', label: 'Đã bỏ' },
];

interface Props {
  user: UserProfile;
  onBack: () => void;
  onOpenAccount: () => void;
  onOpenCandidate: (id: number) => void;
  /** Số đơn mới đổi (nhận / bỏ) → thanh dưới và Thông báo tải lại. */
  onChanged: () => void;
}

const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export const MobileApplications: React.FC<Props> = ({ user, onBack, onOpenAccount, onOpenCandidate, onChanged }) => {
  const { t } = useLang();
  const [status, setStatus] = useState<Status>('new');
  const [items, setItems] = useState<ApplicationItem[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(0);
  const [msg, setMsg] = useState('');
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
  const [creating, setCreating] = useState<ApplicationItem | null>(null);

  const load = useCallback(async () => {
    setError('');
    setItems(null);
    try {
      const r = await applicationsService.listApplications(status);
      setItems(r.items);
      setCounts(r.counts);
    } catch (e) {
      setError(errMsg(e, t('Không tải được hồ sơ ứng tuyển.')));
      setItems([]);
    }
  }, [status, t]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    applicationsService.applicationLink('').then((r) => setLink(r.url), () => setLink(''));
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setMsg(t('Chưa copy được, bạn giữ ngón tay lên link để copy.'));
    }
  };

  const setAppStatus = async (a: ApplicationItem, s: 'new' | 'skipped') => {
    setBusyId(a.id);
    setMsg('');
    try {
      await applicationsService.setApplicationStatus(a, s);
      onChanged();
      await load();
    } catch (e) {
      setError(errMsg(e, t('Không cập nhật được.')));
    } finally {
      setBusyId(0);
    }
  };

  const afterCreated = async (id: number) => {
    const a = creating;
    setCreating(null);
    if (!a) return;
    try {
      const r = await applicationsService.convertApplication(a, id);
      setMsg(r.cv_attached ? `Đã tạo hồ sơ cho ${a.full_name}, đã gắn CV ứng viên gửi.` : `Đã tạo hồ sơ cho ${a.full_name}.`);
    } catch (e) {
      setMsg(`Đã tạo hồ sơ nhưng chưa đánh dấu được đơn: ${errMsg(e, 'lỗi')}`);
    }
    onChanged();
    load();
    onOpenCandidate(id);
  };

  // Giữ cùng một object khi màn vẽ lại, để màn Thêm nhanh không điền đè lên chữ đang sửa
  const fromApp = useMemo(() => (creating ? { ...creating, pic: creating.pic || user.pic_code || '' } : undefined), [creating, user.pic_code]);
  if (creating) {
    return (
      <MobileQuickAdd
        user={user}
        title="Nhận thành hồ sơ"
        sub={`Đơn của ${creating.full_name} · kiểm tra rồi lưu`}
        fromApp={fromApp}
        onBack={() => setCreating(null)}
        onOpenAccount={onOpenAccount}
        onOpenCandidate={onOpenCandidate}
        onCreated={afterCreated}
      />
    );
  }

  const newCount = counts.new || 0;
  return (
    <>
      <TopBar title="Đơn ứng tuyển online" sub="Đơn gửi qua link ứng tuyển" user={user} onOpenAccount={onOpenAccount} onBack={onBack} />
      <div className="flex flex-col gap-3 p-4">
        <div role="tablist" aria-label="Nhóm đơn" className="grid grid-cols-3 gap-1 rounded-xl bg-ice p-1">
          {TABS.map((x) => (
            <button
              key={x.key}
              type="button"
              role="tab"
              aria-selected={status === x.key}
              onClick={() => { setStatus(x.key); setMsg(''); }}
              className={`h-10 rounded-[10px] text-[13px] font-semibold ${status === x.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              {x.key === 'new' && newCount > 0 ? `Mới · ${newCount}` : x.label}
            </button>
          ))}
        </div>

        {link && (
          <div className="flex items-center gap-2 rounded-[14px] border border-line bg-white py-2 pl-3.5 pr-2">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-slate-600">{user.role === 'admin' ? 'Link ứng tuyển chung' : 'Link ứng tuyển của bạn'}</div>
              <div className="truncate text-[13px] font-medium text-brand" data-no-i18n>{link.replace(/^https?:\/\//, '')}</div>
            </div>
            <button type="button" onClick={copy} className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-line px-3 text-[13px] font-semibold">
              {copied ? <Check className="h-4 w-4 text-green-700" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Đã copy' : 'Copy'}
            </button>
          </div>
        )}

        {msg && <p role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-[13px] text-green-800">{msg}</p>}
        {error && (
          <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
            <span>{error}</span>
            <button type="button" onClick={load} className="flex h-11 shrink-0 items-center gap-1 px-2 font-semibold"><RefreshCw className="h-4 w-4" />Thử lại</button>
          </div>
        )}

        {!items ? (
          <div className="flex flex-col gap-2" aria-hidden="true">
            {[0, 1, 2].map((i) => <div key={i} className="h-[128px] animate-pulse rounded-[14px] bg-white" />)}
          </div>
        ) : items.length === 0 ? (
          !error && (
            <div className="rounded-[14px] border border-line bg-white">
              <EmptyState
                icon={Inbox}
                title={status === 'new' ? 'Chưa có đơn mới.' : status === 'done' ? 'Chưa nhận đơn nào thành hồ sơ.' : 'Chưa bỏ qua đơn nào.'}
                hint={status === 'new' ? 'Gửi link ứng tuyển ở trên cho ứng viên, đơn sẽ hiện ở đây.' : undefined}
              />
            </div>
          )
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((a) => (
              <AppCard key={a.id} a={a} busy={busyId === a.id} onTake={() => { setMsg(''); setCreating(a); }} onSkip={() => setAppStatus(a, 'skipped')} onRestore={() => setAppStatus(a, 'new')} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
};

const AppCard: React.FC<{ a: ApplicationItem; busy: boolean; onTake: () => void; onSkip: () => void; onRestore: () => void }> = ({ a, busy, onTake, onSkip, onRestore }) => {
  const want = [a.position, a.area].map((s) => (s || '').trim()).filter(Boolean).join(' · ');
  return (
    <li className="rounded-[14px] border border-line bg-white p-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-[15px] font-bold" data-no-i18n>{a.full_name}</span>
        <span className="shrink-0 text-xs text-slate-500">{timeAgo(a.created_at, new Date())}</span>
      </div>
      {want && (
        <p className="mt-1 text-[13px] text-slate-600">
          Muốn ứng tuyển: <span className="font-semibold text-slate-900" data-no-i18n>{want}</span>
        </p>
      )}
      {a.rehire && (
        <p className="mt-2 flex gap-1.5 rounded-lg bg-red-50 p-2 text-xs text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{`Có trong danh sách không nên tuyển lại: ${a.rehire}. Kiểm tra trước khi tạo hồ sơ.`}</span>
        </p>
      )}
      {/* Đã tạo hồ sơ thì SĐT luôn khớp chính hồ sơ đó, không báo trùng nữa. */}
      {a.dup && a.status !== 'done' && (
        <p className="mt-2 flex gap-1.5 rounded-lg bg-orange-50 p-2 text-xs text-orange-900">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{a.dup.codes.length ? `Trùng SĐT với ${a.dup.count} hồ sơ đã có: ${a.dup.codes.join(', ')}` : `Trùng SĐT với ${a.dup.count} hồ sơ đã có (của TA khác)`}</span>
        </p>
      )}
      {a.status === 'new' && (
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={onTake} disabled={busy} className="h-11 flex-1 rounded-xl bg-brand text-sm font-semibold text-white disabled:opacity-60">Nhận thành hồ sơ</button>
          <button type="button" onClick={onSkip} disabled={busy} className="h-11 rounded-xl border border-line px-4 text-sm font-semibold text-slate-700 disabled:opacity-60">Bỏ qua</button>
        </div>
      )}
      {a.status === 'done' && (
        <p className="mt-2 text-xs text-green-800">{a.candidate_code ? `Đã tạo hồ sơ ${a.candidate_code}` : 'Đã tạo hồ sơ'}</p>
      )}
      {a.status === 'skipped' && (
        <button type="button" onClick={onRestore} disabled={busy} className="mt-2 flex h-11 items-center gap-1.5 text-sm font-semibold text-brand disabled:opacity-60">
          <RotateCcw className="h-4 w-4" />Đưa lại vào Mới
        </button>
      )}
    </li>
  );
};
