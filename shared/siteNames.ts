// Đổi tên kho 23/12/2026, "Coolchain" chốt 28/12/2026: "DC ..." → "Retail ...", "TTPP ..." → "FMCG ...", "Cool Chain" → "Coolchain".
// File, Sheet cũ còn ghi tên cũ: đọc vào là thành tên mới. Giữ cùng luật với app.site_new (migration 0104, 0108).
export function renameSite(name: string): string {
  return name
    .replace(/^\s*DC\s+(?!hub(?![\p{L}\d_]))(?=\S)/iu, 'Retail ')
    .replace(/^\s*TTPP\s+(?=\S)/i, 'FMCG ')
    .replace(/^\s*(?:cool|cold)\s*chain(?![\p{L}\d_])/iu, 'Coolchain');
}
