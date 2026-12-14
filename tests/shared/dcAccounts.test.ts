import { describe, expect, it } from 'vitest';
import { dcHubUrl, hubSlugFromHost, hubStats, weekStart, type DcStaff } from '../../shared/dcHub.ts';
import { isDcOp, parseDcRequest } from '../../supabase/functions/admin-users/dcLogic.ts';

const row = (o: Partial<DcStaff> & { id: number }): DcStaff => ({
  hub_id: 1, emp_code: `E${o.id}`, full_name: 'x', position: 'Picker', rank: '', start_date: '2026-01-01', start_kind: 'hire',
  end_date: null, end_kind: null, end_reason: '', prev_id: null, ...o,
});

describe('trang hub của DC', () => {
  it('tên miền riêng của DC và đầu tuần', () => {
    expect(dcHubUrl('retailhungyen')).toBe('https://retailhungyen.thesupra-masangroup.vn');
    expect(hubSlugFromHost('RetailHungYen.thesupra-masangroup.vn')).toBe('retailhungyen');
    for (const other of [
      'recruitment.thesupra-masangroup.vn', 'tracker.thesupra-masangroup.vn', 'ta-api.thesupra-masangroup.vn', 'thesupra-masangroup.vn',
      'a.b.thesupra-masangroup.vn', 'retailhungyen.example.com', 'ta-tracker.pages.dev', 'localhost',
    ]) expect(hubSlugFromHost(other)).toBeNull();
    expect(weekStart('2026-12-14')).toBe('2026-12-14'); // thứ Hai
    expect(weekStart('2026-12-20')).toBe('2026-12-14'); // Chủ nhật
  });
  it('đếm vào / rời trong tuần và tháng, không tính thăng tiến', () => {
    const all = [
      row({ id: 1, start_date: '2026-12-15' }),
      row({ id: 2, start_date: '2026-12-02', end_date: '2026-12-15', end_kind: 'resign' }),
      row({ id: 3, start_date: '2026-01-01', end_date: '2026-12-16', end_kind: 'promotion' }),
      row({ id: 4, emp_code: 'E3', start_date: '2026-12-16', start_kind: 'promotion', prev_id: 3 }),
    ];
    expect(hubStats(all, 1, '2026-12-17')).toEqual({ active: 2, inWeek: 1, outWeek: 1, inMonth: 2, outMonth: 1 });
  });
});

describe('yêu cầu quản lý tài khoản DC', () => {
  const create = { op: 'dc_create', hub_id: 3, username: ' DC.HungYen ', temp_password: 'matkhau123' };
  it('nhận yêu cầu hợp lệ, tên đăng nhập về chữ thường', () => {
    expect(isDcOp(create)).toBe(true);
    expect(isDcOp({ op: 'create' })).toBe(false);
    expect(parseDcRequest(create)).toEqual({ ok: true, req: { op: 'dc_create', hub_id: 3, username: 'dc.hungyen', temp_password: 'matkhau123' } });
  });
  it('từ chối thiếu DC, mật khẩu ngắn, id sai, op lạ', () => {
    for (const bad of [
      { ...create, hub_id: 0 }, { ...create, temp_password: '123' }, { ...create, username: 'a b' },
      { op: 'dc_reset_password', id: 'x', temp_password: 'matkhau123' },
      { op: 'dc_set_active', id: '00000000-0000-0000-0000-000000000001', active: 'yes' },
      { op: 'dc_delete', id: '00000000-0000-0000-0000-000000000001' },
    ]) expect(parseDcRequest(bad).ok).toBe(false);
  });
});
