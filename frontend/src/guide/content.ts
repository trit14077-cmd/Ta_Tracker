// Nội dung Trung tâm hướng dẫn: đọc từ các file JSON (chỉ tiếng Việt) và đặt kiểu cho giao diện dùng.
// Cấu hình tour nằm ở tours.vi.json: thêm hoặc sửa hướng dẫn chỉ cần sửa file đó, không đụng giao diện.
import centerJson from './center.vi.json';
import toursJson from './tours.vi.json';
import tabsJson from './guide.vi.json';

export type Block =
  | { type: 'p' | 'h2' | 'note' | 'info'; text: string }
  | { type: 'steps'; items: string[] }
  | { type: 'table'; rows: string[][] };

export type Article = { id: string; cat: string; title: string; summary: string; related: string[]; tour?: string; blocks: Block[] };
export type Faq = { group: string; items: { q: string; a: string; article?: string }[] };
export type ChecklistItem = { id: string; text: string; tour?: string; article?: string; tab?: string };

export type TourStep = {
  /** Giá trị data-tour của phần tử cần chỉ trên màn hình thật. */
  target: string;
  /** Tab cần mở khi vào bước này (nếu đang ở tab khác). */
  tab?: string;
  title: string;
  body: string;
  /** Gợi ý hiện ra khi chưa thấy phần tử (bạn chưa mở đúng màn hình). */
  needs?: string;
  place?: 'top' | 'bottom';
  /** 'click': tự sang bước sau khi người dùng bấm thật vào phần tử. */
  advance?: 'click';
};
export type Tour = { id: string; title: string; desc: string; /** Tab mở sẵn khi bắt đầu hướng dẫn. */ tab?: string; minutes: number; article?: string; steps: TourStep[] };

export type TabGuide = {
  id: string;
  group: number;
  who: 'all' | 'admin';
  whoText: string;
  purpose: string;
  jobs: { title: string; desc: string; steps?: string[]; warn?: string }[];
  flow: string[];
};

export const UPDATED: string = centerJson.updated;
export const CATEGORIES = centerJson.categories as { id: string; name: string }[];
export const ARTICLES = centerJson.articles as Article[];
export const FAQS = centerJson.faq as Faq[];
export const CHECKLIST = centerJson.checklist as ChecklistItem[];
export const TOURS = toursJson.tours as Tour[];
export const TAB_GROUPS: string[] = tabsJson.groups;
export const TAB_GUIDES = tabsJson.tabs as TabGuide[];

export const articleById = (id: string): Article | undefined => ARTICLES.find((a) => a.id === id);
export const tourById = (id: string): Tour | undefined => TOURS.find((t) => t.id === id);

/** Bỏ dấu, chữ thường, để tìm "thiết bị" cũng ra "thiết bị" có dấu. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
}

export type SearchHit = { kind: 'article' | 'tour' | 'faq' | 'tab'; id: string; title: string; hint: string };

const blockText = (b: Block): string => (b.type === 'steps' ? b.items.join(' ') : b.type === 'table' ? b.rows.flat().join(' ') : b.text);

const INDEX: { hit: SearchHit; text: string }[] = [
  ...ARTICLES.map((a) => ({
    hit: { kind: 'article' as const, id: a.id, title: a.title, hint: a.summary },
    text: fold([a.title, a.summary, ...a.blocks.map(blockText)].join(' ')),
  })),
  ...TOURS.map((t) => ({
    hit: { kind: 'tour' as const, id: t.id, title: t.title, hint: t.desc },
    text: fold([t.title, t.desc, ...t.steps.map((s) => `${s.title} ${s.body}`)].join(' ')),
  })),
  ...FAQS.flatMap((g) =>
    g.items.map((it, i) => ({
      hit: { kind: 'faq' as const, id: `${g.group}#${i}`, title: it.q, hint: g.group },
      text: fold(`${it.q} ${it.a}`),
    })),
  ),
  ...TAB_GUIDES.map((t) => ({
    hit: { kind: 'tab' as const, id: t.id, title: t.id, hint: t.purpose },
    text: fold([t.purpose, ...t.jobs.map((j) => `${j.title} ${j.desc}`)].join(' ')),
  })),
];

/** Mọi từ gõ vào phải có mặt (không phân biệt dấu); tối đa `limit` kết quả, bài viết lên trước. */
export function search(query: string, limit = 8, tabTitle: (id: string) => string = (id) => id): SearchHit[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return INDEX.filter((e) => words.every((w) => e.text.includes(w)))
    .slice(0, limit)
    .map((e) => (e.hit.kind === 'tab' ? { ...e.hit, title: tabTitle(e.hit.id) } : e.hit));
}
