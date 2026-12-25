// Cấu trúc menu và địa chỉ màn hình (#/candidates, #/bonus/referral). Logic thuần, không phụ thuộc React để test được.

export interface NavEntry {
  id: string;
  label: string;
  /** Component icon. Không import kiểu của React: CI kiểm kiểu file này khi chưa cài thư viện frontend. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  icon: (props: { className?: string }) => any;
  /** Tên đầy đủ và từ khóa để tìm ở ô tìm nhanh. */
  keywords?: string;
  /** Số việc chờ, hiện cạnh tên mục. */
  badge?: number;
  children?: { id: string; label: string }[];
}
export interface NavGroup { title: string; items: NavEntry[] }

/** Bỏ dấu tiếng Việt để gõ "chi tieu" vẫn ra "Chỉ tiêu". */
export const plain = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

export interface ScreenHit { id: string; child?: string; label: string; group: string; icon: NavEntry['icon'] }

/** Tìm màn hình: mọi từ gõ vào đều phải có mặt; tên bắt đầu đúng chữ gõ xếp trước. */
export function searchScreens(groups: NavGroup[], query: string): ScreenHit[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const hits: (ScreenHit & { rank: number })[] = [];
  for (const g of groups) {
    for (const it of g.items) {
      const add = (label: string, extra: string, child?: string) => {
        const name = plain(label);
        const hay = `${name} ${plain(extra)}`;
        if (!words.every((w) => hay.includes(w))) return;
        hits.push({ id: it.id, child, label, group: child ? it.label : g.title, icon: it.icon, rank: words.length ? (name.startsWith(words[0]) ? 0 : name.includes(words[0]) ? 1 : 2) : 0 });
      };
      add(it.label, `${it.keywords ?? ''} ${it.id.replace(/_/g, ' ')}`);
      // Tab con chỉ hiện khi đang gõ, để danh sách ban đầu gọn.
      if (words.length) for (const c of it.children ?? []) add(c.label, `${it.label} ${c.id.replace(/_/g, ' ')}`, c.id);
    }
  }
  return hits.sort((a, b) => a.rank - b.rank).map(({ rank: _rank, ...h }) => h);
}

/** '#/bonus/referral?x=1' → { tab: 'bonus', child: 'referral' } (phần sau ? do màn hình tự đọc). Không đúng dạng (vd. token đăng nhập) thì null. */
export function parseRoute(hash: string): { tab: string; child?: string } | null {
  const m = /^#\/([a-z_]+)(?:\/([a-z_]+))?(?:\?.*)?$/.exec(hash);
  return m ? { tab: m[1], child: m[2] } : null;
}
export const routeOf = (tab: string, child?: string): string => `#/${tab}${child ? `/${child}` : ''}`;
