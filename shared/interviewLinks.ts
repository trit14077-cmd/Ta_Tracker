/** Link ngoài của bước Interview Flow (migration 0056): kiểm tra URL, đoán tên hiển thị. Phần thuần, để test. */

export interface FlowLink {
  id: number;
  step_id: number;
  title: string;
  url: string;
}

/** Chuẩn hóa URL người dùng dán vào: bỏ khoảng trắng hai đầu, thêm https:// nếu thiếu. Rỗng thì trả ''. */
export function normalizeUrl(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  return /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
}

/** null = hợp lệ, ngược lại là lý do từ chối. Chỉ nhận http/https, không chứa khoảng trắng. */
export function validateLinkUrl(raw: string): string | null {
  const s = normalizeUrl(raw);
  if (!s) return 'Chưa nhập link.';
  if (/\s/.test(s)) return 'Link không được có khoảng trắng.';
  let u: URL;
  try { u = new URL(s); } catch { return 'Link không hợp lệ.'; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'Chỉ nhận link http hoặc https.';
  if (!u.hostname.includes('.')) return 'Link không hợp lệ.';
  return null;
}

/** Tên gợi ý theo loại link Google; link khác lấy tên miền. */
export function suggestTitle(raw: string): string {
  try {
    const u = new URL(normalizeUrl(raw));
    if (u.hostname === 'docs.google.com') {
      if (u.pathname.startsWith('/document/')) return 'Google Docs';
      if (u.pathname.startsWith('/spreadsheets/')) return 'Google Sheets';
      if (u.pathname.startsWith('/presentation/')) return 'Google Slides';
      if (u.pathname.startsWith('/forms/')) return 'Google Forms';
    }
    if (u.hostname === 'drive.google.com') return u.pathname.startsWith('/drive/folders/') ? 'Thư mục Drive' : 'File Drive';
    return u.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Số link theo bước. */
export function countLinksByStep(links: Pick<FlowLink, 'step_id'>[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const l of links) m.set(l.step_id, (m.get(l.step_id) ?? 0) + 1);
  return m;
}
