/**
 * Status -> allowed reasons (Sub_STT) per round. Single source of truth for the form, the validation
 * (server and browser), the seed lists, the data migration 0063 and the "Vì sao mất ứng viên" chart.
 * Task 20 (approved 03/12/2026): one shared reason list for R1, R2 and Onboard, in 3 groups.
 */

export type ReasonRound = 'r1' | 'r2' | 'ob';

export const REASON_FIELD: Record<ReasonRound, { status: string; sub: string; note: string; label: string }> = {
  r1: { status: 'r1_status', sub: 'r1_sub_status', note: 'r1_note', label: 'R1' },
  r2: { status: 'r2_status', sub: 'r2_sub_status', note: 'r2_note', label: 'R2' },
  ob: { status: 'ob_status', sub: 'ob_sub_status', note: 'ob_note', label: 'Onboard' },
};

export type ReasonGroup = 'company' | 'candidate' | 'contact';

/** Group labels, in display order. */
export const REASON_GROUP_LABEL: Record<ReasonGroup, string> = {
  company: 'Công ty không chọn',
  candidate: 'Ứng viên từ chối',
  contact: 'Mất liên lạc',
};

export const COMPANY_REASONS = ['Không đạt chuyên môn', 'Thái độ', 'Độ tuổi', 'Sức khỏe', 'Hợp vị trí khác hơn'];
export const CANDIDATE_REASONS = [
  'Lương',
  'Phụ cấp, chế độ',
  'Xa nơi ở',
  'Ca xoay',
  'Môi trường làm việc (nóng, bê vác)',
  'Công việc đi lại nhiều',
  'Định hướng nghề nghiệp',
  'Gia đình',
  'Nhận việc nơi khác',
  'Lý do cá nhân khác',
];
export const NO_CONTACT_REASON = 'Không liên lạc được';
export const NO_SHOW_REASON = 'Không đến';
export const CONTACT_REASONS = [NO_CONTACT_REASON, NO_SHOW_REASON];

/** The reason that must carry a note (so it can be split into new reasons later). */
export const NOTE_REQUIRED_REASON = 'Lý do cá nhân khác';

/** Label used by reports for a lost candidate without a reason. */
export const MISSING_REASON = '(Chưa ghi lý do)';

/** status -> allowed reasons. A status with an empty list takes no reason. */
export const REASON_RULES: Record<ReasonRound, Record<string, string[]>> = {
  r1: {
    Passed: [],
    // R1 has no "Canceled": a candidate who declines at screening is recorded as Failed.
    Failed: [...COMPANY_REASONS, ...CANDIDATE_REASONS],
    Pending: [],
    KIV: [],
    'Không liên lạc được': [NO_CONTACT_REASON],
  },
  r2: {
    Passed: [],
    Failed: COMPANY_REASONS,
    Canceled: CANDIDATE_REASONS,
    Pending: [],
    KIV: [],
    'Không liên lạc được': [NO_CONTACT_REASON],
  },
  ob: {
    Accepted: [],
    Joined: [],
    Canceled: CANDIDATE_REASONS,
    Noshow: [NO_SHOW_REASON],
    Pending: [],
    'Không liên lạc được': [NO_CONTACT_REASON],
  },
};

/** Statuses that count as a lost candidate: the reason is required (form and records-save; Excel import only warns). */
export const REASON_REQUIRED: Record<ReasonRound, string[]> = {
  r1: ['Failed', 'Không liên lạc được'],
  r2: ['Failed', 'Canceled', 'Không liên lạc được'],
  ob: ['Canceled', 'Noshow', 'Không liên lạc được'],
};

/** Old reason name (legacy data and the pre-task-20 lists) -> new name. Used by Excel import and migration 0063. */
export const REASON_RENAMES: Record<string, string> = {
  'Không đáp ứng công việc': 'Không đạt chuyên môn',
  'Đổi vị trí': 'Hợp vị trí khác hơn',
  'Vị trí phù hợp': 'Hợp vị trí khác hơn',
  'Mức lương': 'Lương',
  'Phụ cấp': 'Phụ cấp, chế độ',
  'Chế độ': 'Phụ cấp, chế độ',
  'Xa nhà': 'Xa nơi ở',
  'Xoay ca': 'Ca xoay',
  'Môi trường': 'Môi trường làm việc (nóng, bê vác)',
  'Môi trường nóng': 'Môi trường làm việc (nóng, bê vác)',
  'Bê vác nặng': 'Môi trường làm việc (nóng, bê vác)',
  'Công việc bê vác nhiều': 'Môi trường làm việc (nóng, bê vác)',
  'Đi lại nhiều': 'Công việc đi lại nhiều',
  'Công việc di chuyển nhiều': 'Công việc đi lại nhiều',
  'Định hướng': 'Định hướng nghề nghiệp',
  'Cá nhân': 'Lý do cá nhân khác',
  'Cá nhân khác': 'Lý do cá nhân khác',
};

/** New name of an old reason (unknown names are returned unchanged). */
export function renameReason(name: string): string {
  return Object.prototype.hasOwnProperty.call(REASON_RENAMES, name) ? REASON_RENAMES[name] : name;
}

/** Group of a reason, or null for an unknown name. */
export function reasonGroup(name: string): ReasonGroup | null {
  if (COMPANY_REASONS.includes(name)) return 'company';
  if (CANDIDATE_REASONS.includes(name)) return 'candidate';
  if (CONTACT_REASONS.includes(name)) return 'contact';
  return null;
}

/** Ordered list of every reason of one round (for the seed list). */
export function reasonUniverse(round: ReasonRound): string[] {
  const seen: string[] = [];
  for (const list of Object.values(REASON_RULES[round])) for (const r of list) if (!seen.includes(r)) seen.push(r);
  return seen;
}

/** Allowed reasons for a status, or null when the status is unknown (no rule). */
export function allowedReasons(round: ReasonRound, status: string): string[] | null {
  const rules = REASON_RULES[round];
  return Object.prototype.hasOwnProperty.call(rules, status) ? rules[status] : null;
}

/** Form keys that must be filled for the current values: the reason of a lost candidate, the note of "Lý do cá nhân khác". */
export function requiredReasonKeys(values: Record<string, unknown>): string[] {
  const keys: string[] = [];
  for (const round of Object.keys(REASON_FIELD) as ReasonRound[]) {
    const { status, sub, note } = REASON_FIELD[round];
    if (REASON_REQUIRED[round].includes(String(values[status] ?? ''))) keys.push(sub);
    if (String(values[sub] ?? '') === NOTE_REQUIRED_REASON) keys.push(note);
  }
  return keys;
}

/** The reason filled in automatically for a status that has exactly one ("Không liên lạc được", Noshow), else ''. */
export function autoReason(round: ReasonRound, status: string): string {
  const allowed = allowedReasons(round, status);
  return allowed && allowed.length === 1 ? allowed[0] : '';
}
