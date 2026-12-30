import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { POSITION_RENAMES, normalizePosition } from '../../shared/positionCatalog.ts';
import { POSITION_ROWS } from '../../shared/positionMap.ts';

const sql = readFileSync('supabase/migrations/0133_position_rename.sql', 'utf8');
const pairs = [...sql.matchAll(/\('([^']+)', '([^']+)', 'moi'/g)].map((m) => [m[1], m[2]]);

describe('0133: chức danh cũ → tên chuẩn 30/12/2026', () => {
  it('web và migration đổi giống nhau', () => {
    expect(pairs).toHaveLength(23);
    for (const [a, b] of pairs) expect(normalizePosition(a).toLowerCase()).toBe(b.toLowerCase());
  });
  it('tên mới không bị đổi tiếp', () => {
    for (const b of Object.values(POSITION_RENAMES)) expect(normalizePosition(b)).toBe(b);
  });
  it('bảng vị trí theo Site không còn tên cũ, không trùng dòng', () => {
    expect(POSITION_ROWS.filter((r) => normalizePosition(r[1]) !== r[1] || /Claim|^Nhân viên Điều phối/.test(r[1]))).toEqual([]);
    const keys = POSITION_ROWS.map((r) => `${r[0]}|${r[1]}`.toLowerCase());
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
  });
});
