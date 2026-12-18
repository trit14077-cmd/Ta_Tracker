/**
 * Checklist quy trình Workday (WD) cho mỗi ứng viên đã Joined.
 * Thứ tự và tên bước lấy từ báo cáo "Lịch sử quy trình" của Workday (Hire_Process_Status_Report) và tài liệu 02 (BU HRBP).
 * Tên Quy trình / Bước trùng 100% với dropdown wd_process / wd_step để các cột cũ vẫn dùng chung giá trị.
 *
 * NGUỒN SỰ THẬT KÉP: danh sách này phải khớp bảng wd_step_catalog trong migration 0051_wd_steps.sql
 * (tests/shared/wdFlow.test.ts so sánh hai bên). Hàm summarizeWd phải cho cùng kết quả với app.wd_refresh trong SQL.
 */

export const WD_STEP_STATUSES = ['In-Progress', 'Done', 'Cut-off'] as const;
export type WdStepStatus = (typeof WD_STEP_STATUSES)[number];

export interface WdStage {
  id: 1 | 2 | 3 | 4;
  name: string;
  hint: string;
}

export const WD_STAGES: WdStage[] = [
  { id: 1, name: 'Khởi tạo Hire', hint: 'Tạo sự kiện Thuê mới, thông tin cá nhân, giấy tờ, phân công tổ chức, hợp đồng, thử việc' },
  { id: 2, name: 'Duyệt đãi ngộ', hint: 'Đề xuất lương, rồi các cấp phê duyệt' },
  { id: 3, name: 'Việc cần làm của nhân viên và Manager', hint: 'Lịch làm việc, thiết lập hội nhập, cập nhật thông tin trong Workday' },
  { id: 4, name: 'Hoàn tất hội nhập', hint: 'Duy trì hợp đồng, phúc lợi, các việc của phòng ban' },
];

export interface WdStepDef {
  key: string;
  stage: WdStage['id'];
  /** Thứ tự toàn cục (1..N), dùng để chọn "bước hiện tại". */
  ord: number;
  process: string;
  step: string;
  /** Bên xử lý bước này (dùng làm gợi ý cho ô "Chờ ai"). */
  owner: string;
  /** Bước cốt lõi: tất cả bước này xong (hoặc Cut-off) thì ứng viên mới được coi là Done. */
  core: boolean;
}

const d = (key: string, stage: WdStage['id'], ord: number, process: string, step: string, owner: string, core = false): WdStepDef =>
  ({ key, stage, ord, process, step, owner, core });

export const WD_STEPS: WdStepDef[] = [
  // Giai đoạn 1: khởi tạo Hire
  d('hire', 1, 1, 'Thuê tuyển', 'Thuê tuyển', 'BU HR/TA', true),
  d('wd_account', 1, 2, 'Thuê tuyển', 'Dịch vụ: Tạo tài khoản Workday', 'Hệ thống'),
  d('personal_info', 1, 3, 'Thay đổi thông tin cá nhân', 'Thay đổi thông tin cá nhân', 'Nhân viên'),
  d('personal_info_review', 1, 4, 'Thay đổi thông tin cá nhân', 'Phê duyệt bởi BU HRBP hoặc Talent Aquisition Partner (TA)', 'BU HRBP/TA'),
  d('id_doc', 1, 5, 'Sửa giấy tờ tùy thân do chính phủ cấp', 'Sửa giấy tờ tùy thân do chính phủ cấp', 'Nhân viên'),
  d('id_doc_review', 1, 6, 'Sửa giấy tờ tùy thân do chính phủ cấp', 'Xem lại sự kiện sửa giấy tờ tùy thân do chính phủ cấp', 'Group COE'),
  d('questionnaire', 1, 7, 'Thuê tuyển', 'Hoàn thành bảng câu hỏi', 'Nhân viên'),
  d('org_assignment', 1, 8, 'Thuê tuyển', 'Thay đổi chỉ định tổ chức', 'BU HR', true),
  // Giai đoạn 2: duyệt đãi ngộ
  d('comp_propose', 2, 9, 'Đề xuất lương thưởng cho quy trình tuyển dụng', 'Đề xuất lương thưởng cho quy trình tuyển dụng', 'BU HR/TA'),
  d('comp_review', 2, 10, 'Đề xuất lương thưởng cho quy trình tuyển dụng', 'Đánh giá lương thưởng cho quy trình tuyển dụng', 'BU HR'),
  d('comp_head', 2, 11, 'Đề xuất lương thưởng cho quy trình tuyển dụng', 'Phê duyệt bởi Head of Category/Location/Function', 'Head of Category/Location/Function'),
  d('comp_hrbp', 2, 12, 'Đề xuất lương thưởng cho quy trình tuyển dụng', 'Phê duyệt bởi BU HRBP RANK 2+', 'BU HRBP Rank 2+'),
  d('comp_hrd', 2, 13, 'Đề xuất lương thưởng cho quy trình tuyển dụng', 'Phê duyệt bởi BU HRD', 'BU HRD'),
  d('contract', 2, 14, 'Thuê tuyển', 'Duy trì hợp đồng của nhân viên', 'Group COE', true),
  d('probation', 2, 15, 'Thuê tuyển', 'Thêm khoảng thời gian thử việc', 'BU HR', true),
  d('pay_group', 2, 16, 'Thuê tuyển', 'Chỉ định nhóm lương', 'BU HR', true),
  // Giai đoạn 3: việc cần làm của nhân viên và Manager
  d('schedule', 3, 17, 'Thuê tuyển', 'Chỉ định lịch trình làm việc', 'Manager'),
  d('onboarding_setup', 3, 18, 'Thiết lập đào tạo nhập môn', 'Thiết lập đào tạo nhập môn', 'Manager'),
  d('otp', 3, 19, 'Thuê tuyển', 'Yêu cầu khoản thanh toán một lần', 'Group COE'),
  d('upd_personal', 3, 20, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Update Personal Information Change', 'Nhân viên'),
  d('upd_dependent', 3, 21, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Update Dependent Information', 'Nhân viên'),
  d('upd_education', 3, 22, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Update Education', 'Nhân viên'),
  d('emergency_contact', 3, 23, 'Đào tạo nhập môn', 'Thay đổi người liên hệ khẩn cấp', 'Nhân viên'),
  d('photo', 3, 24, 'Đào tạo nhập môn', 'Thay đổi ảnh của tôi', 'Nhân viên'),
  d('payment_method', 3, 25, 'Đào tạo nhập môn', 'Quản lý lựa chọn thanh toán', 'Nhân viên'),
  d('review_docs', 3, 26, 'Đào tạo nhập môn', 'Xem lại tài liệu', 'Nhân viên'),
  d('add_contact', 3, 27, 'Thuê tuyển', 'Nhiệm vụ cần làm: Bổ sung thông tin liên hệ', 'Nhân viên'),
  // Giai đoạn 4: hoàn tất hội nhập
  d('maintain_contract', 4, 28, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Maintain Contract - Edit', 'Group COE'),
  d('benefits', 4, 29, 'Đào tạo nhập môn', 'Thay đổi lựa chọn phúc lợi', 'Nhân viên'),
  d('hide_check', 4, 30, 'Thuê tuyển', 'Dịch vụ: Ẩn điểm kiểm tra dữ liệu cho hệ thống bên thứ ba', 'Hệ thống'),
  d('sec_gate', 4, 31, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Bộ phận An ninh: Cập nhật danh sách nhân viên ra vào cổng', 'Bộ phận An ninh'),
  d('meals', 4, 32, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Bộ phận Hành chính: Đặt suất ăn cho nhân viên mới', 'Bộ phận Hành chính'),
  d('training_qa', 4, 33, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Bộ phận Đào tạo: QA, SHE', 'Bộ phận Đào tạo'),
  d('badge', 4, 34, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Chuẩn bị bảng tên cho nhân viên mới', 'Bộ phận Hành chính'),
  d('orientation', 4, 35, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Group orientation (mission, values, Masan culture)', 'Bộ phận Đào tạo'),
  d('workday_guide', 4, 36, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Hướng dẫn sử dụng hệ thống Workday (bảng chấm công, nghỉ phép, đánh giá hiệu suất)', 'Bộ phận Đào tạo'),
  d('meet_manager', 4, 37, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Trao đổi, gặp gỡ quản lý trực tiếp', 'Manager'),
];

export const WD_STEP_BY_KEY: Record<string, WdStepDef> = Object.fromEntries(WD_STEPS.map((s) => [s.key, s]));

/** Một dòng đã lưu của ứng viên (chỉ có dòng khi TA đã chọn trạng thái; không có dòng = chưa bắt đầu). */
export interface WdStepRow {
  step_key: string;
  status: WdStepStatus;
  pending_at: string;
  note: string;
  started_at?: string | null;
  done_at?: string | null;
  updated_at?: string | null;
}

export interface WdSummary {
  /** '' = chưa có dòng nào (không đụng tới các cột WD cũ). */
  status: '' | WdStepStatus;
  process: string;
  step: string;
  pending_at: string;
  stage: WdStage['id'] | null;
  done: number;
  inProgress: number;
  cutOff: number;
  total: number;
}

const isTerminal = (st: WdStepStatus | undefined): boolean => st === 'Done' || st === 'Cut-off';

/**
 * Tóm tắt trạng thái WD của một ứng viên từ các dòng checklist. PHẢI giống app.wd_refresh trong migration 0100.
 *  - Có bước In-Progress: In-Progress, bước hiện tại = bước In-Progress có thứ tự nhỏ nhất, chờ ai = ô "Chờ ai" của bước đó.
 *  - Không có bước In-Progress nhưng còn bước cốt lõi chưa xong: In-Progress, bước hiện tại = bước cốt lõi kế tiếp.
 *  - Mọi bước cốt lõi đã Done hoặc Cut-off: Cut-off nếu dòng có thứ tự lớn nhất là Cut-off, ngược lại Done (bước hiện tại = bước đó). Sửa ở 0100.
 */
export function summarizeWd(rows: readonly Pick<WdStepRow, 'step_key' | 'status' | 'pending_at'>[]): WdSummary {
  const known = rows.filter((r) => WD_STEP_BY_KEY[r.step_key]);
  const base = {
    done: known.filter((r) => r.status === 'Done').length,
    inProgress: known.filter((r) => r.status === 'In-Progress').length,
    cutOff: known.filter((r) => r.status === 'Cut-off').length,
    total: WD_STEPS.length,
  };
  if (known.length === 0) return { status: '', process: '', step: '', pending_at: '', stage: null, ...base };
  const byKey = new Map(known.map((r) => [r.step_key, r]));
  const byOrd = [...known].sort((a, b) => WD_STEP_BY_KEY[a.step_key].ord - WD_STEP_BY_KEY[b.step_key].ord);

  const open = byOrd.find((r) => r.status === 'In-Progress');
  if (open) {
    const def = WD_STEP_BY_KEY[open.step_key];
    return { status: 'In-Progress', process: def.process, step: def.step, pending_at: open.pending_at || '', stage: def.stage, ...base };
  }
  const nextCore = WD_STEPS.find((def) => def.core && !isTerminal(byKey.get(def.key)?.status));
  if (nextCore) {
    return { status: 'In-Progress', process: nextCore.process, step: nextCore.step, pending_at: '', stage: nextCore.stage, ...base };
  }
  const last = WD_STEP_BY_KEY[byOrd[byOrd.length - 1].step_key];
  const cut = byOrd[byOrd.length - 1].status === 'Cut-off';
  return { status: cut ? 'Cut-off' : 'Done', process: last.process, step: last.step, pending_at: '', stage: last.stage, ...base };
}

/** Các bước đứng trước `stepKey` cần chuyển Done khi chọn bước đó: chưa đánh dấu hoặc đang In-Progress. Cut-off giữ nguyên. */
export function wdStepsToDoneBefore(rows: Readonly<Record<string, { status: string } | undefined>>, stepKey: string): string[] {
  const me = WD_STEPS.find((d) => d.key === stepKey);
  if (!me) return [];
  return WD_STEPS.filter((d) => d.ord < me.ord && (!rows[d.key] || rows[d.key]?.status === 'In-Progress')).map((d) => d.key);
}

// Tên bước TA gõ bên Sheet mà không trùng chữ với checklist.
const STEP_ALIAS: Record<string, string> = {
  'Hợp đồng của nhân viên': 'contract',
  'Sửa dữ liệu bổ sung: Employee Contract Data': 'contract',
};

/** Khoá checklist của một bước theo tên ghi trong bảng; null = checklist không có bước này. */
export function wdStepKey(process: string, step: string): string | null {
  const same = WD_STEPS.filter((d) => d.step === step);
  return (same.find((d) => d.process === process) ?? same[0])?.key ?? STEP_ALIAS[step] ?? null;
}

export type WdAutoKey = 'wd_status' | 'wd_process' | 'wd_step' | 'pending_at';

export interface WdTableEdit {
  done: string[];
  cutOff: string[];
  one: { key: string; status: WdStepStatus; pending_at?: string } | null;
  clear: string[];
  /** Ô ghi thẳng vào hồ sơ, sau khi đã lưu checklist. */
  patch: Record<string, string>;
}

/** Chọn một trong 4 ô tóm tắt ở bảng Follow WD (hồ sơ đã có checklist) thì phải ghi gì. `shown` là 3 ô đang hiện. */
export function planWdTableEdit(
  rows: readonly WdStepRow[],
  shown: { status: string; process: string; step: string },
  field: WdAutoKey,
  value: string,
): WdTableEdit {
  const plan: WdTableEdit = { done: [], cutOff: [], one: null, clear: [], patch: {} };
  const by = new Map(rows.map((r) => [r.step_key, r]));
  const map = Object.fromEntries(by);
  const sum = summarizeWd(rows);
  const curKey = wdStepKey(shown.process, shown.step) ?? wdStepKey(sum.process, sum.step);
  const cur = WD_STEPS.find((d) => d.key === curKey);

  if (field === 'wd_step') {
    const target = WD_STEPS.find((d) => d.key === wdStepKey(shown.process, value));
    if (!target) return { ...plan, patch: { wd_step: value } };
    plan.done = wdStepsToDoneBefore(map, target.key);
    plan.one = { key: target.key, status: 'In-Progress' };
    // Chọn lùi lại (sửa bấm nhầm): bỏ dấu đang làm của bước vừa bị thay, trừ khi bước đó có ghi chú.
    const old = cur && by.get(cur.key);
    if (cur && cur.ord > target.ord && old?.status === 'In-Progress' && !old.note) plan.clear = [cur.key];
    return plan;
  }
  if (field === 'wd_process' || !cur) return { ...plan, patch: { [field]: value } };

  if (field === 'pending_at') {
    const st = by.get(cur.key)?.status;
    if (shown.status !== 'In-Progress' || (st && st !== 'In-Progress')) return { ...plan, patch: { pending_at: value } };
    plan.one = { key: cur.key, status: 'In-Progress', pending_at: value };
  } else if (value === 'In-Progress') {
    plan.done = wdStepsToDoneBefore(map, cur.key);
    plan.one = { key: cur.key, status: 'In-Progress' };
  } else if (value === 'Done') {
    plan.done = WD_STEPS.filter((d) => {
      const st = by.get(d.key)?.status;
      if (d.key === cur.key) return true;
      return (d.ord < cur.ord || d.core || st === 'In-Progress') && st !== 'Done' && st !== 'Cut-off';
    }).map((d) => d.key);
  } else if (value === 'Cut-off') {
    plan.cutOff = rows.filter((r) => r.status === 'In-Progress').map((r) => r.step_key);
    if (!plan.cutOff.length && by.get(cur.key)?.status !== 'Done') plan.cutOff = [cur.key];
    // Checklist chỉ tự ra Cut-off khi mọi bước đều Cut-off, nên ghi thêm ô tổng cho đúng như đã chọn.
    plan.patch = { wd_status: 'Cut-off', wd_process: shown.process, wd_step: shown.step, pending_at: '' };
  }
  return plan;
}
