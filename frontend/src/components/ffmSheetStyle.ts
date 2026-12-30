// Kiểu chung (nền, viền, chữ) của các bảng dạng Sheet trong tab FFM: FFM (Tổng quan), Report Week, Report Month.
// Sửa ở đây thì các bảng đổi cùng lúc; không khai báo kiểu riêng trong từng bảng.
export const cell = 'px-1.5 text-xs text-slate-800 border-b border-r border-slate-200 whitespace-nowrap overflow-hidden text-ellipsis';
/** Cột đầu của một kỳ, ở thân bảng và ở đầu bảng. */
export const EDGE = 'border-l-[3px] border-l-brand';
export const HEAD_EDGE = 'border-l-[3px]';
/** Dòng mở đầu một nhóm Unit, vùng. */
export const GROUP_LINE = '[&>td]:border-t-2 [&>td]:border-t-polo';
export const THEAD = 'sticky top-0 z-20 [&_th:not([data-lead])]:!border-line-strong';
export const HEAD = 'px-1.5 py-1 text-left text-xs text-white border-b border-r border-slate-200';
export const TITLE = '!bg-brand text-white text-sm font-bold px-1.5 border-b border-r !text-center whitespace-nowrap overflow-hidden';
export const PERIOD = '!bg-steel-dark text-white text-xs font-medium px-1.5 !text-left whitespace-nowrap overflow-clip border-b border-r';
export const TOTAL = '!bg-tint !text-brand font-bold';
export const blockBg = (odd: boolean) => (odd ? 'bg-tint/50' : 'bg-white');
/** Lớp màu theo mức, ép đè màu chữ mặc định của ô. */
export const TONE = { bad: '!text-bad font-bold', warn: '!text-warn font-bold', good: '!text-good font-bold', none: '!text-slate-500' };
