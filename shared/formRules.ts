// Quy tắc form ứng viên (16/12/2026): R2 đạt thì mở sớm các mục sau, và ô "Phản hồi thư mời" (offer_status) kéo theo OB Status.

/** Phần (FieldDefinition.sectionId) mở ngay khi R2 = Passed. Phần 10 (làm việc & nghỉ việc) không nằm trong nhóm này. */
const R2_PASSED_SECTIONS = [6, 7, 8, 9, 11];

export function openedByR2Pass(sectionId: number, r2Status: unknown): boolean {
  return String(r2Status ?? '').trim() === 'Passed' && R2_PASSED_SECTIONS.includes(sectionId);
}

/** Checklist Workday hiện từ lúc R2 = Passed để lấy thông tin sớm; không nhận việc (Canceled / Noshow) thì ẩn. */
export function wdVisible(c: Record<string, unknown>): boolean {
  const ob = String(c.ob_status ?? '').trim();
  return ob === 'Joined' || (String(c.r2_status ?? '').trim() === 'Passed' && ob !== 'Canceled' && ob !== 'Noshow');
}

/** Đã Joined mà chưa có mã nhân viên: nhắc TA điền, không chặn lưu. */
export function missingEmpId(c: Record<string, unknown>): boolean {
  return String(c.ob_status ?? '').trim() === 'Joined' && !String(c.emp_id ?? '').trim();
}

/** Số ngày thử việc theo Rank, đúng với dữ liệu đã nhập: Rank 6A/6B = 30, Rank 5 trở lên = 60. Rank khác (6C...) để TA tự điền. */
export function defaultProbationDays(rank: unknown): string {
  const r = String(rank ?? '').trim().toUpperCase();
  return /^[1-5]/.test(r) ? '60' : /^6[AB]$/.test(r) ? '30' : '';
}

/** Probation Period sau khi TA sửa form: có OBD thì điền theo Rank nếu ô trống hoặc đang là số tự điền của Rank cũ; số TA tự sửa thì giữ. */
export function autoProbationPeriod(prev: Record<string, string>, next: Record<string, string>): string {
  const cur = String(next.probation_period ?? '').trim();
  if (!String(next.ob_date ?? '').trim() || /^(Canceled|Noshow)$/.test(next.ob_status ?? '')) return next.probation_period ?? '';
  const wasAuto = prev.rank !== next.rank && cur !== '' && cur === defaultProbationDays(prev.rank);
  return cur === '' || wasAuto ? defaultProbationDays(next.rank) || cur : next.probation_period;
}

/**
 * Employment Contract Signed Date = ngày hết thử việc (đúng với toàn bộ hồ sơ cũ). `prevEnd`/`nextEnd`: ngày hết thử việc trước và
 * sau khi sửa form. Điền khi ô trống hoặc đang là ngày tự điền; ngày TA tự sửa thì giữ.
 */
export function autoContractDate(current: string | undefined, prevEnd: string, nextEnd: string): string {
  const cur = String(current ?? '').trim();
  return cur === '' || cur === prevEnd ? nextEnd : cur;
}

/** Mở hồ sơ đã lưu: #41 trống thì điền sẵn ngày hết thử việc, trừ hồ sơ Canceled/Noshow. */
export function contractDateOnOpen(v: Record<string, string>, end: string): string {
  const cur = v.contract_signed_date ?? '';
  return cur.trim() || /^(Canceled|Noshow)$/.test(v.ob_status) ? cur : end;
}

/**
 * Ứng viên rớt thì bước Thử việc bị khóa. Số web tự điền mà chưa lưu (ngày hết thử việc, số ngày thử việc) phải trả về giá trị đã lưu,
 * không thì server tưởng TA sửa bước đã khóa và chặn lưu. Số TA tự gõ khác số tự điền thì giữ nguyên.
 */
export function dropLockedAutofill(values: Record<string, string>, stored: Record<string, unknown>, locked: ReadonlySet<string>, probationEnd: string): Record<string, string> {
  const out: Record<string, string> = {};
  const auto = { contract_signed_date: probationEnd, probation_period: defaultProbationDays(values.rank) };
  for (const [k, v] of Object.entries(auto)) {
    if (locked.has(k) && v && String(values[k] ?? '').trim() === v) out[k] = String(stored[k] ?? '');
  }
  return out;
}

/** OB Status mới khi TA chọn giá trị ở ô offer_status; null = giữ nguyên. */
export function obStatusForOffer(offer: string, currentObStatus: unknown): string | null {
  const ob = String(currentObStatus ?? '').trim();
  let next: string | null = null;
  if (offer === 'Từ chối') next = 'Canceled';
  else if (offer === 'Chờ phản hồi') next = 'Pending';
  // Đồng ý sau khi đã lỡ chọn Từ chối (hoặc chưa có OB Status): về Pending, chờ ngày nhận việc.
  else if (offer === 'Đã accept' && (ob === '' || ob === 'Canceled')) next = 'Pending';
  return next === ob ? null : next;
}

/** Chữ hiển thị của các giá trị lưu. Bản tiếng Anh do lớp i18n dịch từ chữ tiếng Việt này. */
const VALUE_LABELS: Record<string, Record<string, string>> = {
  offer_status: { 'Đã accept': 'Đã đồng ý', 'Từ chối': 'Đã từ chối' },
};

export function valueLabel(fieldKey: string, value: string): string {
  return VALUE_LABELS[fieldKey]?.[value] ?? value;
}
