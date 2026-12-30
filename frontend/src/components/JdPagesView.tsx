import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ExternalLink, FileUp, ImageUp, Link2, Pencil, Plus, Trash2 } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import type { DropdownDataResponse } from '../services/candidateService.ts';
import { extractCvText } from '../services/briefAiService.ts';
import { imageToDataUrl, jdPageService } from '../services/jdPageService.ts';
import { EMPTY_JD, JD_MAX, matchPosition, parseJd, type JdContent, type JdRow, type JdStatus } from '../../../shared/jdPage.ts';
import { AREA, Banner, Button, CARD, FIELD, ICON_BTN, ICON_BTN_DANGER, LABEL, Loading, TH } from './ui.tsx';
import { confirmDialog, toast } from './overlay.tsx';
import { JdLanding } from './JdLanding.tsx';

const STATUS: Record<JdStatus, { label: string; tone: string }> = {
  draft: { label: 'Bản nháp', tone: 'bg-slate-100 text-slate-700' },
  published: { label: 'Đang đăng', tone: 'bg-emerald-50 text-emerald-800' },
  removed: { label: 'Admin đã gỡ', tone: 'bg-red-50 text-red-800' },
};
const StatusTag: React.FC<{ status: JdStatus }> = ({ status }) => (
  <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS[status].tone}`}>{STATUS[status].label}</span>
);
const errText = (e: unknown) => (e instanceof Error ? e.message : 'Có lỗi, vui lòng thử lại.');
const fmt = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Hỏi lại trước khi đăng, nêu rõ mức lương sẽ hiện vì đây là chỗ dễ lộ nhất. */
const confirmPublish = (page: Pick<JdContent, 'title' | 'pay'>) =>
  confirmDialog(`Ai có link đều xem được trang này.\n\nMức lương hiện trên trang: ${page.pay || 'không hiện'}.\n\nHãy chắc chắn nội dung không có thông tin nội bộ.`,
    { title: 'Đăng trang tuyển dụng', confirmLabel: 'Đăng' });

export const JdPagesView: React.FC<{ user: UserProfile; dropdowns: DropdownDataResponse }> = ({ user, dropdowns }) => {
  const positions = useMemo(() => (dropdowns.lists.position || []).filter((o) => o.active).map((o) => o.value), [dropdowns]);
  const isAdmin = user.role === 'admin';
  const [rows, setRows] = useState<JdRow[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(0);
  const [editing, setEditing] = useState<{ row: JdRow | null; page: JdContent } | null>(null);

  const load = useCallback(() => jdPageService.list().then((r) => { setRows(r); setError(''); }, (e) => setError(errText(e))), []);
  useEffect(() => { void load(); }, [load]);

  const act = async (id: number, fn: () => Promise<unknown>, done = '') => {
    setBusy(id);
    setError('');
    try {
      await fn();
      if (done) toast(done);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(0);
    }
  };
  const change = (r: JdRow, status: JdStatus, done: string) => act(r.id, async () => { await jdPageService.setStatus(r.id, status); await load(); }, done);
  const open = (r: JdRow) => act(r.id, async () => { const page = await jdPageService.get(r.id); setEditing({ row: r, page }); });
  const publish = (r: JdRow) => act(r.id, async () => {
    const page = await jdPageService.get(r.id);
    if (!(await confirmPublish(page))) return;
    await jdPageService.setStatus(r.id, 'published');
    toast('Đã đăng trang.');
    await load();
  });
  const copy = (r: JdRow) => act(r.id, async () => {
    const url = await jdPageService.link(r);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      throw new Error(`Trình duyệt không cho sao chép. Link: ${url}`);
    }
    toast('Đã sao chép link gửi ứng viên.');
  });
  const preview = (r: JdRow) => {
    const tab = window.open('', '_blank'); // mở ngay lúc bấm, nếu chờ lấy link xong trình duyệt sẽ chặn
    void act(r.id, async () => {
      try {
        const url = await jdPageService.link(r);
        if (tab) { tab.opener = null; tab.location.href = url; }
      } catch (e) {
        tab?.close();
        throw e;
      }
    });
  };

  if (editing) return (
    <JdEditor row={editing.row} initial={editing.page} positions={positions}
      onClose={() => { setEditing(null); void load(); }} />
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">Upload JD để tạo trang cho ứng viên đọc và nộp hồ sơ. Đơn về TA có mã trên link, xem ở Ứng tuyển online.</p>
        <Button variant="primary" onClick={() => setEditing({ row: null, page: EMPTY_JD })}><Plus className="h-4 w-4" aria-hidden />Tạo trang</Button>
      </div>
      {error && <Banner tone="error" onClose={() => setError('')}>{error}</Banner>}
      {!rows ? (!error && <Loading />) : rows.length === 0 ? (
        <div className={`${CARD} px-6 py-12 text-center`}>
          <p className="font-semibold">Chưa có trang tuyển dụng nào</p>
          <p className="mt-1 text-sm text-muted">Bấm Tạo trang rồi upload file JD (Word hoặc PDF).</p>
        </div>
      ) : (
        <div className={`${CARD} overflow-x-auto`}>
          <table className="w-full min-w-[760px] text-sm">
            <thead><tr>
              <th className={TH}>Trang</th><th className={TH}>Người tạo</th><th className={TH}>Trạng thái</th><th className={TH}>Cập nhật</th><th className={TH}>Thao tác</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line align-top">
                  <td className="px-3 py-3">
                    <p className="font-semibold" data-no-i18n>{r.title}</p>
                    <p className="text-xs text-muted" data-no-i18n>{[r.position, r.place].filter(Boolean).join(' · ')}</p>
                    {!r.position_ok && <p className="text-xs text-amber-800">Vị trí không có trong Drop-list, ứng viên phải tự chọn vị trí.</p>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3" data-no-i18n>{r.pic || 'Admin'}</td>
                  <td className="px-3 py-3"><StatusTag status={r.status} /></td>
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums">{fmt(r.updated_at)}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {r.status === 'published' && (
                        <>
                          <Button size="sm" variant="primary" disabled={busy === r.id} onClick={() => void copy(r)}><Link2 className="h-4 w-4" aria-hidden />Sao chép link</Button>
                          <button type="button" className={ICON_BTN} aria-label="Mở trang" title="Mở trang" onClick={() => preview(r)}><ExternalLink className="h-4 w-4" /></button>
                        </>
                      )}
                      {r.can_edit && (
                        <>
                          {(r.status === 'draft' || (isAdmin && r.status === 'removed')) && (
                            <Button size="sm" variant="primary" disabled={busy === r.id} onClick={() => void publish(r)}>{r.status === 'removed' ? 'Mở lại' : 'Đăng'}</Button>
                          )}
                          {r.status === 'published' && (!isAdmin || !r.pic) && (
                            <Button size="sm" disabled={busy === r.id} onClick={() => void change(r, 'draft', 'Đã ngừng đăng.')}>Ngừng đăng</Button>
                          )}
                          {isAdmin && r.pic && r.status === 'published' && (
                            <Button size="sm" variant="dangerOutline" disabled={busy === r.id} onClick={async () => {
                              if (await confirmDialog('Gỡ trang này? Ứng viên sẽ không xem được nữa và TA không tự đăng lại được.', { title: 'Gỡ trang tuyển dụng', confirmLabel: 'Gỡ trang' })) void change(r, 'removed', 'Đã gỡ trang.');
                            }}>Gỡ</Button>
                          )}
                          <button type="button" className={ICON_BTN} disabled={busy === r.id} aria-label="Sửa trang" title="Sửa trang" onClick={() => void open(r)}><Pencil className="h-4 w-4" /></button>
                          {r.status === 'draft' && (
                            <button type="button" className={ICON_BTN_DANGER} disabled={busy === r.id} aria-label="Xóa bản nháp" title="Xóa bản nháp" onClick={async () => {
                              if (await confirmDialog('Xóa bản nháp này? Không thể khôi phục.')) void act(r.id, async () => { await jdPageService.remove(r.id); await load(); }, 'Đã xóa bản nháp.');
                            }}><Trash2 className="h-4 w-4" /></button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const SECTION_FIELDS = [['descr', 'Mô tả công việc *'], ['req', 'Yêu cầu'], ['ben', 'Quyền lợi']] as const;
const IMAGE_FIELDS = [['cover', 'Ảnh bìa'], ['photo', 'Ảnh công ty']] as const;
const pick = (p: JdContent): JdContent => ({ title: p.title, position: p.position, place: p.place, pay: p.pay, descr: p.descr, req: p.req, ben: p.ben, cover: p.cover, photo: p.photo });

const JdEditor: React.FC<{ row: JdRow | null; initial: JdContent; positions: string[]; onClose: () => void }> = ({ row, initial, positions, onClose }) => {
  const [id, setId] = useState<number | null>(row?.id ?? null);
  const [page, setPage] = useState<JdContent>(() => pick(initial));
  const [saved, setSaved] = useState<JdContent>(page);
  const [msg, setMsg] = useState<{ tone: 'error' | 'warning' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState<'' | 'read' | 'save' | 'publish'>('');
  const fileRef = useRef<HTMLInputElement>(null);
  const status = row?.status ?? 'draft';
  const dirty = JSON.stringify(page) !== JSON.stringify(saved);
  const set = (patch: Partial<JdContent>) => setPage((p) => ({ ...p, ...patch }));

  // Đóng hoặc tải lại trình duyệt khi chưa lưu
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const readJd = async (file: File | undefined) => {
    if (!file) return;
    if ((page.descr || page.req || page.ben) && !(await confirmDialog('Đọc file mới sẽ thay nội dung đang có. Ảnh vẫn giữ nguyên.', { confirmLabel: 'Đọc file' }))) return;
    setBusy('read');
    setMsg(null);
    try {
      const r = await extractCvText(file, file.name);
      if (!r.ok) {
        setMsg({ tone: 'error', text: r.reason === 'scan' ? 'File này là ảnh chụp nên không đọc được chữ. Hãy dùng file Word hoặc PDF có chữ.' : 'Không đọc được file này. Hãy lưu JD thành .docx hoặc PDF rồi thử lại.' });
        return;
      }
      const jd = parseJd(r.text);
      const position = matchPosition(jd.title, positions);
      set({ ...jd, position });
      const missing = [!jd.title && 'tiêu đề', !position && 'vị trí', !jd.place && 'địa điểm', !jd.descr && 'mô tả công việc', !jd.req && 'yêu cầu', !jd.ben && 'quyền lợi'].filter(Boolean);
      setMsg(missing.length
        ? { tone: 'warning', text: `Đã đọc file. Chưa tìm thấy: ${missing.join(', ')}. Hãy điền thêm.` }
        : { tone: 'success', text: 'Đã đọc đủ các mục. Hãy kiểm lại nội dung trước khi đăng.' });
    } finally {
      setBusy('');
    }
  };

  const readImage = async (key: 'cover' | 'photo', file: File | undefined) => {
    if (!file) return;
    try {
      set({ [key]: await imageToDataUrl(file) });
    } catch (e) {
      setMsg({ tone: 'error', text: errText(e) });
    }
  };

  const save = async (publish: boolean) => {
    if (publish && !(await confirmPublish(page))) return;
    setBusy(publish ? 'publish' : 'save');
    setMsg(null);
    try {
      const newId = await jdPageService.save(id, page);
      setId(newId);
      setSaved(page);
      if (publish) await jdPageService.setStatus(newId, 'published');
      toast(publish ? 'Đã đăng trang.' : 'Đã lưu.');
      if (publish) onClose();
    } catch (e) {
      setMsg({ tone: 'error', text: errText(e) });
    } finally {
      setBusy('');
    }
  };
  const close = async () => { if (!dirty || (await confirmDialog('Có thay đổi chưa lưu. Bỏ các thay đổi này?'))) onClose(); };
  const ready = Boolean(page.title.trim() && page.descr.trim() && positions.includes(page.position));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={() => void close()}><ArrowLeft className="h-4 w-4" aria-hidden />Danh sách</Button>
          <StatusTag status={status} />
        </div>
        <div className="flex gap-2">
          <Button variant={status === 'draft' ? 'outline' : 'primary'} loading={busy === 'save'} disabled={Boolean(busy) || !dirty || !page.title.trim()} onClick={() => void save(false)}>{status === 'draft' ? 'Lưu nháp' : 'Lưu thay đổi'}</Button>
          {status === 'draft' && <Button variant="primary" loading={busy === 'publish'} disabled={Boolean(busy) || !ready} onClick={() => void save(true)}>Đăng</Button>}
        </div>
      </div>
      {msg && <Banner tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Banner>}
      <div className="grid items-start gap-5 xl:grid-cols-[400px_minmax(0,1fr)]">
        <div className={`${CARD} space-y-4 p-4`}>
          <div>
            <input ref={fileRef} type="file" accept=".docx,.pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void readJd(f); }} />
            <Button className="w-full" loading={busy === 'read'} disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}><FileUp className="h-4 w-4" aria-hidden />Upload JD (Word, PDF)</Button>
            <p className="mt-1.5 text-xs text-muted">File chỉ được đọc trên máy bạn, không gửi lên máy chủ.</p>
          </div>
          <label className="block"><span className={LABEL}>Tiêu đề trang *</span>
            <input className={`${FIELD} w-full`} maxLength={JD_MAX.title} value={page.title} onChange={(e) => set({ title: e.target.value })} /></label>
          <label className="block"><span className={LABEL}>Vị trí trong Drop-list *</span>
            <select className={`${FIELD} w-full`} value={page.position} onChange={(e) => set({ position: e.target.value })}>
              <option value="">Chọn vị trí</option>
              {page.position && !positions.includes(page.position) && <option value={page.position}>{page.position} (chưa có trong Drop-list)</option>}
              {positions.map((p) => <option key={p} value={p} data-no-i18n>{p}</option>)}
            </select>
            <span className="mt-1 block text-xs text-muted">Đơn của ứng viên sẽ ghi vị trí này.</span></label>
          <label className="block"><span className={LABEL}>Địa điểm</span>
            <input className={`${FIELD} w-full`} maxLength={JD_MAX.place} value={page.place} onChange={(e) => set({ place: e.target.value })} /></label>
          <label className="block"><span className={LABEL}>Mức lương (để trống thì không hiện)</span>
            <input className={`${FIELD} w-full`} maxLength={JD_MAX.pay} value={page.pay} onChange={(e) => set({ pay: e.target.value })} /></label>
          {SECTION_FIELDS.map(([key, label]) => (
            <label key={key} className="block"><span className={LABEL}>{label}</span>
              <textarea className={`${AREA} w-full`} rows={6} maxLength={JD_MAX.section} placeholder="Mỗi dòng một ý" value={page[key]} onChange={(e) => set({ [key]: e.target.value })} /></label>
          ))}
          {IMAGE_FIELDS.map(([key, label]) => (
            <div key={key}>
              <span className={LABEL}>{label}</span>
              <div className="flex flex-wrap items-center gap-2">
                <label className="relative">
                  <input type="file" accept="image/*" className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label={label} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void readImage(key, f); }} />
                  <span className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line-strong bg-white px-3 text-sm font-semibold text-brand peer-hover:bg-tint peer-focus-visible:ring-2 peer-focus-visible:ring-steel"><ImageUp className="h-4 w-4" aria-hidden />Đổi ảnh</span>
                </label>
                {page[key] ? <Button size="sm" variant="ghost" onClick={() => set({ [key]: '' })}>Dùng ảnh có sẵn</Button> : <span className="text-xs text-muted">Đang dùng ảnh có sẵn</span>}
              </div>
            </div>
          ))}
        </div>
        <section aria-label="Xem trước" className={`${CARD} overflow-hidden`}>
          <p className="border-b border-line px-4 py-2 text-xs font-semibold text-muted">Xem trước</p>
          <div data-no-i18n>
            <JdLanding page={page} preview form={<div className="rounded-2xl border border-line-strong bg-ice px-5 py-10 text-center text-sm text-muted">Form ứng tuyển hiện ở đây</div>} />
          </div>
        </section>
      </div>
    </div>
  );
};
