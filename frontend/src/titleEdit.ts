// Sửa tên chức danh Việt – Anh ngay trên bảng Drop-list: kiểm trước khi lưu, tính xem phải lưu phần nào.
import { positionKey } from '../../shared/sitePositions.ts';

export type TitleEdit = { ok: false; error: string } | { ok: true; error: ''; vi: string; en: string; saveEn: boolean; rename: boolean };

/** oldEn: tên tiếng Anh đang hiện; titles: mọi chức danh trong Drop-list. */
export function planTitleEdit(oldVi: string, oldEn: string, newVi: string, newEn: string, titles: string[]): TitleEdit {
  const clean = (v: string) => v.normalize('NFC').replace(/\s+/g, ' ').trim();
  const vi = clean(newVi);
  const en = clean(newEn);
  if (!vi) return { ok: false, error: 'Nhập tên tiếng Việt.' };
  if (!en && oldEn) return { ok: false, error: 'Nhập tên tiếng Anh.' };
  const rename = vi !== oldVi;
  if (rename && titles.some((t) => t !== oldVi && positionKey(t) === positionKey(vi))) return { ok: false, error: 'Tên tiếng Việt này đã có trong Drop-list.' };
  // Đổi tên tiếng Việt thì lưu kèm tiếng Anh: tên Anh lấy từ bảng có sẵn trong code sẽ mất khi tên Việt đổi.
  return { ok: true, error: '', vi, en, rename, saveEn: !!en && (en !== oldEn || rename) };
}
