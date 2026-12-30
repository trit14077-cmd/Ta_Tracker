// Câu báo lỗi khi máy chủ KHÔNG trả lỗi theo mẫu {error:{message}}: phiên hết hạn (cổng trả 401), hàm sập (502), bị chặn, mất mạng.
export const SESSION_EXPIRED = 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại ở tab mới, rồi quay lại đây thử lại.';
export const NO_CONNECTION = 'Không nhận được trả lời từ máy chủ. Hãy kiểm tra mạng, xem dữ liệu đã được ghi chưa rồi mới thử lại.';
export const serverDown = (status: number) =>
  `Máy chủ đang gặp sự cố (mã ${status}). Hãy đợi một phút, xem dữ liệu đã được ghi chưa rồi mới thử lại.`;
export const refused = (status: number) => `Máy chủ từ chối yêu cầu (mã ${status}). Hãy chụp màn hình gửi Admin.`;

/** status = null: không có phản hồi HTTP (mất mạng, bị trình duyệt chặn). */
export function unexplainedError(fallback: string, status: number | null): string {
  const why = status === null ? NO_CONNECTION : status === 401 ? SESSION_EXPIRED : status >= 500 ? serverDown(status) : refused(status);
  return `${fallback} ${why}`;
}
