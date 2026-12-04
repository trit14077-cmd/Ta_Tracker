import { describe, expect, it } from 'vitest';
import {
  addPersonal, compactFilters, countActive, EMPTY_FILTERS, expandFilters, MAX_PERSONAL_FILTERS, parseStore, removePersonal,
  renamePersonal, toSaved, type PersonalStore,
} from '../../frontend/src/services/savedFiltersLogic.ts';

const empty: PersonalStore = { items: [], default: null };

describe('savedFilters (task 29)', () => {
  it('compactFilters chỉ giữ ô có giá trị, đúng kiểu', () => {
    expect(compactFilters({ pic: 'A', site: '', dup: false, archived: true, foo: 'x', stuck: 'bad', loss: 'company' }))
      .toEqual({ pic: 'A', archived: true, loss: 'company' });
    expect(countActive({ pic: 'A', rehire: true })).toBe(2);
  });

  it('expandFilters điền ô trống', () => {
    expect(expandFilters({ r1_status: 'Pending' })).toEqual({ ...EMPTY_FILTERS, r1_status: 'Pending' });
  });

  it('thêm / trùng tên / tối đa 10', () => {
    let s = addPersonal(empty, '  R1  Pending ', { r1_status: 'Pending' }, 'id', 'desc', 'a') as PersonalStore;
    expect(s.items[0].name).toBe('R1 Pending');
    expect(addPersonal(s, 'r1 pending', {}, 'id', 'desc', 'b')).toMatch(/Đã có/);
    expect(addPersonal(s, '  ', {}, 'id', 'desc', 'b')).toMatch(/Nhập tên/);
    for (let i = 1; i < MAX_PERSONAL_FILTERS; i++) s = addPersonal(s, `F${i}`, {}, 'id', 'desc', `x${i}`) as PersonalStore;
    expect(s.items).toHaveLength(10);
    expect(addPersonal(s, 'F11', {}, 'id', 'desc', 'z')).toMatch(/Tối đa 10/);
  });

  it('đổi tên, xóa bỏ luôn mặc định', () => {
    let s = addPersonal(empty, 'A', {}, 'id', 'desc', 'a') as PersonalStore;
    s = addPersonal(s, 'B', {}, 'id', 'desc', 'b') as PersonalStore;
    expect(renamePersonal(s, 'a', 'B')).toMatch(/Đã có/);
    s = renamePersonal(s, 'a', 'A2') as PersonalStore;
    expect(s.items[0].name).toBe('A2');
    s = removePersonal({ ...s, default: 'p:a' }, 'a');
    expect(s.default).toBeNull();
    expect(toSaved(s)).toEqual([{ key: 'p:b', name: 'B', shared: false, filters: {}, sortBy: 'id', sortDir: 'desc' }]);
  });

  it('parseStore chịu dữ liệu hỏng', () => {
    expect(parseStore(null)).toEqual(empty);
    expect(parseStore({ items: [{ id: '', name: 'x' }, { id: 'a', name: 'A', filters: { pic: 'P', bad: 1 }, sortDir: 'asc' }], default: 'p:a' }))
      .toEqual({ items: [{ id: 'a', name: 'A', filters: { pic: 'P' }, sortBy: 'id', sortDir: 'asc' }], default: 'p:a' });
  });
});
