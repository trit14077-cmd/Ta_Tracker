import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEEDBACK_FILTER, EMPTY_FEEDBACK_FILTER, filterFeedback, summarizeFeedback, validateFeedback, type FeedbackItem,
} from '../../shared/feedback.ts';

const mk = (o: Partial<FeedbackItem>): FeedbackItem => ({
  id: 1, created_at: '2026-12-08T08:00:00Z', kind: 'bug', severity: 'low', title: 'T', body: 'B', page: '', status: 'new',
  admin_note: '', handled_at: null, ...o,
});

describe('feedback (Help / Góp ý, 0074)', () => {
  const items = [
    mk({ id: 1, kind: 'bug', severity: 'high', title: 'Không lưu được hồ sơ', author: 'Nguyễn Văn A' }),
    mk({ id: 2, kind: 'suggestion', title: 'Thêm nút xuất Excel', status: 'in_progress' }),
    mk({ id: 3, kind: 'question', title: 'Hỏi về bonus', status: 'done', admin_note: 'Xem tab Bonus' }),
    mk({ id: 4, kind: 'bug', severity: 'high', title: 'Lỗi báo cáo', status: 'wont' }),
  ];

  it('summarizeFeedback đếm theo trạng thái, loại và lỗi nặng chưa xong', () => {
    const s = summarizeFeedback(items);
    expect(s.total).toBe(4);
    expect(s.byStatus).toEqual({ new: 1, in_progress: 1, done: 1, wont: 1 });
    expect(s.byKind).toEqual({ bug: 2, suggestion: 1, question: 1 });
    expect(s.openCritical).toBe(1);
  });

  it('filterFeedback lọc theo loại, trạng thái và tìm không dấu', () => {
    expect(filterFeedback(items, EMPTY_FEEDBACK_FILTER)).toHaveLength(4);
    expect(filterFeedback(items, { ...EMPTY_FEEDBACK_FILTER, kind: 'bug' }).map((i) => i.id)).toEqual([1, 4]);
    expect(filterFeedback(items, { ...EMPTY_FEEDBACK_FILTER, status: 'done' }).map((i) => i.id)).toEqual([3]);
    // mặc định của admin: ẩn Đã xong (id 3)
    expect(filterFeedback(items, DEFAULT_FEEDBACK_FILTER).map((i) => i.id)).toEqual([1, 2, 4]);
    expect(filterFeedback(items, { ...EMPTY_FEEDBACK_FILTER, q: 'khong luu' }).map((i) => i.id)).toEqual([1]);
    expect(filterFeedback(items, { ...EMPTY_FEEDBACK_FILTER, q: 'nguyen van' }).map((i) => i.id)).toEqual([1]);
    expect(filterFeedback(items, { ...EMPTY_FEEDBACK_FILTER, q: 'tab bonus' }).map((i) => i.id)).toEqual([3]);
    expect(filterFeedback(items, { kind: 'bug', status: 'wont', q: '' }).map((i) => i.id)).toEqual([4]);
  });

  it('validateFeedback chặn trống và quá dài, cùng giới hạn với DB', () => {
    expect(validateFeedback({ title: ' ', body: 'x', page: '' })).toBe('Hãy nhập tiêu đề.');
    expect(validateFeedback({ title: 'x', body: '  ', page: '' })).toBe('Hãy mô tả nội dung.');
    expect(validateFeedback({ title: 'a'.repeat(121), body: 'x', page: '' })).toContain('120');
    expect(validateFeedback({ title: 'x', body: 'b'.repeat(4001), page: '' })).toContain('4000');
    expect(validateFeedback({ title: 'x', body: 'y', page: 'p'.repeat(201) })).toContain('200');
    expect(validateFeedback({ title: 'Tiêu đề', body: 'Nội dung', page: 'Ứng viên' })).toBe('');
  });
});
