import { describe, expect, it } from 'vitest';
import type { DcCandidate, DcRequest, DcStaff } from '../../shared/dcHub.ts';
import { interviewOf, periodRows, requestProgress } from '../../shared/dcHubReport.ts';

const staff = (p: Partial<DcStaff> & { id: number }): DcStaff => ({
  hub_id: 1, emp_code: `E${p.id}`, full_name: 'Test', position: 'Picker', rank: '6A', start_date: '2026-10-01', start_kind: 'hire',
  end_date: null, end_kind: null, end_reason: '', prev_id: null, ...p,
});
const cand = (p: Partial<DcCandidate> = {}): DcCandidate => ({
  request: 1, name: 'Test', source: '', r1_date: null, r1_time: '', r1_status: '', r2_date: null, r2_time: '', r2_status: '',
  ob_date: null, ob_status: '', ...p,
});
const request: DcRequest = {
  id: 1, position: 'Picker', rank: '6A', hc: 2, need_by: '2026-12-31', note: '', status: 'approved', decision_note: '',
  created: '2026-12-01', state: 'open',
};

describe('periodRows', () => {
  const rows = [
    staff({ id: 1 }),
    staff({ id: 2, end_date: '2026-12-01', end_kind: 'resign' }),
    staff({ id: 3, start_date: '2026-12-10' }),
    staff({ id: 4, end_date: '2026-11-15', end_kind: 'promotion' }),
    staff({ id: 5, start_date: '2026-11-15', start_kind: 'promotion', prev_id: 4 }),
    staff({ id: 6, hub_id: 2 }),
  ];

  it('đầu kỳ + vào - ra = cuối kỳ, thăng tiến không đổi số người', () => {
    const out = periodRows(rows, 1, 'month', '2026-12-14');
    expect(out.map((p) => p.label)).toEqual(['12/2026', '11/2026', '10/2026']);
    for (const p of out) expect(p.begin + p.hire + p.transferIn - p.quit - p.transferOut).toBe(p.end);
    expect(out[0]).toMatchObject({ begin: 3, hire: 1, quit: 1, end: 3 });
    expect(out[1]).toMatchObject({ begin: 3, end: 3 });
  });

  it('theo tuần, DC chưa có người thì rỗng', () => {
    expect(periodRows(rows, 1, 'week', '2026-12-14')).toHaveLength(8);
    expect(periodRows(rows, 9, 'week', '2026-12-14')).toEqual([]);
  });
});

describe('interviewOf', () => {
  const at = (p: Partial<DcCandidate>) => interviewOf(cand(p), '2026-12-14');
  it('lấy vòng mới nhất', () => {
    expect(at({ r1_status: 'Passed', r2_date: '2026-12-20', r2_time: '09:00' }))
      .toEqual({ date: '2026-12-20', time: '09:00', round: 'R2', result: 'Hẹn phỏng vấn' });
    expect(at({ r1_date: '2026-12-01' }).result).toBe('Chờ kết quả');
    expect(at({ r1_status: 'Failed' }).result).toBe('Không đạt');
    expect(at({ r1_status: 'Passed' }).result).toBe('Đạt vòng 1');
    expect(at({ r2_status: 'Passed' }).result).toBe('Chờ nhận việc');
    expect(at({ r2_status: 'Passed', ob_status: 'Joined' }).result).toBe('Đã nhận việc');
    expect(at({ r2_status: 'Passed', ob_status: 'Noshow' }).result).toBe('Không nhận việc');
  });
});

describe('requestProgress', () => {
  const joined = cand({ r2_status: 'Passed', ob_status: 'Joined' });
  it('đếm theo yêu cầu và suy ra trạng thái', () => {
    expect(requestProgress(request, [], '2026-12-14').status).toBe('Đang tìm CV');
    expect(requestProgress(request, [joined, cand({ request: 9 })], '2026-12-14'))
      .toMatchObject({ cvs: 1, joined: 1, gap: 1, status: 'Đang phỏng vấn' });
    expect(requestProgress(request, [joined, joined], '2026-12-14').status).toBe('Đủ người');
    expect(requestProgress(request, [], '2027-01-05').status).toBe('Quá hạn');
    expect(requestProgress({ ...request, status: 'pending', state: null }, [], '2026-12-14').status).toBe('Chờ duyệt');
    expect(requestProgress({ ...request, state: 'canceled' }, [joined], '2026-12-14').status).toBe('Đã hủy');
  });
});
