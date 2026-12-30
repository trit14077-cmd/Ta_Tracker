// Tab "Trang tuyển dụng" (migration 0134): mọi thao tác qua RPC, máy chủ kiểm quyền 'jd_pages'.
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import { applicationsService } from './applicationsService.ts';
import { JD_MAX, type JdContent, type JdRow, type JdStatus } from '../../../shared/jdPage.ts';

async function rpc<T>(fn: string, args: Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    const status = /^PT\d{3}$/.test(error.code || '') ? Number(error.code.slice(2)) : 500;
    throw new ApiError(status === 500 ? fallback : error.details || fallback, status, error.message || 'ERROR');
  }
  return data as T;
}

export const jdPageService = {
  list: () => rpc<JdRow[]>('jd_pages_list', {}, 'Không tải được danh sách trang tuyển dụng.'),
  get: (id: number) => rpc<JdContent & JdRow>('jd_page_get', { p_id: id }, 'Không mở được trang tuyển dụng.'),
  save: (id: number | null, data: JdContent) => rpc<number>('jd_page_save', { p_id: id, p_data: data }, 'Không lưu được trang tuyển dụng.'),
  setStatus: (id: number, status: JdStatus) => rpc<null>('jd_page_set_status', { p_id: id, p_status: status }, 'Không đổi được trạng thái trang.'),
  remove: (id: number) => rpc<null>('jd_page_delete', { p_id: id }, 'Không xóa được bản nháp.'),
  /** Link gửi ứng viên: mã của người đang lấy link (TA), hoặc của TA tạo trang (Admin). Đơn về đúng TA theo mã này. */
  async link(row: Pick<JdRow, 'code' | 'pic'>): Promise<string> {
    const { url } = await applicationsService.applicationLink(row.pic);
    return `${url}&jd=${row.code}`;
  },
};

/** Thu nhỏ ảnh thành JPEG tối đa 1600px, giảm dần đến khi vừa giới hạn lưu của máy chủ. */
export async function imageToDataUrl(file: File): Promise<string> {
  let img: ImageBitmap;
  try {
    img = await createImageBitmap(file);
  } catch {
    throw new Error('Không đọc được ảnh này. Hãy chọn ảnh JPG hoặc PNG.');
  }
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không đọc được ảnh này. Hãy chọn ảnh JPG hoặc PNG.');
  try {
    for (const [side, quality] of [[1600, 0.8], [1600, 0.65], [1280, 0.65], [960, 0.6], [640, 0.5]] as const) {
      const scale = Math.min(1, side / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      ctx.fillStyle = 'white'; // vùng trong suốt của PNG thành trắng, không thành đen
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/jpeg', quality);
      if (url.length <= JD_MAX.image) return url;
    }
  } finally {
    img.close();
  }
  throw new Error('Ảnh quá lớn. Hãy chọn ảnh khác.');
}
