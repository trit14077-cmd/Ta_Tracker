// Bấm "Chi tiết" của một TA ở Điều hành: tab Chỉ tiêu mở ra đã lọc sẵn TA đó. Chỉ dùng cho lần mở kế tiếp.
let focus = '';
export const focusTarget = (pic: string): void => { focus = pic; };
export const peekTargetFocus = (): string => focus;
export const clearTargetFocus = (): void => { focus = ''; };
