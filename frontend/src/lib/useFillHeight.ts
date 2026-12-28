import { useLayoutEffect, type RefObject } from 'react';

/** Giới hạn chiều cao khung cuộn vừa phần còn lại của <main>, để cả màn nằm trong một khung hình. Chỗ còn quá ít thì cho cao gần bằng màn. */
export function useFillHeight(ref: RefObject<HTMLElement | null>, min = 320): void {
  useLayoutEffect(() => {
    const el = ref.current;
    const main = el?.closest('main');
    if (!el || !main) return undefined;
    const fit = () => {
      const top = el.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
      const room = Math.floor(main.clientHeight - top - parseFloat(getComputedStyle(main).paddingBottom));
      el.style.maxHeight = `${room >= min ? room : main.clientHeight - 16}px`;
    };
    fit();
    // Phần phía trên đổi chiều cao (bộ lọc xuống dòng, mở bảng ẩn/hiện cột) thì khung nội dung đổi theo.
    const ro = new ResizeObserver(fit);
    ro.observe(main);
    for (let p = el.parentElement; p && p !== main; p = p.parentElement) ro.observe(p);
    return () => ro.disconnect();
  }, [ref, min]);
}
