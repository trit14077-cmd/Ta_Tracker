/**
 * Status -> allowed reasons (Sub_STT) per round. Single source of truth for the form, the validation
 * (server and browser), the seed lists and the "Vì sao mất ứng viên" chart.
 * Statuses and reasons follow the business file "Drop-list (2).xlsx" of 16/12/2026 (migration 0087). The task-20 set
 * (migration 0063) is kept as LEGACY_*: existing records keep their values, but those values are no longer offered.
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

export const NO_CONTACT_REASON = 'Không liên lạc được';

/** Drop-list of each round, in the order of the business file. */
export const ROUND_REASONS: Record<ReasonRound, string[]> = {
  r1: [
    NO_CONTACT_REASON,
    'Trùng dữ liệu / Ứng tuyển nhầm',
    'Thiếu kinh nghiệm / Không đúng ngành nghề',
    'Thiếu kỹ năng / Công cụ bắt buộc',
    'Thiếu bằng cấp / Chứng chỉ hợp lệ',
    'Vượt yêu cầu (Overqualified)',
    'Hồ sơ pháp lý không đáp ứng',
    'Thái độ / Không phù hợp văn hóa',
    'Lịch sử làm việc / Chính sách tái tuyển',
    'Không đáp ứng yêu cầu thể lực / Sức khỏe',
    'Độ tuổi không phù hợp',
    'Không đạt bài test / Hồ sơ sơ sài',
    'Không còn nhu cầu ứng tuyển',
    'Mức lương thấp hơn kỳ vọng',
    'Phúc lợi / Phụ cấp chưa đáp ứng',
    'Không phù hợp loại hợp đồng / Kỳ trả lương',
    'Không làm được xoay ca / Ca đêm',
    'Không tăng ca / Không làm cuối tuần',
    'Không phù hợp môi trường / Tính chất công việc',
    'Khoảng cách quá xa nơi ở',
    'Không có tuyến xe đưa đón',
    'Không thể đi công tác / Luân chuyển',
    'Chưa sẵn sàng nhận việc (Hẹn thời điểm khác)',
    'Đã nhận việc / Offer khác',
    'Lý do cá nhân / Gia đình',
    'Chỉ tham khảo thị trường',
    'Đã đủ định biên',
    'Tạm ngưng / Hủy tuyển dụng',
    'Hồ sơ sơ sài',
    'Định hướng công việc không phù hợp',
    'Định hướng học tập / Nghề nghiệp khác',
    'Lý do cá nhân khác (Từ chối chia sẻ)',
  ],
  r2: [
    NO_CONTACT_REASON,
    'Trùng dữ liệu / Ứng tuyển nhầm',
    'Thiếu kinh nghiệm / Không đúng ngành nghề',
    'Thiếu kỹ năng / Công cụ bắt buộc',
    'Không đạt bài test tay nghề (Xe nâng)',
    'Không đạt bài test tính toán',
    'Không đạt tư duy / Giao tiếp phỏng vấn',
    'Đạt nhưng chọn ứng viên tốt hơn',
    'Thiếu bằng cấp / Chứng chỉ hợp lệ',
    'Vượt yêu cầu (Overqualified)',
    'Hồ sơ pháp lý không đáp ứng',
    'Thái độ / Không phù hợp văn hóa',
    'Lịch sử làm việc / Chính sách tái tuyển',
    'Không đáp ứng tốc độ / Thể lực chạy sản lượng',
    'Vướng chính sách nhân thân',
    'Không đạt mức độ gắn bó / Định hướng',
    'Độ tuổi không phù hợp',
    'Không đạt bài test Excel / Chuyên môn',
    'Hồ sơ sơ sài',
    'Không còn nhu cầu ứng tuyển',
    'Mức lương thấp hơn kỳ vọng',
    'Phúc lợi / Phụ cấp chưa đáp ứng',
    'Không phù hợp loại hợp đồng / Kỳ trả lương',
    'Không làm được xoay ca / Ca đêm',
    'Không tăng ca / Không làm cuối tuần',
    'Không phù hợp môi trường / Tính chất công việc',
    'Khoảng cách quá xa nơi ở',
    'Không có tuyến xe đưa đón',
    'Không thể đi công tác / Luân chuyển',
    'Môi trường nóng / Bốc vác nặng / Chạy sản lượng',
    'Chưa sẵn sàng nhận việc (Hẹn thời điểm khác)',
    'Đã nhận việc / Offer khác',
    'Lý do cá nhân / Gia đình',
    'Chỉ tham khảo thị trường',
    'Đã đủ định biên',
    'Tạm ngưng / Hủy tuyển dụng',
    'Không đến PV / Hủy lịch (Không lý do chính đáng)',
    'Hủy lịch PV do sự cố bất khả kháng',
    'Bỏ về giữa chừng / Từ chối làm bài test',
    'Trải nghiệm đón tiếp chưa tốt',
    'Chậm phản hồi hoặc đổi lịch gấp',
    'Định hướng công việc không phù hợp',
    'Định hướng học tập / Nghề nghiệp khác',
  ],
  ob: [
    NO_CONTACT_REASON,
    'Không đáp ứng yêu cầu thể lực / Sức khỏe',
    'Lịch sử làm việc / Chính sách tái tuyển',
    'Thái độ / Vi phạm trung thực & An ninh',
    'Thiếu hồ sơ pháp lý / Không hoàn tất thủ tục',
    'Chưa đồng ý chính sách thử việc / Thưởng hiệu suất',
    'Phúc lợi / Phụ cấp / BHXH chưa đáp ứng',
    'Môi trường nóng / Vất vả / Chế độ nghỉ ngơi',
    'Không đồng ý chuyển đổi vị trí / Khâu làm việc',
    'Không có tuyến xe / Giờ xe đón không phù hợp',
    'Không đến nhận việc / Dời ngày OB nhiều lần',
    'Tự ý hủy nhận việc — Không chia sẻ lý do',
    'Công ty cũ chưa duyệt nghỉ / Chưa bàn giao xong',
    'Ảnh hưởng từ bạn bè / Người thân đi cùng',
    'Ảnh hưởng từ nhân viên hiện tại',
    'Phân bổ công việc chưa hợp lý',
    'Lý do cá nhân / Gia đình / Sức khỏe đột xuất',
    'Lỗi phối hợp quy trình tiếp nhận',
    'Đã nhận việc / Offer khác',
    'Không đến nhận việc / Hủy lịch (Không lý do chính đáng)',
    'Hủy lịch do sự cố bất khả kháng',
    'Không phù hợp môi trường / Tính chất công việc',
    'Khoảng cách quá xa nơi ở',
    'Chưa sẵn sàng nhận việc (Hẹn thời điểm khác)',
    'Không làm được xoay ca / Ca đêm',
    'Không tăng ca / Không làm cuối tuần',
    'Không thể đi công tác / Luân chuyển',
    'Không có tuyến xe đưa đón',
    'Định hướng học tập / Nghề nghiệp khác',
    'Lý do cá nhân khác (Từ chối chia sẻ)',
  ],
};

/** Attrition_Reason of the business file (the sub reason is no longer used). */
export const ATTRITION_REASONS = [
  'Không đạt thử việc / Hiệu suất kém',
  'Vi phạm nội quy / Sa thải / Không trung thực',
  'Nghỉ ngang không báo trước / Mất liên lạc',
  'Môi trường kho nóng / Bụi / Không an toàn',
  'Quá tải khối lượng / Thời gian nghỉ ngắn',
  'Sắp xếp công việc & Hướng dẫn người mới',
  'Sai lệch mô tả công việc thực tế',
  'Không thích nghi được tính chất công việc',
  'Không theo được cơ chế lương sản lượng / Thử việc',
  'Mức lương thực nhận thấp hơn kỳ vọng',
  'Phúc lợi / BHXH / Phụ cấp chưa đáp ứng',
  'Vấn đề với Quản lý trực tiếp',
  'Môi trường / Đồng nghiệp',
  'Nghỉ theo người quen',
  'Không đáp ứng ca đêm / Xoay ca / Tăng ca',
  'Khoảng cách xa / Chỗ ở / Xe đưa đón',
  'Chấn thương / Bệnh lý / Không đủ thể lực',
  'Lý do cá nhân / Gia đình / Sức khỏe đột xuất',
  'Về quê / Chuyển nơi sinh sống / Đi nước ngoài',
  'Có công việc mới / Quay lại công ty cũ',
  'Định hướng học tập / Nghề nghiệp khác',
  'Lý do cá nhân khác (Từ chối chia sẻ)',
  'Điều chuyển 3 bên trong Tập đoàn',
  'Hết hạn HĐLĐ / HĐ Thực tập sinh',
  'Nghỉ hưu / Qua đời',
];

/** Task-20 reasons (migration 0063): valid on existing records, no longer offered. */
const LEGACY_COMPANY = ['Không đạt chuyên môn', 'Thái độ', 'Độ tuổi', 'Sức khỏe', 'Hợp vị trí khác hơn'];
const LEGACY_CANDIDATE = [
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
export const NO_SHOW_REASON = 'Không đến';

/** New reasons the company decides (R2: only for Failed). */
const NEW_COMPANY = [
  'Trùng dữ liệu / Ứng tuyển nhầm',
  'Thiếu kinh nghiệm / Không đúng ngành nghề',
  'Thiếu kỹ năng / Công cụ bắt buộc',
  'Thiếu bằng cấp / Chứng chỉ hợp lệ',
  'Vượt yêu cầu (Overqualified)',
  'Hồ sơ pháp lý không đáp ứng',
  'Thái độ / Không phù hợp văn hóa',
  'Lịch sử làm việc / Chính sách tái tuyển',
  'Không đáp ứng yêu cầu thể lực / Sức khỏe',
  'Độ tuổi không phù hợp',
  'Không đạt bài test / Hồ sơ sơ sài',
  'Đã đủ định biên',
  'Tạm ngưng / Hủy tuyển dụng',
  'Hồ sơ sơ sài',
  'Không đạt bài test tay nghề (Xe nâng)',
  'Không đạt bài test tính toán',
  'Không đạt tư duy / Giao tiếp phỏng vấn',
  'Đạt nhưng chọn ứng viên tốt hơn',
  'Không đáp ứng tốc độ / Thể lực chạy sản lượng',
  'Vướng chính sách nhân thân',
  'Không đạt mức độ gắn bó / Định hướng',
  'Không đạt bài test Excel / Chuyên môn',
  'Thái độ / Vi phạm trung thực & An ninh',
  'Thiếu hồ sơ pháp lý / Không hoàn tất thủ tục',
  'Lỗi phối hợp quy trình tiếp nhận',
];
/** New reasons for "the candidate did not show up / cannot be reached". */
const NEW_CONTACT = [
  'Không đến PV / Hủy lịch (Không lý do chính đáng)',
  'Không đến nhận việc / Dời ngày OB nhiều lần',
  'Không đến nhận việc / Hủy lịch (Không lý do chính đáng)',
];

const ALL_NEW = [...new Set([...ROUND_REASONS.r1, ...ROUND_REASONS.r2, ...ROUND_REASONS.ob])];

/** Every reason, old and new, by group. Keep public.rr_loss_group (migration 0087) in sync. */
export const COMPANY_REASONS = [...NEW_COMPANY, ...LEGACY_COMPANY];
export const CONTACT_REASONS = [NO_CONTACT_REASON, NO_SHOW_REASON, ...NEW_CONTACT];
export const CANDIDATE_REASONS = [
  ...ALL_NEW.filter((r) => !COMPANY_REASONS.includes(r) && !CONTACT_REASONS.includes(r)),
  ...LEGACY_CANDIDATE,
];

/** The reason that must carry a note (task-20 reason, kept for existing records). */
export const NOTE_REQUIRED_REASON = 'Lý do cá nhân khác';

/** Label used by reports for a lost candidate without a reason. */
export const MISSING_REASON = '(Chưa ghi lý do)';

const pick = (round: ReasonRound, keep: (r: string) => boolean) => ROUND_REASONS[round].filter(keep);
const isCompany = (r: string) => NEW_COMPANY.includes(r);

/** status -> reasons offered. The keys are the statuses offered. A status with an empty list takes no reason. */
export const REASON_RULES: Record<ReasonRound, Record<string, string[]>> = {
  r1: {
    Passed: [],
    Failed: ROUND_REASONS.r1,
    Pending: [],
    KIV: [],
  },
  r2: {
    Passed: [],
    Failed: pick('r2', isCompany),
    Canceled: pick('r2', (r) => !isCompany(r)),
    Pending: [],
    Noshow: [NO_CONTACT_REASON, 'Không đến PV / Hủy lịch (Không lý do chính đáng)', 'Hủy lịch PV do sự cố bất khả kháng'],
  },
  ob: {
    Joined: [],
    Canceled: ROUND_REASONS.ob,
    Noshow: [
      NO_CONTACT_REASON,
      'Không đến nhận việc / Dời ngày OB nhiều lần',
      'Tự ý hủy nhận việc — Không chia sẻ lý do',
      'Không đến nhận việc / Hủy lịch (Không lý do chính đáng)',
      'Hủy lịch do sự cố bất khả kháng',
    ],
    Pending: [],
  },
};

/** Task-20 statuses and reasons that existing records may still hold. */
export const LEGACY_RULES: Record<ReasonRound, Record<string, string[]>> = {
  r1: { Failed: [...LEGACY_COMPANY, ...LEGACY_CANDIDATE], 'Không liên lạc được': [NO_CONTACT_REASON] },
  r2: { Failed: LEGACY_COMPANY, Canceled: LEGACY_CANDIDATE, KIV: [], 'Không liên lạc được': [NO_CONTACT_REASON] },
  ob: { Accepted: [], Canceled: LEGACY_CANDIDATE, Noshow: [NO_SHOW_REASON], 'Không liên lạc được': [NO_CONTACT_REASON] },
};

/** Statuses that count as a lost candidate: the reason is required (form and records-save; Excel import only warns). */
export const REASON_REQUIRED: Record<ReasonRound, string[]> = {
  r1: ['Failed', 'Không liên lạc được'],
  r2: ['Failed', 'Canceled', 'Noshow', 'Không liên lạc được'],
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

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Reasons offered for a status (a retired status keeps its old list), or null when the status is unknown (no rule). */
export function allowedReasons(round: ReasonRound, status: string): string[] | null {
  if (own(REASON_RULES[round], status)) return REASON_RULES[round][status];
  return own(LEGACY_RULES[round], status) ? LEGACY_RULES[round][status] : null;
}

/** Validation: offered reasons plus the task-20 reasons that existing records hold for this status. */
export function acceptedReasons(round: ReasonRound, status: string): string[] | null {
  const offered = allowedReasons(round, status);
  if (offered === null) return null;
  return [...offered, ...(own(LEGACY_RULES[round], status) ? LEGACY_RULES[round][status] : [])];
}

/** Every reason name of one round, offered or legacy. */
export function knownReasons(round: ReasonRound): string[] {
  return [...new Set([...reasonUniverse(round), ...Object.values(LEGACY_RULES[round]).flat()])];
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
