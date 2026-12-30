// Phần sau dấu ? của địa chỉ (#/overview?kho=...). Nhớ riêng từng màn: rời màn rồi quay lại vẫn còn bộ lọc của màn đó.
const last = new Map<string, string>();
export const baseOfHash = (hash: string): string => hash.split('?')[0];
export const queryOfHash = (hash: string): string => (hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '');
/** Bộ lọc khi mở màn: lấy trên địa chỉ nếu địa chỉ đang trỏ đúng màn đó, không thì lấy bản đã nhớ. */
export const initialQuery = (route: string, hash: string): string => (baseOfHash(hash) === route && queryOfHash(hash)) || last.get(route) || '';
/** Địa chỉ đầy đủ của một màn, kèm bộ lọc đã nhớ. */
export const withQuery = (route: string): string => { const q = last.get(route); return q ? `${route}?${q}` : route; };
export function writeQuery(route: string, query: string): void {
  last.set(route, query);
  // Đang chuyển màn thì địa chỉ còn là màn cũ: chỉ nhớ lại, App.tsx sẽ ghi cả địa chỉ mới.
  if (baseOfHash(window.location.hash) === route && window.location.hash !== withQuery(route)) window.history.replaceState(null, '', withQuery(route));
}
/** Đăng xuất: người sau không thừa hưởng bộ lọc. */
export const clearQuery = (): void => last.clear();
