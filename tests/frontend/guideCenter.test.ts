// Trung tâm hướng dẫn: nội dung (center.vi.json) và cấu hình tour (tours.vi.json) phải khớp app thật.
// Chặn hai lỗi hay gặp: bài trỏ tới bài không tồn tại, và tour chỉ vào phần tử data-tour đã bị đổi tên hoặc xóa.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FIELD_CATALOG, SECTIONS } from '../../shared/fieldCatalog.ts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const center = JSON.parse(read('frontend/src/guide/center.vi.json')) as {
  categories: { id: string }[];
  articles: { id: string; cat: string; related: string[]; tour?: string; blocks: { type: string; text?: string; items?: string[]; rows?: string[][] }[] }[];
  faq: { group: string; items: { q: string; a: string; article?: string }[] }[];
  checklist: { id: string; tour?: string; article?: string; tab?: string }[];
};
const toursFile = JSON.parse(read('frontend/src/guide/tours.vi.json')) as {
  tours: { id: string; title: string; desc: string; tab?: string; minutes: number; article?: string; steps: { target: string; tab?: string; title: string; body: string; needs?: string; place?: string; advance?: string }[] }[];
};

const navType = /type NavTab = ([^;]+);/.exec(read('frontend/src/App.tsx'))?.[1] ?? '';
const navIds = [...navType.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? tsxFiles(p) : p.endsWith('.tsx') ? [p] : [];
  });
}
const sources = tsxFiles(join(ROOT, 'frontend/src')).map((p) => readFileSync(p, 'utf8')).join('\n');
// data-tour="x", data-tour={cond ? 'x' : undefined}, hoặc 'data-tour': cond ? 'x' : undefined (thuộc tính dòng của DataTable)
const staticTargets = new Set([
  ...[...sources.matchAll(/data-tour="([a-z0-9-]+)"/g)].map((m) => m[1]),
  ...[...sources.matchAll(/data-tour=\{[^}`]*'([a-z0-9-]+)'/g)].map((m) => m[1]),
  ...[...sources.matchAll(/'data-tour':[^,\n]*'([a-z0-9-]+)'/g)].map((m) => m[1]),
]);

const unique = (ids: string[]) => new Set(ids).size === ids.length;

describe('Trung tâm hướng dẫn: bài viết, hỏi đáp, bắt đầu', () => {
  const articleIds = center.articles.map((a) => a.id);
  const tourIds = toursFile.tours.map((t) => t.id);

  it('id không trùng và mọi liên kết trỏ tới nơi có thật', () => {
    expect(unique(articleIds)).toBe(true);
    expect(unique(tourIds)).toBe(true);
    const cats = center.categories.map((c) => c.id);
    for (const a of center.articles) {
      expect(cats, a.id).toContain(a.cat);
      for (const r of a.related) expect(articleIds, `${a.id} → ${r}`).toContain(r);
      if (a.tour) expect(tourIds, `${a.id} → tour ${a.tour}`).toContain(a.tour);
    }
    for (const g of center.faq) for (const it of g.items) if (it.article) expect(articleIds, it.q).toContain(it.article);
    for (const c of center.checklist) {
      if (c.tour) expect(tourIds, c.id).toContain(c.tour);
      if (c.article) expect(articleIds, c.id).toContain(c.article);
      if (c.tab) expect(navIds, c.id).toContain(c.tab);
    }
    for (const t of toursFile.tours) if (t.article) expect(articleIds, t.id).toContain(t.article);
  });

  it('bài nào cũng có nội dung, bảng có đủ cột, không ô trống', () => {
    for (const a of center.articles) {
      expect(a.blocks.length, a.id).toBeGreaterThan(0);
      for (const b of a.blocks) {
        if (b.type === 'steps') expect(b.items?.length, a.id).toBeGreaterThan(0);
        else if (b.type === 'table') {
          const cols = b.rows?.[0].length ?? 0;
          expect(cols, a.id).toBeGreaterThan(1);
          for (const r of b.rows ?? []) expect(r.length, a.id).toBe(cols);
        } else expect((b.text ?? '').trim(), a.id).not.toBe('');
      }
    }
  });

  it('vai trò trong nội dung chỉ có Admin và PIC (không có vai trò TA hay thực tập)', () => {
    const text = JSON.stringify(center);
    expect(text).not.toMatch(/vai trò[^"]{0,40}(\bTA\b|thực tập)/);
  });
});

describe('Trung tâm hướng dẫn: tour chỉ vào phần tử có thật', () => {
  const fieldKeys = new Set(FIELD_CATALOG.map((f) => f.key));
  const sectionIds = new Set(SECTIONS.map((s) => s.id));

  it('mỗi tour đủ chữ, tab hợp lệ, mỗi bước có đích', () => {
    for (const t of toursFile.tours) {
      expect(t.title.trim(), t.id).not.toBe('');
      expect(t.desc.trim(), t.id).not.toBe('');
      expect(t.steps.length, t.id).toBeGreaterThan(0);
      if (t.tab) expect(navIds, t.id).toContain(t.tab);
      for (const s of t.steps) {
        expect(s.title.trim(), t.id).not.toBe('');
        expect(s.body.trim(), t.id).not.toBe('');
        expect((s.needs ?? '').trim(), `${t.id}/${s.target} cần gợi ý khi chưa thấy`).not.toBe('');
        if (s.tab) expect(navIds, t.id).toContain(s.tab);
        if (s.place) expect(['top', 'bottom']).toContain(s.place);
        if (s.advance) expect(s.advance).toBe('click');
      }
    }
  });

  it('data-tour của mọi bước còn tồn tại trong mã giao diện', () => {
    expect(sources).toContain('data-tour={`field-${field.key}`}');
    expect(sources).toContain('data-tour={`form-step-${section.id}`}');
    for (const t of toursFile.tours) {
      for (const s of t.steps) {
        const field = /^field-(.+)$/.exec(s.target);
        const step = /^form-step-(\d+)$/.exec(s.target);
        if (field) expect(fieldKeys.has(field[1]), `${t.id}: ô ${field[1]} không có trong danh mục`).toBe(true);
        else if (step) expect(sectionIds.has(Number(step[1])), `${t.id}: mục ${step[1]} không có`).toBe(true);
        else expect(staticTargets.has(s.target), `${t.id}: không còn data-tour="${s.target}" trong giao diện`).toBe(true);
      }
    }
  });
});
