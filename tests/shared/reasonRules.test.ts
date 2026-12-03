// Task 20: bộ lý do chung 3 nhóm, đổi tên lý do cũ, tự điền, ô bắt buộc trên form.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CANDIDATE_REASONS,
  COMPANY_REASONS,
  CONTACT_REASONS,
  REASON_RENAMES,
  REASON_RULES,
  autoReason,
  reasonGroup,
  reasonUniverse,
  renameReason,
  requiredReasonKeys,
} from '../../shared/reasonRules.ts';
import { applyLegacyImportTransformations } from '../../shared/validation.ts';

const ALL = [...COMPANY_REASONS, ...CANDIDATE_REASONS, ...CONTACT_REASONS];

describe('bộ lý do chung', () => {
  it('mỗi lý do thuộc đúng một nhóm, không trùng tên', () => {
    expect(new Set(ALL).size).toBe(ALL.length);
    expect(ALL.length).toBe(17);
    expect(reasonGroup('Thái độ')).toBe('company');
    expect(reasonGroup('Nhận việc nơi khác')).toBe('candidate');
    expect(reasonGroup('Không đến')).toBe('contact');
    expect(reasonGroup('Xa nhà')).toBeNull();
  });
  it('mọi lý do trong quy tắc đều thuộc bộ chung', () => {
    for (const round of ['r1', 'r2', 'ob'] as const) for (const r of reasonUniverse(round)) expect(ALL).toContain(r);
  });
  it('KIV / Pending / Passed không nhận lý do', () => {
    expect(REASON_RULES.r1.KIV).toEqual([]);
    expect(REASON_RULES.r2.Pending).toEqual([]);
    expect(REASON_RULES.ob.Joined).toEqual([]);
  });
  it('R2 Failed chỉ lý do phía công ty, Canceled chỉ phía ứng viên', () => {
    expect(REASON_RULES.r2.Failed).toEqual(COMPANY_REASONS);
    expect(REASON_RULES.r2.Canceled).toEqual(CANDIDATE_REASONS);
    expect(REASON_RULES.ob.Canceled).toEqual(CANDIDATE_REASONS);
  });
});

describe('đổi tên lý do cũ', () => {
  it('mọi tên cũ trỏ tới một lý do của bộ chung', () => {
    for (const n of Object.values(REASON_RENAMES)) expect(ALL).toContain(n);
  });
  it.each([
    ['Không đáp ứng công việc', 'Không đạt chuyên môn'],
    ['Xa nhà', 'Xa nơi ở'],
    ['Xoay ca', 'Ca xoay'],
    ['Cá nhân', 'Lý do cá nhân khác'],
    ['Bê vác nặng', 'Môi trường làm việc (nóng, bê vác)'],
    ['Thái độ', 'Thái độ'],
    ['constructor', 'constructor'],
  ])('%s → %s', (o, n) => expect(renameReason(o)).toBe(n));
  it('nhập Excel: đổi tên lý do, "Tuyển mới" sang Loại tuyển', () => {
    const t = applyLegacyImportTransformations({ r1_sub_status: ' Xoay ca ', ob_sub_status: 'Tuyển thay thế', hire_type: '' });
    expect(t.r1_sub_status).toBe('Ca xoay');
    expect(t.ob_sub_status).toBe('');
    expect(t.hire_type).toBe('Tuyển thay thế');
  });
  it('migration 0063 dùng đúng bảng đổi tên của reasonRules.ts', () => {
    const sql = readFileSync(new URL('../../supabase/migrations/0063_loss_reasons.sql', import.meta.url), 'utf8');
    const block = sql.slice(sql.indexOf('insert into _reason_ren values'), sql.indexOf('-- ---------- sao lưu'));
    const pairs = [...block.matchAll(/\('([^']+)', '([^']+)'\)/g)].map((m) => [m[1], m[2]]);
    expect(Object.fromEntries(pairs)).toEqual(REASON_RENAMES);
    for (const r of ALL) expect(sql).toContain(`('${r}', `);
  });
});

describe('tự điền và ô bắt buộc', () => {
  it('autoReason', () => {
    expect(autoReason('r1', 'Không liên lạc được')).toBe('Không liên lạc được');
    expect(autoReason('ob', 'Noshow')).toBe('Không đến');
    expect(autoReason('r2', 'Failed')).toBe('');
    expect(autoReason('r2', 'Lạ')).toBe('');
  });
  it('requiredReasonKeys', () => {
    expect(requiredReasonKeys({ r1_status: 'Passed', r2_status: 'Canceled', r2_sub_status: 'Lý do cá nhân khác' }))
      .toEqual(['r2_sub_status', 'r2_note']);
    expect(requiredReasonKeys({ r1_status: 'KIV', ob_status: 'Noshow' })).toEqual(['ob_sub_status']);
    expect(requiredReasonKeys({})).toEqual([]);
  });
});
