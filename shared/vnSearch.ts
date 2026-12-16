// Mẫu regex tìm tiếng Việt không cần gõ dấu (dùng với toán tử imatch = ~* của PostgREST).
// Chữ không dấu khớp mọi biến thể có dấu; chữ đã gõ dấu thì phải khớp đúng dấu.
const VARIANTS: Record<string, string> = {
  a: 'aàáảãạăằắẳẵặâầấẩẫậ', d: 'dđ', e: 'eèéẻẽẹêềếểễệ', i: 'iìíỉĩị',
  o: 'oòóỏõọôồốổỗộơờớởỡợ', u: 'uùúủũụưừứửữự', y: 'yỳýỷỹỵ',
};

/** Chỉ giữ chữ, số, khoảng trắng và gạch nối, nên kết quả không chứa ký tự điều khiển của regex hay của PostgREST. */
export function vnSearchPattern(q: string): string {
  const clean = q.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, ' ');
  // Kèm cả chữ hoa: ~* không chắc bỏ qua hoa thường với chữ ngoài ASCII (tùy collation).
  return [...clean].map((c) => (VARIANTS[c] ? `[${VARIANTS[c]}${VARIANTS[c].toUpperCase()}]` : c.toUpperCase() !== c ? `[${c}${c.toUpperCase()}]` : c)).join('');
}
