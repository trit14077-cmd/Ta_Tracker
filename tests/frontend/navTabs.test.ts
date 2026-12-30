import { describe, expect, it } from 'vitest';
import { canSeeTab, SELECTABLE_TABS, staffKind } from '../../frontend/src/lib/navTabs.ts';

describe('navTabs', () => {
  it('phân loại Admin, TA, Intern theo role và mã PIC', () => {
    expect(staffKind({ role: 'admin', pic_code: null })).toBe('admin');
    expect(staffKind({ role: 'pic', pic_code: 'TA3-Thang' })).toBe('ta');
    expect(staffKind({ role: 'pic', pic_code: 'Intern23-NM.Linh' })).toBe('intern');
  });
  it('allowed_tabs NULL thấy hết; có danh sách thì chỉ tab trong đó (Hướng dẫn, Góp ý luôn hiện)', () => {
    expect(canSeeTab({ role: 'pic', allowed_tabs: null }, 'ffm')).toBe(true);
    expect(canSeeTab({ role: 'pic', allowed_tabs: ['candidates'] }, 'ffm')).toBe(false);
    expect(canSeeTab({ role: 'pic', allowed_tabs: ['candidates'] }, 'candidates')).toBe(true);
    expect(canSeeTab({ role: 'pic', allowed_tabs: [] }, 'help')).toBe(true);
    expect(canSeeTab({ role: 'admin', allowed_tabs: ['candidates'] }, 'ffm')).toBe(true);
  });
  it('Intern chưa tick gì thì chỉ thấy bộ tab cơ bản; Admin tick thì theo danh sách', () => {
    const intern = { role: 'pic' as const, pic_code: 'Intern23-NM.Linh' };
    expect(canSeeTab({ ...intern, allowed_tabs: null }, 'interview_flow')).toBe(true);
    expect(canSeeTab({ ...intern, allowed_tabs: null }, 'ffm')).toBe(false);
    expect(canSeeTab({ ...intern, allowed_tabs: ['ffm'] }, 'ffm')).toBe(true);
  });
  it('danh sách chọn không có tab chỉ dành cho Admin', () => {
    const ids = SELECTABLE_TABS.map((t) => t.id);
    for (const adminOnly of ['import_excel', 'dc_hub', 'droplist', 'users', 'rehire']) expect(ids).not.toContain(adminOnly);
  });
});

describe('quyền Trang tuyển dụng', () => {
  it('chỉ Admin và người được tick mới thấy', () => {
    expect(canSeeTab({ role: 'pic', allowed_tabs: null }, 'jd_pages')).toBe(false);
    expect(canSeeTab({ role: 'pic', pic_code: 'Intern23-NM.Linh', allowed_tabs: null }, 'jd_pages')).toBe(false);
    expect(canSeeTab({ role: 'pic', allowed_tabs: ['jd_pages'] }, 'jd_pages')).toBe(true);
    expect(canSeeTab({ role: 'admin', allowed_tabs: null }, 'jd_pages')).toBe(true);
  });
});

describe('quyền xem Data raw của Attrition', () => {
  it('mặc định TA không thấy, phải tick riêng; Admin luôn thấy', () => {
    expect(canSeeTab({ role: 'pic', allowed_tabs: null }, 'attrition_raw')).toBe(false);
    expect(canSeeTab({ role: 'pic', allowed_tabs: ['ffm'] }, 'attrition_raw')).toBe(false);
    expect(canSeeTab({ role: 'pic', allowed_tabs: ['ffm', 'attrition_raw'] }, 'attrition_raw')).toBe(true);
    expect(canSeeTab({ role: 'admin', allowed_tabs: null }, 'attrition_raw')).toBe(true);
  });
});
