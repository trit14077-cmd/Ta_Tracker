// Intern không được xuất/tải file (Excel, CV, tài liệu). Đặt một lần khi đăng nhập (App.tsx), các hàm tải file kiểm tra ở đây.
let blocked = false;
export const setDownloadsBlocked = (v: boolean) => { blocked = v; };
export function assertDownloadAllowed(): void {
  if (blocked) throw new Error('Tài khoản Intern không được xuất hoặc tải file.');
}
