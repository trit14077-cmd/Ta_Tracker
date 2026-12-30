// Nhập từ CV: đọc mục 1 bằng quy tắc. Mọi tên, SĐT, email dưới đây là dữ liệu bịa.
import { describe, expect, it } from 'vitest';
import { parseCv, pickCvFiles, repeatedPhones } from '../../shared/cvParse.ts';

const TODAY = new Date(2026, 11, 30);
const parse = (t: string, f = 'cv.pdf') => parseCv(t, f, TODAY);

describe('parseCv', () => {
  it('CV có nhãn đầy đủ', () => {
    const r = parse(`SƠ YẾU LÝ LỊCH
Họ và tên: NGUYỄN VĂN THỬ
Ngày sinh: 5/8/1999   Giới tính: Nam
Điện thoại: 0901 234 567
Email: Thu.Nguyen@Example.com
Địa chỉ: 12 Đường Số 3, Quận 7, TP.HCM
HỌC VẤN
2017 - 2021 Trường Đại học Thử Nghiệm`);
    expect(r.values).toEqual({
      full_name: 'Nguyễn Văn Thử', phone: '901234567', email: 'thu.nguyen@example.com', gender: 'Nam', birth: '05/08/1999',
      education_level: 'Đại học', address: '12 Đường Số 3, Quận 7, TP.HCM',
    });
    expect(r.unsure).toEqual([]);
  });

  it('CV mẫu không nhãn: tên đầu trang, chức danh không bị nhận là tên', () => {
    const r = parse(`Trưởng Nhóm Kho
TRẦN THỊ MẪU
Nhân Viên Kho Vận
+84 912.345.678
mau@example.com
Phường 5, Quận Gò Vấp, TP. Hồ Chí Minh
15/03/2000
Nữ`);
    expect(r.values).toMatchObject({ full_name: 'Trần Thị Mẫu', phone: '912345678', gender: 'Nữ', birth: '15/03/2000' });
    expect(r.unsure).toEqual(expect.arrayContaining(['full_name', 'birth', 'address']));
  });

  it('tên khớp tên file thì chắc chắn', () => {
    expect(parse('Lê Văn Thử\nabc', 'CV_LeVanThu_NVKho.pdf').unsure).not.toContain('full_name');
  });

  it('tiêu đề bắt đầu bằng chữ trùng họ không phải là tên', () => {
    for (const t of ['Hồ Sơ Xin Việc', 'Lý Lịch Cá Nhân', 'Cao Đẳng Kinh Tế', 'Trưởng Phòng Kho', 'Quản Lý Kho']) expect(parse(t).values.full_name).toBe('');
  });

  it('chữ giãn cách và nhãn nằm trên giá trị', () => {
    expect(parse('N G U Y Ễ N  V Ă N  T H Ử').values.full_name).toBe('Nguyễn Văn Thử');
    expect(parse('Ngày sinh\n01/02/1998').values.birth).toBe('01/02/1998');
  });

  it('không đọc được tên trong CV thì lấy từ tên file, đánh dấu cần kiểm', () => {
    const r = parse('', 'CV Phạm Thị Mẫu - Thu kho 2026.pdf');
    expect(r.values.full_name).toBe('Phạm Thị Mẫu');
    expect(r.unsure).toContain('full_name');
  });

  it('nhiều SĐT (người tham chiếu): lấy số đầu, đánh dấu cần kiểm', () => {
    const r = parse('0901234567\nNgười tham chiếu\n0987654321');
    expect(r.values.phone).toBe('901234567');
    expect(r.unsure).toContain('phone');
  });

  it('không nhầm ngày làm việc, CCCD, năm học', () => {
    const r = parse('CCCD: 079099001234\nKinh nghiệm\n01/02/2024 - 03/04/2025\n2015 - 2019');
    expect(r.values.phone).toBe('');
    expect(r.values.birth).toBe('');
  });

  it('ngày sinh dạng chữ và chỉ năm', () => {
    expect(parse('Sinh ngày 15 tháng 8 năm 1999').values.birth).toBe('15/08/1999');
    expect(parse('Năm sinh: 1995').values.birth).toBe('1995');
  });

  it('không suy giới tính từ tên; bằng cấp lấy mức cao nhất trong mục học vấn', () => {
    expect(parse('Trần Thị Mẫu\nViệt Nam').values.gender).toBe('');
    expect(parse('EDUCATION\nTHPT Thử\nCao đẳng Thử').values.education_level).toBe('Cao đẳng');
    expect(parse('Nhân viên tại Đại học Thử').unsure).toContain('education_level');
  });

  it('chữ tổ hợp (NFD) đọc như chữ thường', () => {
    expect(parse('Họ và tên: Đỗ Thị Mẫu\nGiới tính: Nữ'.normalize('NFD')).values).toMatchObject({ full_name: 'Đỗ Thị Mẫu', gender: 'Nữ' });
  });
});

describe('lô nhập', () => {
  it('bỏ file rác, giới hạn số file', () => {
    const r = pickCvFiles(['a.PDF', '~$b.docx', '.DS_Store', 'c.xlsx', 'd.docx', 'e.jpg'].map((name) => ({ name })), 2);
    expect(r.accepted.map((f) => f.name)).toEqual(['a.PDF', 'd.docx']);
    expect(r).toMatchObject({ skipped: 3, over: 1 });
  });
  it('SĐT lặp trong lô: chỉ báo dòng sau', () => {
    expect([...repeatedPhones([{ id: 1, phone: '0901234567' }, { id: 2, phone: '901234567' }, { id: 3, phone: '' }, { id: 4, phone: '' }])]).toEqual([2]);
  });
});
