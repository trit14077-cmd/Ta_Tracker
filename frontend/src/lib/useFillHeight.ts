import { useLayoutEffect, type RefObject } from 'react';

/**
 * Giới hạn chiều cao khung cuộn vừa phần còn lại của <main>, để cả màn nằm trong một khung hình. Chỗ còn quá ít thì cho cao gần bằng màn.
 * Phải chặn theo cửa sổ: vỏ app chỉ có min-height nên <main> tự cao theo bảng, đo riêng <main> thì khung không bao giờ bị giới hạn.
 */
export function useFillHeight(ref: RefObject<HTMLElement | null>, min = 320): void {
  useLayoutEffect(() => {
    const el = ref.current;
    const main = el?.closest('main');
    if (!el || !main) return undefined;
    const fit = () => {
      const mainTop = main.getBoundingClientRect().top;
      const visible = Math.floor(Math.min(main.clientHeight, window.innerHeight - mainTop - window.scrollY));
      const top = el.getBoundingClientRect().top - mainTop + main.scrollTop;
      const room = Math.floor(visible - top - parseFloat(getComputedStyle(main).paddingBottom));
      el.style.maxHeight = `${room >= min ? room : Math.max(min, visible - 16)}px`;
    };
    fit();
    // Phần phía trên đổi chiều cao (bộ lọc xuống dòng, mở bảng ẩn/hiện cột) thì khung nội dung đổi theo.
    const ro = new ResizeObserver(fit);
    ro.observe(main);
    for (let p = el.parentElement; p && p !== main; p = p.parentElement) ro.observe(p);
    window.addEventListener('resize', fit);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, [ref, min]);
}
