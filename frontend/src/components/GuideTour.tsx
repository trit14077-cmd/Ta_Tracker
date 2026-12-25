// Hướng dẫn tương tác: chỉ vào phần tử thật trên màn hình (đánh dấu bằng data-tour) và giải thích từng bước.
// Không chặn thao tác: lớp làm nổi và thẻ chú thích không nhận chuột (trừ chính thẻ), người dùng vẫn bấm, gõ như bình thường.
// Không thấy phần tử (chưa mở đúng màn hình) thì thẻ hiện gợi ý "bạn cần mở gì" ở góc màn hình, không báo lỗi.
// Cấu hình từng tour nằm ở guide/tours.vi.json.
import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { BTN } from './ui.tsx';
import { finishTour, getProgress, setTourStep } from '../guide/progress.ts';
import { tourById, type TourStep } from '../guide/content.ts';

type TourApi = {
  activeId: string | null;
  /** Bắt đầu hướng dẫn; mặc định tiếp tục từ bước đã dừng, fromStart = làm lại từ đầu. */
  start: (id: string, fromStart?: boolean) => void;
  stop: () => void;
};

const TourContext = createContext<TourApi>({ activeId: null, start: () => {}, stop: () => {} });
export const useTour = (): TourApi => useContext(TourContext);

const CARD_W = 320;
const GAP = 12;

const selectorOf = (target: string) => `[data-tour="${target}"]`;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

type Rect = { top: number; left: number; width: number; height: number };

export const GuideTourProvider: React.FC<{
  /** Khóa lưu tiến độ (tên đăng nhập). */
  userKey: string;
  activeTab: string;
  onOpenTab: (tab: string) => void;
  children: React.ReactNode;
}> = ({ userKey, activeTab, onOpenTab, children }) => {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const tour = activeId ? tourById(activeId) : undefined;
  const step = tour?.steps[index];

  const start = useCallback(
    (id: string, fromStart = false) => {
      const t = tourById(id);
      if (!t) return;
      const saved = getProgress(userKey).tours[id];
      const resume = !fromStart && saved && !saved.done && saved.step > 0 && saved.step < t.steps.length ? saved.step : 0;
      setIndex(resume);
      setActiveId(id);
    },
    [userKey],
  );
  const stop = useCallback(() => setActiveId(null), []);

  // Nhớ bước đang dừng để lần sau tiếp tục.
  useEffect(() => {
    if (activeId) setTourStep(userKey, activeId, index);
  }, [activeId, index, userKey]);

  // Vào bước có yêu cầu mở tab thì mở (chỉ khi đang ở tab khác).
  const tabRef = useRef(activeTab);
  tabRef.current = activeTab;
  useEffect(() => {
    const want = step?.tab ?? (index === 0 ? tour?.tab : undefined);
    if (want && want !== tabRef.current) onOpenTab(want);
    // Chỉ chạy khi đổi bước: onOpenTab do App tạo lại mỗi lần vẽ, không đưa vào phụ thuộc.
  }, [activeId, index]);

  const next = useCallback(() => {
    if (!tour) return;
    if (index >= tour.steps.length - 1) {
      finishTour(userKey, tour.id);
      setActiveId(null);
    } else setIndex((i) => i + 1);
  }, [tour, index, userKey]);
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  useEffect(() => {
    if (!activeId) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setActiveId(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeId]);

  const api = useMemo<TourApi>(() => ({ activeId, start, stop }), [activeId, start, stop]);

  return (
    <TourContext.Provider value={api}>
      {children}
      {tour && step && <TourOverlay key={`${tour.id}:${index}`} total={tour.steps.length} index={index} step={step} title={tour.title} onNext={next} onBack={back} onClose={stop} />}
    </TourContext.Provider>
  );
};

const TourOverlay: React.FC<{
  title: string;
  index: number;
  total: number;
  step: TourStep;
  onNext: () => void;
  onBack: () => void;
  onClose: () => void;
}> = ({ title, index, total, step, onNext, onBack, onClose }) => {
  const [rect, setRect] = useState<Rect | null>(null);
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const targetRef = useRef<HTMLElement | null>(null);
  const scrolledFor = useRef<HTMLElement | null>(null);
  const isLast = index === total - 1;

  // Tìm phần tử, theo dõi vị trí khi màn hình đổi (cuộn, đổi cỡ, nội dung hiện ra sau).
  useLayoutEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      setVp((v) => (v.w === window.innerWidth && v.h === window.innerHeight ? v : { w: window.innerWidth, h: window.innerHeight }));
      const el = document.querySelector<HTMLElement>(selectorOf(step.target));
      const r = el?.getBoundingClientRect();
      if (!el || !r || r.width === 0 || r.height === 0) {
        targetRef.current = null;
        setRect((prev) => (prev ? null : prev));
        return;
      }
      targetRef.current = el;
      if (scrolledFor.current !== el) {
        scrolledFor.current = el;
        el.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
      }
      setRect((prev) =>
        prev && prev.top === r.top && prev.left === r.left && prev.width === r.width && prev.height === r.height
          ? prev
          : { top: r.top, left: r.left, width: r.width, height: r.height },
      );
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      mo.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
    };
  }, [step.target]);

  // Bước "bấm thật": người dùng bấm vào phần tử đang chỉ thì tự sang bước sau.
  const found = rect !== null;
  useEffect(() => {
    const el = targetRef.current;
    if (!found || !el || step.advance !== 'click') return;
    let t = 0;
    const onClick = () => {
      t = window.setTimeout(onNext, 200);
    };
    el.addEventListener('click', onClick);
    return () => {
      el.removeEventListener('click', onClick);
      window.clearTimeout(t);
    };
  }, [found, step.advance, onNext]);

  const small = vp.w < 640;
  const cardW = Math.min(CARD_W, vp.w - 24);
  let cardStyle: React.CSSProperties;
  if (small || !rect) {
    cardStyle = small ? { left: 12, right: 12, bottom: 12 } : { right: 16, bottom: 16, width: cardW };
  } else {
    const below = step.place !== 'top' && rect.top + rect.height + GAP + 190 < vp.h;
    const left = Math.min(Math.max(12, rect.left), vp.w - cardW - 12);
    cardStyle = below ? { left, top: rect.top + rect.height + GAP, width: cardW } : { left, bottom: Math.max(12, vp.h - rect.top + GAP), width: cardW };
  }

  const PAD = 4;
  return createPortal(
    <>
      {rect && (
        <div
          aria-hidden="true"
          className="fixed z-[80] pointer-events-none rounded-lg"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
            boxShadow: '0 0 0 2px #fff, 0 0 0 4px #00447C, 0 0 0 9999px rgba(0,68,124,.28)',
            transition: reducedMotion() ? undefined : 'top .15s, left .15s, width .15s, height .15s',
          }}
        />
      )}
      <div role="dialog" aria-label={title} aria-live="polite" className="fixed z-[90] bg-white rounded-xl border border-line-strong shadow-xl p-4" style={cardStyle}>
        <div className="flex items-start justify-between gap-3">
          <div className="text-[11px] font-semibold text-ink-soft">
            {title} · Bước {index + 1}/{total}
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng hướng dẫn" className="-mt-1 -mr-1 p-1 rounded text-slate-500 hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="mt-1 text-sm font-bold text-slate-900">{step.title}</div>
        <p className="mt-1 text-[13px] leading-relaxed text-slate-700">{step.body}</p>
        {!rect && step.needs && (
          <p className="mt-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
            Chưa thấy chỗ cần chỉ. {step.needs}
          </p>
        )}
        <div className="mt-3 flex items-center justify-between gap-2">
          <button type="button" onClick={onBack} disabled={index === 0} className={BTN.outlineSm}>
            Quay lại
          </button>
          <button type="button" onClick={onNext} className={BTN.primarySm}>
            {isLast ? 'Xong' : rect ? 'Tiếp' : 'Bỏ qua bước này'}
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
};
