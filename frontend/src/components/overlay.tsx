// Cửa sổ, ngăn kéo, hộp xác nhận và thông báo dùng chung cho cả app.
// - <Modal> / <Drawer>: nền mờ, tiêu đề, nút đóng, phím Esc, giữ focus bên trong, trả focus khi đóng.
// - confirmDialog / promptDialog / alertDialog / toast: gọi được ở bất cứ đâu, thay window.confirm / prompt / alert.
//   Cần <OverlayHost /> nằm trong LangProvider (main.tsx) để câu chữ được dịch như phần còn lại của trang.
import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, Info, X, XCircle } from 'lucide-react';
import { BTN, FIELD, ICON_BTN } from './ui.tsx';

/* ---------- hành vi chung của mọi lớp phủ ---------- */
const stack: symbol[] = [];
const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';

/** Esc chỉ đóng lớp trên cùng; Tab đi vòng trong lớp; đóng xong trả focus về chỗ cũ; khóa cuộn trang nền. */
function useOverlay(panel: React.RefObject<HTMLDivElement | null>, onEscape?: () => void): number {
  const [level] = useState(() => stack.length);
  const esc = useRef(onEscape);
  useEffect(() => { esc.current = onEscape; });
  useEffect(() => {
    const me = Symbol('overlay');
    stack.push(me);
    const before = document.activeElement as HTMLElement | null;
    if (panel.current && !panel.current.contains(document.activeElement)) panel.current.focus({ preventScroll: true });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== me || !panel.current) return;
      if (e.key === 'Escape') {
        // Danh sách xổ trong cửa sổ đang mở thì Esc dành cho danh sách đó.
        const open = (e.target as HTMLElement | null)?.closest?.('[aria-expanded="true"], [data-esc-local]');
        if (!e.defaultPrevented && !open) esc.current?.();
        return;
      }
      if (e.key !== 'Tab') return;
      const list = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!list.length) { e.preventDefault(); return; }
      const at = document.activeElement as HTMLElement;
      const inside = panel.current.contains(at) && at !== panel.current;
      if (e.shiftKey && (!inside || at === list[0])) { e.preventDefault(); list[list.length - 1].focus(); }
      else if (!e.shiftKey && (!inside || at === list[list.length - 1])) { e.preventDefault(); list[0].focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(me), 1);
      document.body.style.overflow = overflow;
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [panel]);
  return level;
}

const SIZE = { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl', xl: 'sm:max-w-5xl', '2xl': 'sm:max-w-6xl', full: 'sm:max-w-[1400px]' } as const;

interface OverlayProps {
  onClose: () => void;
  /** Có title thì cửa sổ tự vẽ tiêu đề + nút đóng. Không có thì nội dung tự lo phần đầu (truyền label để trình đọc màn hình biết tên). */
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  label?: string;
  /** Nút đặt cạnh nút đóng. */
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  /** false: bấm ra ngoài hoặc Esc không đóng (form dễ mất dữ liệu, đang lưu). */
  dismissable?: boolean;
  /** false: nội dung tự chia phần cuộn và chân cố định (flex cột). Mặc định cả nội dung cuộn chung. */
  scroll?: boolean;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

const OverlayHead: React.FC<Pick<OverlayProps, 'title' | 'subtitle' | 'actions' | 'onClose'> & { id: string }> = ({ id, title, subtitle, actions, onClose }) => (
  <div className="flex shrink-0 items-start gap-3 border-b border-line px-5 py-3.5">
    <div className="min-w-0 flex-1">
      <h2 id={id} className="text-base font-bold text-ink">{title}</h2>
      {subtitle && <div className="mt-0.5 text-xs text-muted">{subtitle}</div>}
    </div>
    {actions}
    <button type="button" onClick={onClose} aria-label="Đóng" title="Đóng" className={`${ICON_BTN} -mr-1.5`}><X className="h-4 w-4" /></button>
  </div>
);

export const Modal: React.FC<OverlayProps & { size?: keyof typeof SIZE; align?: 'center' | 'top' }> = ({
  onClose, title, subtitle, label, actions, footer, dismissable = true, className = '', bodyClassName = 'p-5', size = 'md', align = 'center', scroll = true, children,
}) => {
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const level = useOverlay(panel, dismissable ? onClose : undefined);
  const down = useRef(false);
  return (
    <div
      style={{ zIndex: 50 + level * 10 }}
      className={`app-ui ui-fade fixed inset-0 flex items-end justify-center bg-charcoal/55 sm:p-4 ${align === 'top' ? 'sm:items-start sm:pt-[6vh]' : 'sm:items-center'}`}
      // Chỉ đóng khi cả nhấn và thả chuột đều ở ngoài: bôi đen chữ trong ô rồi thả ra ngoài thì không mất form.
      onMouseDown={(e) => { down.current = e.target === e.currentTarget; }}
      onClick={(e) => { e.stopPropagation(); if (dismissable && down.current && e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title ? undefined : label}
        aria-labelledby={title ? id : undefined}
        tabIndex={-1}
        className={`ui-rise flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white text-ink shadow-xl outline-none sm:rounded-2xl ${SIZE[size]} ${className}`}
      >
        {title && <OverlayHead id={id} title={title} subtitle={subtitle} actions={actions} onClose={onClose} />}
        <div className={`min-h-0 flex-1 ${scroll ? 'overflow-y-auto' : 'flex flex-col overflow-hidden'} ${title && scroll ? bodyClassName : ''}`}>{children}</div>
        {footer && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-ice/60 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
};

/** Ngăn kéo bên phải: xem nhanh / sửa nhanh mà vẫn thấy danh sách phía sau. Điện thoại: phủ hết bề ngang. */
export const Drawer: React.FC<OverlayProps & { width?: string }> = ({
  onClose, title, subtitle, label, actions, footer, dismissable = true, className = '', bodyClassName = 'p-5', width = 'sm:max-w-lg', children,
}) => {
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const level = useOverlay(panel, dismissable ? onClose : undefined);
  return (
    <div style={{ zIndex: 50 + level * 10 }} className="app-ui ui-fade fixed inset-0 flex justify-end bg-charcoal/45" onMouseDown={(e) => { if (dismissable && e.target === e.currentTarget) onClose(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title ? undefined : label} aria-labelledby={title ? id : undefined} tabIndex={-1}
        className={`ui-slide flex h-full w-full flex-col bg-white text-ink shadow-xl outline-none ${width} ${className}`}>
        {title && <OverlayHead id={id} title={title} subtitle={subtitle} actions={actions} onClose={onClose} />}
        <div className={`min-h-0 flex-1 overflow-y-auto ${title ? bodyClassName : ''}`}>{children}</div>
        {footer && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-ice/60 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
};

/* ---------- hộp xác nhận / nhập nhanh / báo lỗi ---------- */
interface DialogOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}
interface PromptOptions extends DialogOptions {
  /** password: ẩn chữ đang gõ; multiline: ô nhiều dòng (lý do, ghi chú). */
  type?: 'text' | 'password' | 'multiline';
}
interface DialogRequest {
  id: number;
  kind: 'confirm' | 'prompt' | 'alert';
  message: string;
  initial: string;
  options: PromptOptions;
  resolve: (v: string | null) => void;
}
export type ToastTone = 'success' | 'error' | 'info' | 'warning';
interface ToastItem { id: number; message: string; tone: ToastTone }

let seq = 0;
let pushDialog: ((r: DialogRequest) => void) | null = null;
let pushToast: ((t: ToastItem) => void) | null = null;

const ask = (kind: DialogRequest['kind'], message: string, initial: string, options: PromptOptions): Promise<string | null> =>
  new Promise((resolve) => {
    // Trang không gắn OverlayHost (hoặc chưa kịp gắn): dùng hộp của trình duyệt để không bao giờ mất bước xác nhận.
    if (!pushDialog) {
      if (kind === 'alert') { window.alert(message); resolve(''); }
      else if (kind === 'confirm') resolve(window.confirm(message) ? '' : null);
      else resolve(window.prompt(message, initial));
      return;
    }
    pushDialog({ id: ++seq, kind, message, initial, options, resolve });
  });

/** true khi người dùng đồng ý. Câu bắt đầu bằng "Xóa" tự hiện nút đỏ. */
export const confirmDialog = async (message: string, options: DialogOptions = {}): Promise<boolean> => (await ask('confirm', message, '', options)) !== null;
/** Chữ đã nhập, hoặc null khi bấm Hủy (giống window.prompt). */
export const promptDialog = (message: string, initial = '', options: PromptOptions = {}): Promise<string | null> => ask('prompt', message, initial, options);
export const alertDialog = async (message: string, options: DialogOptions = {}): Promise<void> => { await ask('alert', message, '', options); };
/** Báo kết quả ngắn ở góc màn hình, tự ẩn. Lỗi cần đọc kỹ thì dùng alertDialog hoặc Banner tại chỗ. */
export const toast = (message: string, tone: ToastTone = 'success'): void => { pushToast?.({ id: ++seq, message, tone }); };

const UNSAVED = /chưa lưu|unsaved/i;
const DELETE = /^(xóa|gỡ|delete|remove)\b/i;

const DialogBox: React.FC<{ req: DialogRequest; done: (v: string | null) => void }> = ({ req, done }) => {
  const { kind, message, options } = req;
  const [value, setValue] = useState(req.initial);
  const unsaved = kind === 'confirm' && UNSAVED.test(message);
  const danger = options.danger ?? (kind === 'confirm' && DELETE.test(message.trim()));
  const title = options.title ?? (kind === 'alert' ? 'Có lỗi' : kind === 'prompt' ? 'Nhập thông tin' : unsaved ? 'Thay đổi chưa lưu' : danger ? 'Xác nhận xóa' : 'Xác nhận');
  const ok = options.confirmLabel ?? (kind === 'alert' ? 'Đã hiểu' : kind === 'prompt' ? 'Xác nhận' : unsaved ? 'Bỏ thay đổi' : danger ? 'Xóa' : 'Đồng ý');
  const cancel = options.cancelLabel ?? (unsaved ? 'Ở lại' : 'Hủy');
  const Icon = kind === 'alert' ? XCircle : danger || unsaved ? AlertTriangle : HelpCircle;
  const tone = kind === 'alert' || danger ? 'bg-red-50 text-red-700' : unsaved ? 'bg-amber-50 text-amber-700' : 'bg-tint text-brand';
  const submit = () => done(kind === 'prompt' ? value : '');
  return (
    <Modal onClose={() => done(kind === 'alert' ? '' : null)} label={title} size="sm">
      <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); submit(); }}>
        <div className="flex gap-3.5 p-5">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tone}`}><Icon className="h-[18px] w-[18px]" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-ink">{title}</h2>
            <p className="mt-1 whitespace-pre-line break-words text-sm text-ink-soft">{message}</p>
            {kind === 'prompt' && (options.type === 'multiline'
              ? <textarea autoFocus rows={3} value={value} onChange={(e) => setValue(e.target.value)} aria-label={title} className={`${FIELD} mt-3 !h-auto py-2`} />
              : <input autoFocus type={options.type ?? 'text'} autoComplete={options.type === 'password' ? 'new-password' : 'off'} value={value} onChange={(e) => setValue(e.target.value)} aria-label={title} className={`${FIELD} mt-3`} />)}
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-line bg-ice/60 px-5 py-3">
          {kind !== 'alert' && <button type="button" onClick={() => done(null)} className={BTN.outline}>{cancel}</button>}
          <button type="submit" autoFocus={kind !== 'prompt'} className={danger ? BTN.danger : BTN.primary}>{ok}</button>
        </div>
      </form>
    </Modal>
  );
};

const TOAST: Record<ToastTone, { icon: React.FC<{ className?: string }>; cls: string }> = {
  success: { icon: CheckCircle2, cls: 'text-emerald-700' },
  error: { icon: XCircle, cls: 'text-red-700' },
  warning: { icon: AlertTriangle, cls: 'text-amber-700' },
  info: { icon: Info, cls: 'text-brand' },
};

const ToastRow: React.FC<{ item: ToastItem; onDone: () => void }> = ({ item, onDone }) => {
  const [hold, setHold] = useState(false);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    if (hold) return undefined;
    const t = window.setTimeout(() => done.current(), item.tone === 'error' ? 8000 : 4000);
    return () => window.clearTimeout(t);
  }, [hold, item.tone]);
  const { icon: Icon, cls } = TOAST[item.tone];
  return (
    <div role={item.tone === 'error' ? 'alert' : 'status'} onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}
      className="ui-rise pointer-events-auto flex w-full items-start gap-2.5 rounded-xl border border-line bg-white p-3 shadow-lg sm:w-[360px]">
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cls}`} />
      <p className="min-w-0 flex-1 whitespace-pre-line break-words text-sm text-ink">{item.message}</p>
      <button type="button" onClick={onDone} aria-label="Đóng" className="shrink-0 rounded-sm p-0.5 text-muted hover:text-ink"><X className="h-3.5 w-3.5" /></button>
    </div>
  );
};

/** Gắn một lần ở main.tsx. */
export const OverlayHost: React.FC = () => {
  const [dialogs, setDialogs] = useState<DialogRequest[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  useEffect(() => {
    pushDialog = (r) => setDialogs((l) => [...l, r]);
    pushToast = (t) => setToasts((l) => [...l.slice(-3), t]);
    return () => { pushDialog = null; pushToast = null; };
  }, []);
  const top = dialogs[0];
  return (
    <>
      {top && <DialogBox key={top.id} req={top} done={(v) => { setDialogs((l) => l.filter((d) => d.id !== top.id)); top.resolve(v); }} />}
      <div className="app-ui pointer-events-none fixed inset-x-3 bottom-3 z-[200] flex flex-col items-end gap-2 sm:left-auto sm:right-5 sm:bottom-5">
        {toasts.map((t) => <ToastRow key={t.id} item={t} onDone={() => setToasts((l) => l.filter((x) => x.id !== t.id))} />)}
      </div>
    </>
  );
};
