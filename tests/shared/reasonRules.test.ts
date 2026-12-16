// Task 20: bộ lý do chung 3 nhóm, đổi tên lý do cũ, tự điền, ô bắt buộc trên form.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ATTRITION_REASONS,
  CANDIDATE_REASONS,
  ROUND_REASONS,
  acceptedReasons,
  allowedReasons,
  knownReasons,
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

describe('bộ lý do theo Drop-list 16/12', () => {
  it('đủ số lý do như file, lý do nào cũng gắn với ít nhất một trạng thái', () => {
    for (const [round, n] of [['r1', 32], ['r2', 43], ['ob', 30]] as const) {
      expect(ROUND_REASONS[round]).toHaveLength(n);
      expect([...reasonUniverse(round)].sort()).toEqual([...ROUND_REASONS[round]].sort());
    }
    expect(ATTRITION_REASONS).toHaveLength(25);
  });
  it('mỗi lý do (mới và cũ) thuộc đúng một nhóm', () => {
    expect(new Set(ALL).size).toBe(ALL.length);
    for (const round of ['r1', 'r2', 'ob'] as const) for (const r of knownReasons(round)) expect(ALL).toContain(r);
    expect(reasonGroup('Đã đủ định biên')).toBe('company');
    expect(reasonGroup('Khoảng cách quá xa nơi ở')).toBe('candidate');
    expect(reasonGroup('Không đến PV / Hủy lịch (Không lý do chính đáng)')).toBe('contact');
    expect(reasonGroup('Nhận việc nơi khác')).toBe('candidate');
    expect(reasonGroup('Xa nhà')).toBeNull();
  });
  it('trạng thái được chọn đúng như file', () => {
    expect(Object.keys(REASON_RULES.r1)).toEqual(['Passed', 'Failed', 'Pending', 'KIV']);
    expect(Object.keys(REASON_RULES.r2)).toEqual(['Passed', 'Failed', 'Canceled', 'Pending', 'Noshow']);
    expect(Object.keys(REASON_RULES.ob)).toEqual(['Joined', 'Canceled', 'Noshow', 'Pending']);
  });
  it('R2 Failed là lý do phía công ty, Canceled là phần còn lại', () => {
    expect(REASON_RULES.r2.Failed).toContain('Đã đủ định biên');
    expect(REASON_RULES.r2.Failed).not.toContain('Mức lương thấp hơn kỳ vọng');
    expect(REASON_RULES.r2.Canceled).toContain('Mức lương thấp hơn kỳ vọng');
    expect(REASON_RULES.r2.Canceled).not.toContain('Đã đủ định biên');
  });
  it('hồ sơ cũ: trạng thái và lý do cũ vẫn hợp lệ, nhưng không còn được mời chọn', () => {
    expect(acceptedReasons('r2', 'Canceled')).toContain('Lương');
    expect(allowedReasons('r2', 'Canceled')).not.toContain('Lương');
    expect(allowedReasons('r2', 'KIV')).toEqual([]);
    expect(allowedReasons('ob', 'Accepted')).toEqual([]);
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
  });
});

describe('tự điền và ô bắt buộc', () => {
  it('autoReason', () => {
    expect(autoReason('r1', 'Không liên lạc được')).toBe('Không liên lạc được');
    expect(autoReason('ob', 'Noshow')).toBe('');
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
