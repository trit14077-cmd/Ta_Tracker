import { useLayoutEffect, useState } from 'react';

/** Chiều cao để khung bảng vừa khít phần còn lại của màn hình (chừa `reserve` px cho chú thích bên dưới). */
export function useFitHeight(reserve: number) {
  const [el, ref] = useState<HTMLDivElement | null>(null);
  const [height, setHeight] = useState<number>();
  const [, setTick] = useState(0);
  useLayoutEffect(() => {
    const onResize = () => setTick((n) => n + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  // Đo sau mỗi lần vẽ vì bộ lọc và thông báo phía trên làm khung bị đẩy xuống.
  useLayoutEffect(() => {
    if (!el) return;
    const main = el.closest('main');
    const pad = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0;
    const top = el.getBoundingClientRect().top + window.scrollY + (main?.scrollTop ?? 0);
    const next = Math.max(360, Math.floor(window.innerHeight - top - pad - reserve));
    if (next !== height) setHeight(next);
  });
  return { ref, style: { maxHeight: height } };
}
