// Task 37 (phần 4): Thông báo + Đơn ứng tuyển trên điện thoại (frontend/src/mobile/noticesLogic.ts).
import { describe, expect, it } from 'vitest';
import { addSeen, applicationPrefill, buildNotices, timeAgo, unreadCount, type NoticesInput } from '../../frontend/src/mobile/noticesLogic.ts';
import { translateAll } from '../../frontend/src/i18nNew.ts';

const NOW = new Date(2026, 11, 4, 10, 0, 0); // 04/12/2026 10:00 giờ máy

const base = (over: Partial<NoticesInput> = {}): NoticesInput => ({
  now: NOW,
  alerts: null,
  stuck: null,
  stuckLabel: (s) => (s === 'r1_wait_r2' ? 'Đạt R1 chờ R2' : s),
  rehire: null,
  apps: null,
  isAdmin: false,
  ...over,
});

describe('timeAgo', () => {
  it('phút, giờ, hôm qua, ngày', () => {
    expect(timeAgo(new Date(2026, 11, 4, 9, 59, 40).toISOString(), NOW)).toBe('Vừa xong');
    expect(timeAgo(new Date(2026, 11, 4, 9, 48).toISOString(), NOW)).toBe('12 phút trước');
    expect(timeAgo(new Date(2026, 11, 4, 7, 0).toISOString(), NOW)).toBe('3 giờ trước');
    expect(timeAgo(new Date(2026, 11, 3, 23, 0).toISOString(), NOW)).toBe('Hôm qua');
    expect(timeAgo(new Date(2026, 11, 2, 8, 0).toISOString(), NOW)).toBe('02/12');
    expect(timeAgo('', NOW)).toBe('');
    expect(timeAgo('xx', NOW)).toBe('');
  });
});

describe('buildNotices', () => {
  it('không có dữ liệu thì rỗng', () => {
    expect(buildNotices(base())).toEqual([]);
  });

  it('kẹt → quá hạn → sắp đến hạn → đơn mới → không tuyển lại → cần xử lý', () => {
    const list = buildNotices(base({
      stuck: { today: '2026-12-04', stuck: 7, items: [{ full_name: 'Phạm Quốc Huy', candidate_code: 'IT1', state: 'r1_wait_r2', days: 21 }] },
      alerts: {
        counts: { overdue: 1, due_soon: 1, passed_no_hr: 2, missing_docs: 1 },
        overdue: [{ id: 5, title: 'Gọi lại', due: '2026-12-01', due_time: '', candidate_id: 9, candidate_code: 'IT9' }],
        due_soon: [{ id: 6, title: 'PV R1', due: '2026-12-04', due_time: '09:00', candidate_id: null, candidate_code: '' }],
      },
      apps: [
        { id: 3, full_name: 'Bùi Văn Tài', created_at: new Date(2026, 11, 4, 9, 48).toISOString() },
        { id: 2, full_name: 'Ngô Thị Yến', created_at: new Date(2026, 11, 4, 9, 0).toISOString() },
        { id: 1, full_name: 'Lý Minh Khoa', created_at: new Date(2026, 11, 3, 9, 0).toISOString() },
      ],
      rehire: { pending: 2, reviewed: [{ id: 8, record_id: 11, candidate_code: 'IT11', full_name: 'A', status: 'rejected', review_note: 'Sai người', reviewed_at: '' }] },
      isAdmin: true,
    }));
    expect(list.map((n) => n.key)).toEqual([
      'stuck:2026-12-04:7', 'task:5:overdue', 'task:6:soon', 'apps:3:3', 'rehire-pending:2', 'rehire:8:rejected', 'todo:1:2',
    ]);
    expect(list[0]).toMatchObject({ title: '7 hồ sơ đang kẹt quá ngưỡng', sub: 'Lâu nhất: Phạm Quốc Huy, Đạt R1 chờ R2 21 ngày', action: { kind: 'stuck' } });
    expect(list[1]).toMatchObject({ sub: 'Quá hạn 01/12 · IT9', action: { kind: 'candidate', id: 9 } });
    expect(list[2]).toMatchObject({ sub: 'Hạn 04/12 09:00', time: '09:00', action: { kind: 'desktop' } });
    expect(list[3]).toMatchObject({ title: '3 đơn ứng tuyển mới', sub: 'Bùi Văn Tài, Ngô Thị Yến, …', time: '12 phút trước', action: { kind: 'applications' } });
    expect(list[4].action).toEqual({ kind: 'approvals' });
    expect(list[5]).toMatchObject({ title: 'Đề xuất không tuyển lại bị từ chối', sub: 'A · IT11 · Sai người', action: { kind: 'candidate', id: 11 } });
    expect(list[6]).toMatchObject({ title: '3 hồ sơ cần xử lý', sub: '1 Offer thiếu giấy tờ, 2 đạt R2 chưa có thông tin nhân sự' });
  });

  it('TA: đề xuất chờ duyệt không bấm được; khóa đổi khi số đổi', () => {
    const a = buildNotices(base({ rehire: { pending: 1, reviewed: [] } }));
    expect(a[0]).toMatchObject({ sub: 'Đang chờ Admin duyệt', action: { kind: 'none' } });
    const b = buildNotices(base({ rehire: { pending: 2, reviewed: [] } }));
    expect(a[0].key).not.toBe(b[0].key);
  });
});

describe('đã đọc', () => {
  it('đếm chưa đọc, thêm khóa không trùng và giữ tối đa', () => {
    const items = buildNotices(base({ rehire: { pending: 1, reviewed: [] }, stuck: { today: 'd', stuck: 1, items: [] } }));
    expect(unreadCount(items, new Set())).toBe(2);
    expect(unreadCount(items, new Set([items[0].key]))).toBe(1);
    expect(addSeen(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
    expect(addSeen(['a', 'b', 'c'], ['d'], 3)).toEqual(['b', 'c', 'd']);
  });
});

describe('applicationPrefill', () => {
  const sites = [
    { site: 'Quang Hanh', location: 'Quảng Ninh', region: 'Bắc' },
    { site: 'Củ Chi', location: 'TP.HCM', region: 'Nam' },
    { site: 'Hóc Môn', location: 'TP.HCM', region: 'Nam' },
  ];
  const app = { full_name: 'Bùi Văn Tài', phone: '0901', email: ' a@b.vn ', area: '', position: 'nhân viên kho', note: '' };
  it('vị trí khớp tên (không phân biệt hoa thường), email gửi kèm', () => {
    const r = applicationPrefill(app, sites, ['Nhân viên kho', 'Thủ kho']);
    expect(r.values).toEqual({ full_name: 'Bùi Văn Tài', phone: '0901', position: 'Nhân viên kho' });
    expect(r.extra).toEqual({ email: 'a@b.vn' });
  });
  it('khu vực: trùng Site, hoặc Tỉnh chỉ có 1 Site; Tỉnh nhiều Site thì để TA chọn', () => {
    expect(applicationPrefill({ ...app, area: 'củ chi' }, sites, []).values.site).toBe('Củ Chi');
    expect(applicationPrefill({ ...app, area: 'Quảng Ninh' }, sites, []).values.site).toBe('Quang Hanh');
    expect(applicationPrefill({ ...app, area: 'TP.HCM' }, sites, []).values.site).toBeUndefined();
    expect(applicationPrefill({ ...app, note: 'Có xe máy' }, sites, []).extra.experience_summary).toBe('Có xe máy');
  });
});

describe('tiếng Anh cho câu có số', () => {
  it('mẫu câu mới', () => {
    expect(translateAll('12 phút trước')).toBe('12 min ago');
    expect(translateAll('3 chưa đọc')).toBe('3 unread');
    expect(translateAll('Mới · 12')).toBe('New · 12');
    expect(translateAll('2 đơn ứng tuyển online mới')).toBe('2 new online applications');
    expect(translateAll('7 hồ sơ đang kẹt quá ngưỡng')).toBe('7 candidates stuck past the limit');
    expect(translateAll('Hạn 04/12 09:00 · IT1')).toBe('Due 04/12 09:00 · IT1');
  });
});

describe('nhắc việc (0103)', () => {
  it('lên đầu danh sách, có bản dịch', () => {
    const [n] = buildNotices(base({ nudges: [{ id: 7, from: 'Thắng', overdue: 2, stuck: 3, created_at: new Date(2026, 11, 4, 9, 48).toISOString() }] }));
    expect(n).toMatchObject({ key: 'nudge:7', title: 'Thắng nhắc bạn xử lý công việc', sub: 'Việc quá hạn: 2 · Hồ sơ kẹt: 3', time: '12 phút trước', action: { kind: 'stuck' } });
    expect(translateAll(n.title)).toBe('Thắng reminds you to handle your work');
    expect(translateAll(n.sub)).toBe('Overdue tasks: 2 · Stuck profiles: 3');
  });
});
