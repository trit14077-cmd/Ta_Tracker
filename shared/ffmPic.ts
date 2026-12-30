// Cột PIC của bảng FFM lưu mã PIC ("TA3-Thang", dùng cho chia target và phân quyền) nhưng hiện tên đăng nhập ("thangnq").
export interface PicAccount { username: string; pic_code?: string | null; role: string; active: boolean }
export interface PicNames {
  /** Mã PIC → tên đăng nhập. Mã chưa có tài khoản thì giữ nguyên mã. */
  show: (code: string) => string;
  /** Chữ người dùng chọn hoặc gõ → mã PIC để lưu. Không khớp tài khoản nào thì giữ nguyên chữ. */
  code: (text: string) => string;
  /** Mã PIC của các tài khoản đang mở. */
  codes: string[];
}

/** Hai tài khoản chung một mã thì ghi cả hai. Chỉ dùng tài khoản đã khóa khi mã đó không còn tài khoản nào đang mở. */
export function picNames(accounts: readonly PicAccount[]): PicNames {
  const own = accounts.filter((a) => a.role === 'pic' && a.pic_code);
  const names = new Map<string, string>();
  for (const active of [true, false]) {
    const by = new Map<string, string[]>();
    for (const a of own) if (a.active === active) by.set(a.pic_code!, [...(by.get(a.pic_code!) ?? []), a.username]);
    for (const [k, v] of by) if (!names.has(k)) names.set(k, v.sort().join(' / '));
  }
  const back = new Map([...names].map(([k, v]) => [v.toLowerCase(), k]));
  for (const a of own) if (!back.has(a.username.toLowerCase())) back.set(a.username.toLowerCase(), a.pic_code!);
  return {
    show: (code) => names.get(code.trim()) ?? code,
    code: (text) => back.get(text.trim().toLowerCase()) ?? text.trim(),
    codes: [...new Set(own.filter((a) => a.active).map((a) => a.pic_code!))],
  };
}

/** Các lựa chọn của ô PIC, đã đổi ra tên: mã đang dùng trên bảng và mọi tài khoản đang mở. */
export const picChoices = (rows: readonly { pic: string }[], names: PicNames): string[] =>
  [...new Set([...rows.map((r) => (r.pic ?? '').trim()).filter(Boolean), ...names.codes].map(names.show))].sort((a, b) => a.localeCompare(b, 'vi'));
