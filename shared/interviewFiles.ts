/** File đính kèm của bước Interview Flow (migration 0055): kiểm tra file, đặt đường dẫn lưu, hiển thị cỡ. Phần thuần, để test. */

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const FILE_BUCKET = 'interview-flow';
export const ALLOWED_EXTENSIONS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'txt', 'png', 'jpg', 'jpeg'];
export const FILE_ACCEPT = ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(',');

export interface FlowFile {
  id: number;
  step_id: number;
  name: string;
  path: string;
  size: number;
  mime: string;
}

export const extensionOf = (name: string): string => {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i + 1).toLowerCase();
};

/** null = hợp lệ, ngược lại là lý do từ chối. */
export function validateFile(f: { name: string; size: number }): string | null {
  if (!ALLOWED_EXTENSIONS.includes(extensionOf(f.name))) return `Chỉ nhận file ${ALLOWED_EXTENSIONS.join(', ')}.`;
  if (f.size <= 0) return 'File rỗng.';
  if (f.size > MAX_FILE_BYTES) return 'File quá lớn (tối đa 10 MB).';
  return null;
}

/** Tên an toàn cho khóa Storage: bỏ dấu, chỉ giữ chữ-số . _ -. */
export function safeFileName(name: string): string {
  const ext = extensionOf(name);
  const base = ext ? name.slice(0, name.length - ext.length - 1) : name;
  const clean = base
    .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'file';
  return ext ? `${clean}.${ext}` : clean;
}

export const storagePath = (stepId: number, uid: string, name: string): string => `${stepId}/${uid}-${safeFileName(name)}`;

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Số file theo bước. */
export function countByStep(files: Pick<FlowFile, 'step_id'>[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const f of files) m.set(f.step_id, (m.get(f.step_id) ?? 0) + 1);
  return m;
}
