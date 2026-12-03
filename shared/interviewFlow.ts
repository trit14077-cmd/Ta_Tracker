/**
 * Tab "Interview Flow" (migration 0052): luồng tuyển dụng chung + ma trận phỏng vấn.
 * Phần thuần (không gọi mạng) để test: dán từ Google Sheets (TSV) → dòng ma trận, gom nhóm bước, tách biểu mẫu.
 */

export type LaneKey = 'reject' | 'recruitment' | 'lm_hrbp' | 'hod' | 'hrbp_cb_hod' | 'hrd';
export type PhaseKey = '' | 'source' | 'screen' | 'interview' | 'offer' | 'prep' | 'day1';
export type MetricKey = '' | 'positions' | 'test' | 'r3' | 'r4';

export interface FlowStep {
  id: number;
  /** Luồng: VH hoặc BO (migration 0054). */
  flow: string;
  step_no: number;
  name: string;
  /** Tên ngắn hiện trên sơ đồ; trống thì dùng name. */
  short_name: string;
  owner: string;
  detail: string;
  sla: string;
  forms: string;
  note: string;
  lane: LaneKey;
  phase: PhaseKey;
  /** Số liệu lấy từ ma trận hiện dưới tên bước trên sơ đồ. */
  metric: MetricKey;
  attach_count: number;
  active: boolean;
}

export type FlowEdgeKind = 'next' | 'alt' | 'reject';
export interface FlowEdge {
  id: number;
  from_id: number;
  to_id: number;
  label: string;
  kind: FlowEdgeKind;
}

export const LANE_KEYS: LaneKey[] = ['reject', 'recruitment', 'lm_hrbp', 'hod', 'hrbp_cb_hod', 'hrd'];
export const LANE_LABELS: Record<LaneKey, string> = {
  reject: 'Từ chối',
  recruitment: 'Recruitment',
  lm_hrbp: 'LM & HRBP',
  hod: 'HOD',
  hrbp_cb_hod: 'HRBP·C&B·HOD',
  hrd: 'HRD',
};
export const PHASE_KEYS: PhaseKey[] = ['source', 'screen', 'interview', 'offer', 'prep', 'day1'];
export const PHASE_LABELS: Record<PhaseKey, string> = {
  '': 'Chưa gán',
  source: 'Nguồn',
  screen: 'Sàng lọc',
  interview: 'Phỏng vấn',
  offer: 'Lương & Offer',
  prep: 'Chuẩn bị nhận việc',
  day1: 'Ngày nhận việc',
};
export const METRIC_KEYS: MetricKey[] = ['', 'positions', 'test', 'r3', 'r4'];
export const METRIC_LABELS: Record<MetricKey, string> = {
  '': 'Không hiện',
  positions: 'Số vị trí',
  test: 'Số vị trí có test',
  r3: 'Số vị trí có vòng 3',
  r4: 'Số vị trí có vòng 4',
};

export const MATRIX_COLUMNS = [
  'flow', 'dept', 'region', 'unit', 'position', 'pic', 'rank',
  'r1_role', 'r2_role', 'r2_assessor', 'test', 'r3_role', 'r3_assessor', 'r4_role', 'r4_assessor',
] as const;
export type MatrixKey = (typeof MATRIX_COLUMNS)[number];

export type MatrixInput = Record<MatrixKey, string>;
export interface MatrixRow extends MatrixInput {
  id: number;
  active: boolean;
}

export const MATRIX_LABELS: Record<MatrixKey, string> = {
  flow: 'Flow',
  dept: 'Dept',
  region: 'Vùng',
  unit: 'Unit',
  position: 'Vị trí',
  pic: 'PIC',
  rank: 'Rank',
  r1_role: 'R1',
  r2_role: 'R2',
  r2_assessor: 'Người đánh giá R2',
  test: 'Test',
  r3_role: 'R3',
  r3_assessor: 'Người đánh giá R3',
  r4_role: 'R4',
  r4_assessor: 'Người đánh giá R4',
};

export const FLOW_LABELS: Record<string, string> = { VH: 'Vận hành (VH)', BO: 'Back office (BO)' };

export function emptyMatrixInput(): MatrixInput {
  return Object.fromEntries(MATRIX_COLUMNS.map((k) => [k, ''])) as MatrixInput;
}

/** Tách TSV theo kiểu Google Sheets: ô có dấu nháy kép có thể chứa tab / xuống dòng; "" là một dấu nháy. */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/\r\n?/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === '\t') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export interface MatrixParseResult {
  rows: MatrixInput[];
  /** Dòng bị bỏ (số dòng trong văn bản dán, đếm từ 1) và lý do. */
  skipped: { line: number; reason: string }[];
}

/**
 * Chuẩn hóa chữ tiếng Việt dán từ Sheets: gộp về NFC rồi bỏ dấu kết hợp còn sót
 * (VD "Giá" + U+0301 bị lặp dấu sắc), để một người không hiện thành hai tên.
 */
export function fixVietnamese(s: string): string {
  return s.normalize('NFC').replace(/[̀-ͯ]+/g, '');
}

const clean = (v: string | undefined): string => fixVietnamese((v ?? '').replace(/\s+/g, ' ')).trim();

/**
 * Dòng đầu là tiêu đề (ô đầu = "Flow") thì bỏ. Thứ tự cột theo MATRIX_COLUMNS (sheet "Interview_Matrix", A:O).
 * Dòng trống bị bỏ im lặng; dòng thiếu Vị trí bị bỏ và báo lý do.
 */
export function parseMatrixPaste(text: string): MatrixParseResult {
  const rows: MatrixInput[] = [];
  const skipped: { line: number; reason: string }[] = [];
  parseTsv(text).forEach((cells, idx) => {
    const line = idx + 1;
    if (cells.every((c) => clean(c) === '')) return;
    if (idx === 0 && clean(cells[0]).toLowerCase() === 'flow') return;
    const rec = emptyMatrixInput();
    MATRIX_COLUMNS.forEach((k, i) => { rec[k] = clean(cells[i]); });
    rec.flow = rec.flow.toUpperCase() || 'VH';
    if (!rec.position) { skipped.push({ line, reason: 'Thiếu Vị trí' }); return; }
    rows.push(rec);
  });
  return { rows, skipped };
}

/** "A; B; C" → ["A","B","C"] (cột Biểu mẫu của một bước). */
export function splitForms(forms: string): string[] {
  return forms.split(/[;\n]/).map((s) => s.trim()).filter(Boolean);
}

/** Số bước kế tiếp khi thêm bước mới cuối luồng (truyền các bước của đúng luồng đó). */
export function nextStepNo(steps: Pick<FlowStep, 'step_no'>[]): number {
  return steps.reduce((m, s) => Math.max(m, s.step_no), 0) + 1;
}

/** Lọc ma trận theo flow / vùng / Dept và chuỗi tìm (không phân biệt hoa thường, bỏ dấu). */
export function filterMatrix(
  rows: MatrixRow[],
  f: { flow: string; region: string; dept: string; q: string },
): MatrixRow[] {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const needle = fold(f.q.trim());
  return rows.filter((r) => {
    if (f.flow && r.flow !== f.flow) return false;
    if (f.region && r.region !== f.region) return false;
    if (f.dept && r.dept !== f.dept) return false;
    if (!needle) return true;
    return fold(MATRIX_COLUMNS.map((k) => r[k]).join(' ')).includes(needle);
  });
}

// ---------------------------------------------------------------- đổi người đánh giá hàng loạt
/** Các ô tên người đánh giá trong ma trận (R1 chỉ có vai trò, không có tên). */
export const ASSESSOR_KEYS = ['r2_assessor', 'r3_assessor', 'r4_assessor'] as const;
export type AssessorKey = (typeof ASSESSOR_KEYS)[number];

/** Chuẩn hóa tên để so: NFC, gộp khoảng trắng, bỏ khoảng trắng đầu cuối. */
export function normalizeName(s: string): string {
  return s.normalize('NFC').replace(/\s+/g, ' ').trim();
}
const nameKey = (s: string) => normalizeName(s).toLocaleLowerCase('vi');

/** Người đánh giá đang có trong ma trận (mọi luồng), kèm số ô có tên đó; nhiều ô nhất trước. */
export function listAssessors(rows: MatrixRow[]): { name: string; count: number }[] {
  const m = new Map<string, { name: string; count: number }>();
  for (const r of rows) {
    for (const k of ASSESSOR_KEYS) {
      const name = normalizeName(r[k]);
      if (!name) continue;
      const e = m.get(nameKey(name));
      if (e) e.count += 1;
      else m.set(nameKey(name), { name, count: 1 });
    }
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'));
}

export interface AssessorReplacePlan {
  from: string;
  to: string;
  /** id các dòng cần đổi, theo từng ô R2 / R3 / R4. */
  ids: Record<AssessorKey, number[]>;
  /** Các dòng bị ảnh hưởng (để xem trước), kèm ô nào có tên. */
  rows: { row: MatrixRow; keys: AssessorKey[] }[];
  cells: number;
}

/**
 * Kế hoạch đổi tên người đánh giá `from` thành `to` trên mọi ô R2 / R3 / R4 (mọi luồng).
 * So tên không phân biệt hoa thường và khoảng trắng thừa; chỉ đổi ô trùng đúng cả tên (không đổi ô ghép "A / B").
 */
export function planAssessorReplace(rows: MatrixRow[], from: string, to: string): AssessorReplacePlan {
  const key = nameKey(from);
  const plan: AssessorReplacePlan = { from: normalizeName(from), to: normalizeName(to), ids: { r2_assessor: [], r3_assessor: [], r4_assessor: [] }, rows: [], cells: 0 };
  if (!key) return plan;
  for (const r of rows) {
    const keys = ASSESSOR_KEYS.filter((k) => nameKey(r[k]) === key);
    if (keys.length === 0) continue;
    for (const k of keys) plan.ids[k].push(r.id);
    plan.rows.push({ row: r, keys });
    plan.cells += keys.length;
  }
  return plan;
}
