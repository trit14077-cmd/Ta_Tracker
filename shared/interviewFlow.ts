/**
 * Tab "Interview Flow" (migration 0052): luồng tuyển dụng chung + ma trận phỏng vấn.
 * Phần thuần (không gọi mạng) để test: dán từ Google Sheets (TSV) → dòng ma trận, gom nhóm bước, tách biểu mẫu.
 */

export interface FlowStep {
  id: number;
  step_no: number;
  name: string;
  owner: string;
  detail: string;
  sla: string;
  forms: string;
  note: string;
  active: boolean;
}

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

const clean = (v: string | undefined): string => (v ?? '').replace(/\s+/g, ' ').trim();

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

/** Số bước kế tiếp khi thêm bước mới cuối luồng. */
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
