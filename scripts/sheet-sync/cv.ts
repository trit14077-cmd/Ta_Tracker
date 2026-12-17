// Link CV: bên Sheet là hyperlink gắn trên ô Tên (cột D, SĐT ở cột E), chủ yếu ở các tab riêng của TA.
// API values không trả hyperlink nên phải đọc bằng includeGridData.
export const CV_TABS = ['Master', 'TA_MN', 'TA7-Vinh', 'TA6-Thuong', 'Interns_MB', 'Thang Chung'];

interface Cell {
  formattedValue?: string; hyperlink?: string;
  textFormatRuns?: { format?: { link?: { uri?: string } } }[];
  chipRuns?: { chip?: { richLinkProperties?: { uri?: string } } }[];
}
export interface GridSheet {
  properties?: { title?: string };
  data?: { rowData?: { values?: Cell[] }[] }[];
}
export interface CvItem { phone: string; url: string; names: string[] }

export function phoneOf(v: string): string | null {
  if (!/^[\d\s.+()-]+$/.test(v)) return null;
  let d = v.replace(/\D/g, '');
  if (d.length > 9) d = d.replace(/^(84|0)/, '');
  return /^[35789]\d{8}$/.test(d) ? d : null;
}

function driveLink(c: Cell): string | null {
  const all = [c.hyperlink, ...(c.textFormatRuns ?? []).map((r) => r.format?.link?.uri), ...(c.chipRuns ?? []).map((r) => r.chip?.richLinkProperties?.uri)];
  return all.find((u): u is string => !!u && /^https:\/\/(drive|docs)\.google\.com\//.test(u)) ?? null;
}

const fileId = (url: string) => url.match(/\/d\/([\w-]{20,})|[?&]id=([\w-]{20,})/)?.slice(1).find(Boolean) ?? url;

/** Gom theo SĐT. SĐT gắn với hơn một file CV thì bỏ (để TA tự chọn). */
export function collectCv(sheets: GridSheet[]) {
  const by = new Map<string, { url: string; ids: Set<string>; names: Set<string> }>();
  const perTab: Record<string, number> = {};
  for (const s of sheets) {
    const tab = s.properties?.title ?? '?';
    perTab[tab] = 0;
    for (const row of s.data?.[0]?.rowData ?? []) {
      const [name, phoneCell] = row.values ?? [];
      const url = name ? driveLink(name) : null;
      if (!url) continue;
      perTab[tab] += 1;
      const phone = phoneOf(phoneCell?.formattedValue ?? '');
      if (!phone) continue;
      const g = by.get(phone) ?? { url, ids: new Set<string>(), names: new Set<string>() };
      g.ids.add(fileId(url));
      if (name.formattedValue) g.names.add(name.formattedValue);
      by.set(phone, g);
    }
  }
  const items: CvItem[] = [];
  for (const [phone, g] of by) if (g.ids.size === 1) items.push({ phone, url: g.url, names: [...g.names] });
  return { items, perTab };
}

export async function readCvSheets(sheetId: string, token: string): Promise<GridSheet[]> {
  const q = new URLSearchParams({
    includeGridData: 'true',
    fields: 'sheets(properties.title,data.rowData.values(formattedValue,hyperlink,textFormatRuns.format.link.uri,chipRuns.chip.richLinkProperties.uri))',
  });
  for (const t of CV_TABS) q.append('ranges', `'${t}'!D:E`);
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?${q}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Không đọc được link CV: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
  return ((await r.json()) as { sheets?: GridSheet[] }).sheets ?? [];
}
