// Phần sau dấu ? của địa chỉ (#/overview?kho=...). Giữ bản cuối để rời màn rồi quay lại vẫn còn bộ lọc.
let last = '';
export const queryOfHash = (hash: string): string => (hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '');
export const lastQuery = (): string => last;
export function writeQuery(query: string): void {
  last = query;
  const base = window.location.hash.split('?')[0];
  const next = query ? `${base}?${query}` : base;
  if (base.startsWith('#/') && window.location.hash !== next) window.history.replaceState(null, '', next);
}
/** Đăng xuất: người sau không thừa hưởng bộ lọc. */
export const clearQuery = (): void => { last = ''; };
