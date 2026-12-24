// Ô tiền trên form ứng viên: dấu phẩy hàng nghìn và số tiền đọc bằng chữ.

/** "9500000" → "9,500,000"; chuỗi không phải toàn chữ số thì giữ nguyên. */
export function groupMoney(v: string): string {
  return /^\d+$/.test(v) ? v.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : v;
}

/** Chữ gõ/dán vào ô tiền → chuỗi số để lưu. Có ký tự lạ ("9 triệu", "-5") thì giữ nguyên để validate báo lỗi, không đoán. */
export function cleanMoneyInput(v: string): string {
  const s = v.replace(/(₫|đồng|đ|vnd)\s*$/i, '').replace(/[,.\s]/g, '');
  return /^\d*$/.test(s) ? s.replace(/^0+(?=\d)/, '') : v;
}

const VI = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const EN = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function viGroup(n: number, full: boolean): string {
  const h = Math.floor(n / 100), t = Math.floor(n / 10) % 10, u = n % 10;
  const out: string[] = [];
  if (h || full) out.push(VI[h], 'trăm');
  if (t === 1) out.push('mười');
  else if (t) out.push(VI[t], 'mươi');
  else if (u && out.length) out.push('lẻ');
  if (u) out.push(u === 1 && t > 1 ? 'mốt' : u === 5 && t ? 'lăm' : VI[u]);
  return out.join(' ');
}

function enGroup(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  const tail = r < 20 ? (r ? EN[r] : '') : EN_TENS[Math.floor(r / 10)] + (r % 10 ? `-${EN[r % 10]}` : '');
  return [h ? `${EN[h]} hundred` : '', tail].filter(Boolean).join(' ');
}

/** "9500000" → "Chín triệu năm trăm nghìn đồng". Trống, không phải số, hoặc từ 1.000 tỷ trở lên → ''. */
export function moneyInWords(v: string, lang: 'vi' | 'en' = 'vi'): string {
  if (!/^\d+$/.test(v)) return '';
  const n = Number(v);
  if (n >= 1e12) return '';
  const units = lang === 'vi' ? ['tỷ', 'triệu', 'nghìn', ''] : ['billion', 'million', 'thousand', ''];
  const words: string[] = [];
  [1e9, 1e6, 1e3, 1].forEach((size, i) => {
    const g = Math.floor(n / size) % 1000;
    if (g) words.push(`${lang === 'vi' ? viGroup(g, words.length > 0) : enGroup(g)} ${units[i]}`.trim());
  });
  const s = `${words.join(' ') || (lang === 'vi' ? VI[0] : EN[0])} ${lang === 'vi' ? 'đồng' : 'dong'}`;
  return s[0].toUpperCase() + s.slice(1);
}
