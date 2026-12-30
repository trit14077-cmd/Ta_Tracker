/** Dời một cột tới ngay trước (hoặc ngay sau) cột đích. Các cột khác giữ nguyên thứ tự với nhau. */
export function moveColumn(order: string[], key: string, target: string, after: boolean): string[] {
  if (key === target || !order.includes(key) || !order.includes(target)) return order;
  const next = order.filter((k) => k !== key);
  next.splice(next.indexOf(target) + (after ? 1 : 0), 0, key);
  return next;
}

/** Tốc độ tự cuộn (px mỗi khung hình) khi con trỏ tới gần hoặc vượt mép danh sách; âm là cuộn lên. */
export function edgeScroll(y: number, top: number, bottom: number, zone = 56, max = 24): number {
  if (y < top + zone) return -Math.ceil(max * Math.min(1, (top + zone - y) / zone));
  if (y > bottom - zone) return Math.ceil(max * Math.min(1, (y - bottom + zone) / zone));
  return 0;
}
