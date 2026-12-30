import { afterEach, describe, expect, it } from 'vitest';
import { englishTitle, positionEn, registerPositionEn } from '../../shared/positionCatalog.ts';
import { isRankLocked, lookupPositionInfo, positionGroupLabel, sortPositions } from '../../shared/positionMap.ts';
import { AT_SITE_LABEL, ffmPositionOptions, OTHER_LABEL, positionChoices, positionsAtSite, registerSitePositions, sitesOfPosition } from '../../shared/sitePositions.ts';

const ROWS = [
  { site: 'Retail Hưng Yên', position: 'Nhân viên kho', rank: '6A', dept: 'Ambient Retail' },
  { site: 'Retail Hưng Yên', position: 'Tổ phó Nhập - Xuất kho', rank: '6A', dept: 'Ambient Retail' },
  { site: 'FMCG Sóng Thần-Kerry', position: 'Chuyên viên Giám sát Camera', rank: '5B', dept: 'Security' },
  { site: 'HO-HCM', position: 'Trưởng phòng Tuyển dụng', rank: '3C/4A', dept: 'HR' },
];
const LIST = ['Nhân viên Kho', 'Tổ phó Nhập - Xuất kho', 'Chuyên viên Giám sát Camera', 'Trưởng phòng Tuyển dụng'];
afterEach(() => { registerSitePositions([]); registerPositionEn([]); });

describe('chức danh theo Site (bảng FFM)', () => {
  it('chưa nạp FFM thì giữ nguyên cách cũ', () => {
    expect(positionChoices('Retail Hưng Yên', LIST)).toEqual({ options: LIST });
    expect(lookupPositionInfo('Head Office', 'Trưởng phòng Tuyển dụng')?.exact).toBe(false);
  });
  it('chức danh của Site đứng trước, không mất chức danh nào, không phân biệt hoa thường', () => {
    registerSitePositions(ROWS);
    const { options, groupOf } = positionChoices('Retail Hưng Yên', [...LIST].reverse());
    expect([...options].sort()).toEqual([...LIST].sort());
    expect(options.slice(0, 2).sort()).toEqual(['Nhân viên Kho', 'Tổ phó Nhập - Xuất kho']);
    expect(options.map(groupOf!)).toEqual([AT_SITE_LABEL, AT_SITE_LABEL, OTHER_LABEL, OTHER_LABEL]);
  });
  it('tên Site ở hồ sơ khác tên trên FFM vẫn khớp', () => {
    registerSitePositions(ROWS);
    expect(positionsAtSite('Head Office', LIST)).toEqual(['Trưởng phòng Tuyển dụng']);
    expect(positionsAtSite('FMCG Sóng Thần (Kerry)', LIST)).toEqual(['Chuyên viên Giám sát Camera']);
  });
  it('Site chưa có trên FFM hoặc chưa chọn Site: hiện đủ danh sách', () => {
    registerSitePositions(ROWS);
    for (const s of ['', 'Retail Bình Dương 3']) expect(positionChoices(s, LIST)).toEqual({ options: LIST });
  });
  it('điền Dept, Khối, Rank theo FFM khi Hiring Operation không có cặp này', () => {
    registerSitePositions(ROWS);
    expect(lookupPositionInfo('Head Office', 'Trưởng phòng Tuyển dụng')).toMatchObject({ dept: 'HR', unit: 'Khối Văn phòng', ranks: ['3C', '4A'], exact: true });
    expect(lookupPositionInfo('FMCG Sóng Thần (Kerry)', 'Chuyên viên Giám sát Camera')).toMatchObject({ dept: 'Security & Safety', unit: 'Chuỗi Cung ứng', ranks: ['5B'] });
    expect(isRankLocked('FMCG Sóng Thần (Kerry)', 'Chuyên viên Giám sát Camera')).toBe(false);
  });
  it('cặp có trong Hiring Operation thì vẫn theo Hiring Operation', () => {
    const before = lookupPositionInfo('Retail Hưng Yên', 'Trưởng kho');
    registerSitePositions([{ site: 'Retail Hưng Yên', position: 'Trưởng kho', rank: '2A', dept: 'HR' }]);
    expect(lookupPositionInfo('Retail Hưng Yên', 'Trưởng kho')).toEqual(before);
  });
  it('chức danh mới ở kho vào nhóm Chuỗi Cung ứng', () => {
    registerSitePositions(ROWS);
    expect(positionGroupLabel('Tổ phó Nhập - Xuất kho')).toBe('Chuỗi Cung ứng');
    expect(positionGroupLabel('Trưởng phòng Tuyển dụng')).toBe('Khối Văn phòng');
    expect([...sortPositions(LIST)].sort()).toEqual([...LIST].sort());
  });
  it('bảng FFM chọn được chức danh trong Drop-list, không lặp tên khác hoa thường', () => {
    registerSitePositions(ROWS, LIST);
    expect(ffmPositionOptions(['Nhân viên kho'])).toHaveLength(4);
    expect(sitesOfPosition('NHÂN VIÊN KHO')).toEqual(['Retail Hưng Yên']);
  });
});

describe('tên tiếng Anh từ Drop-list', () => {
  it('đứng trước bảng trong code, không có thì về bảng trong code', () => {
    registerPositionEn([{ value: 'Tổ phó Nhập - Xuất kho', label_en: 'Deputy Inbound - Outbound Team Leader' }, { value: 'Thủ Kho', label_en: '' }]);
    expect(positionEn('Tổ phó Nhập - Xuất kho')).toBe('Deputy Inbound - Outbound Team Leader');
    expect(positionEn('Thủ Kho')).toBe('Warehouse Keeper');
    expect(englishTitle('Lưu')).toBeUndefined();
  });
});
