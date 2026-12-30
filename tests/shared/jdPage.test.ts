import { describe, expect, it } from 'vitest';
import { jdLines, matchPosition, parseJd } from '../../shared/jdPage.ts';

describe('parseJd', () => {
  it('đọc JD có tiêu đề đánh số, bỏ mục liên hệ', () => {
    const r = parseJd(['VỊ TRÍ TUYỂN DỤNG: Giám sát kho', 'Địa điểm làm việc: Kho TEST', 'I. MÔ TẢ CÔNG VIỆC', '- Phân ca', '- Yêu cầu nhân viên tuân thủ quy trình',
      'II. YÊU CẦU ỨNG VIÊN:', '1. Tốt nghiệp THPT', 'III. QUYỀN LỢI', '• BHXH', 'Liên hệ', '0900000000'].join('\n'));
    expect(r).toEqual({ title: 'Giám sát kho', place: 'Kho TEST', pay: '', descr: 'Phân ca\nYêu cầu nhân viên tuân thủ quy trình', req: '1. Tốt nghiệp THPT', ben: 'BHXH' });
  });
  it('JD dạng bảng: nhãn một ô, giá trị ở ô sau', () => {
    const r = parseJd('Vị trí\nTrưởng kho\nMức lương\nThỏa thuận\nMô tả công việc\nQuản lý kho');
    expect([r.title, r.pay, r.descr]).toEqual(['Trưởng kho', 'Thỏa thuận', 'Quản lý kho']);
  });
  it('PDF ngắt dòng giữa câu thì nối lại', () => {
    expect(parseJd('Mô tả công việc\n• Soạn hàng theo đơn,\nkiểm đếm số lượng\n• Sắp xếp').descr).toBe('Soạn hàng theo đơn, kiểm đếm số lượng\nSắp xếp');
  });
  it('chữ dựng sẵn hay tổ hợp (NFD) đều đọc được; không nhận ra thì trống', () => {
    expect(parseJd('Mô tả công việc\nABC'.normalize('NFD')).descr).toBe('ABC');
    expect(parseJd('chỉ có vài chữ').descr).toBe('');
  });
});
describe('matchPosition', () => {
  const list = ['Nhân viên Kho', 'Nhân viên Kho Lạnh', 'Kế toán'];
  it('trùng tên, hoặc tên dài nhất nằm trong tiêu đề', () => {
    expect(matchPosition('nhân viên kho', list)).toBe('Nhân viên Kho');
    expect(matchPosition('Nhân viên kho lạnh (Bình Dương)', list)).toBe('Nhân viên Kho Lạnh');
    expect(matchPosition('Bảo vệ', list)).toBe('');
  });
});
it('jdLines bỏ dòng trống và dấu đầu dòng', () => expect(jdLines('- A\n\n• B\nC')).toEqual(['A', 'B', 'C']));
