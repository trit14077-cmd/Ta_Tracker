// Tab "Help / Góp ý" (migration 0074): nhãn, đếm và lọc phản hồi. Dùng chung giao diện và test.

export const FEEDBACK_KINDS = ['bug', 'suggestion', 'question'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export const FEEDBACK_SEVERITIES = ['low', 'medium', 'high'] as const;
export type FeedbackSeverity = (typeof FEEDBACK_SEVERITIES)[number];
export const FEEDBACK_STATUSES = ['new', 'in_progress', 'done', 'wont'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const KIND_LABELS: Record<FeedbackKind, string> = { bug: 'Báo lỗi', suggestion: 'Góp ý', question: 'Câu hỏi' };
export const SEVERITY_LABELS: Record<FeedbackSeverity, string> = {
  low: 'Nhẹ (không ảnh hưởng việc)',
  medium: 'Ảnh hưởng công việc',
  high: 'Không làm được việc',
};
export const STATUS_LABELS: Record<FeedbackStatus, string> = { new: 'Mới', in_progress: 'Đang xử lý', done: 'Đã xong', wont: 'Không làm' };

export const TITLE_MAX = 120;
export const BODY_MAX = 4000;
export const NOTE_MAX = 2000;
export const PAGE_MAX = 200;

export interface FeedbackItem {
  id: number;
  created_at: string;
  kind: FeedbackKind;
  severity: FeedbackSeverity;
  title: string;
  body: string;
  page: string;
  status: FeedbackStatus;
  admin_note: string;
  handled_at: string | null;
  /** Chỉ có khi admin xem toàn bộ. */
  author?: string;
  author_username?: string;
  handled_by_name?: string;
}

export interface FeedbackFilter {
  kind: '' | FeedbackKind;
  /** 'not_done' = mọi trạng thái trừ Đã xong. */
  status: '' | 'not_done' | FeedbackStatus;
  q: string;
}
export const EMPTY_FEEDBACK_FILTER: FeedbackFilter = { kind: '', status: '', q: '' };
/** Danh sách của admin mở ra là ẩn các phản hồi đã xong. */
export const DEFAULT_FEEDBACK_FILTER: FeedbackFilter = { kind: '', status: 'not_done', q: '' };

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();

export function filterFeedback(items: FeedbackItem[], f: FeedbackFilter): FeedbackItem[] {
  const q = fold(f.q.trim());
  return items.filter((it) => {
    if (f.kind && it.kind !== f.kind) return false;
    if (f.status === 'not_done' ? it.status === 'done' : f.status && it.status !== f.status) return false;
    if (q && !fold(`${it.title} ${it.body} ${it.page} ${it.author ?? ''} ${it.admin_note}`).includes(q)) return false;
    return true;
  });
}

export interface FeedbackSummary {
  total: number;
  byStatus: Record<FeedbackStatus, number>;
  byKind: Record<FeedbackKind, number>;
  /** Lỗi chưa xong (mới + đang xử lý) ở mức "không làm được việc". */
  openCritical: number;
}

export function summarizeFeedback(items: FeedbackItem[]): FeedbackSummary {
  const s: FeedbackSummary = {
    total: items.length,
    byStatus: { new: 0, in_progress: 0, done: 0, wont: 0 },
    byKind: { bug: 0, suggestion: 0, question: 0 },
    openCritical: 0,
  };
  for (const it of items) {
    if (it.status in s.byStatus) s.byStatus[it.status]++;
    if (it.kind in s.byKind) s.byKind[it.kind]++;
    if (it.severity === 'high' && (it.status === 'new' || it.status === 'in_progress')) s.openCritical++;
  }
  return s;
}

/** Kiểm dữ liệu form trước khi gửi (cùng giới hạn với DB). Trả câu báo lỗi hoặc '' nếu hợp lệ. */
export function validateFeedback(input: { title: string; body: string; page: string }): string {
  if (!input.title.trim()) return 'Hãy nhập tiêu đề.';
  if (input.title.trim().length > TITLE_MAX) return `Tiêu đề tối đa ${TITLE_MAX} ký tự.`;
  if (!input.body.trim()) return 'Hãy mô tả nội dung.';
  if (input.body.trim().length > BODY_MAX) return `Nội dung tối đa ${BODY_MAX} ký tự.`;
  if (input.page.length > PAGE_MAX) return `Màn hình liên quan tối đa ${PAGE_MAX} ký tự.`;
  return '';
}
