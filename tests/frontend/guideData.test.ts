// Tab Hướng dẫn: nội dung trong guide.vi.json phải khớp danh sách tab của app (không sót, không thừa, không thiếu ô).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const guide = JSON.parse(readFileSync(join(ROOT, 'frontend/src/guide/guide.vi.json'), 'utf8')) as {
  groups: string[];
  tabs: { id: string; group: number; who: string; purpose: string; jobs: { title: string; desc: string; steps?: string[] }[]; flow: string[] }[];
};
const app = readFileSync(join(ROOT, 'frontend/src/App.tsx'), 'utf8');
const navType = /type NavTab = ([^;]+);/.exec(app)?.[1] ?? '';
const navIds = [...navType.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);

describe('nội dung tab Hướng dẫn', () => {
  it('mỗi tab của app có bài hướng dẫn (trừ chính tab Hướng dẫn) và không có bài thừa', () => {
    expect(navIds.length).toBeGreaterThan(15);
    const ids = guide.tabs.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((i) => !navIds.includes(i))).toEqual([]);
    expect(navIds.filter((i) => i !== 'guide' && !ids.includes(i))).toEqual([]);
  });
  it('mỗi bài đủ nội dung: nhóm hợp lệ, có việc, đủ 4 chặng dữ liệu, không ô trống', () => {
    for (const t of guide.tabs) {
      expect(t.group, t.id).toBeGreaterThanOrEqual(0);
      expect(t.group, t.id).toBeLessThan(guide.groups.length);
      expect(['all', 'admin']).toContain(t.who);
      expect(t.purpose.trim(), t.id).not.toBe('');
      expect(t.jobs.length, t.id).toBeGreaterThan(0);
      for (const j of t.jobs) { expect(j.title.trim()).not.toBe(''); expect(j.desc.trim()).not.toBe(''); if (j.steps) expect(j.steps.length).toBeGreaterThan(0); }
      expect(t.flow.length, t.id).toBe(4);
      for (const f of t.flow) expect(f.trim(), t.id).not.toBe('');
    }
  });
});
