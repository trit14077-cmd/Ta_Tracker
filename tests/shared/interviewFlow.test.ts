// Tab Interview Flow (0052): đọc dữ liệu dán từ Google Sheets, lọc ma trận, và migration có đủ 19 bước.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MATRIX_COLUMNS,
  filterMatrix,
  fixVietnamese,
  listAssessors,
  planAssessorReplace,
  nextStepNo,
  parseMatrixPaste,
  parseTsv,
  splitForms,
  type MatrixRow,
} from '../../shared/interviewFlow.ts';

const SQL = readFileSync(new URL('../../supabase/migrations/0052_interview_flow.sql', import.meta.url), 'utf8');

const line = (...cells: string[]) => cells.join('\t');
const HEADER = line('Flow', 'Dept', 'Region', 'Unit', 'Position', 'PIC', 'Rank', 'R1', 'R2', 'R2 Assessor', 'Test', 'R3', 'R3 Assessor', 'R4', 'R4 Assessor');

describe('parseTsv', () => {
  it('tách tab và xuống dòng, giữ ô trống', () => {
    expect(parseTsv('a\t\tc\nd\te\tf')).toEqual([['a', '', 'c'], ['d', 'e', 'f']]);
  });
  it('ô có nháy kép chứa tab, xuống dòng và nháy kép', () => {
    expect(parseTsv('"x\ty"\t"l1\nl2"\t"he said ""hi"""')).toEqual([['x\ty', 'l1\nl2', 'he said "hi"']]);
  });
  it('chấp nhận CRLF và dòng cuối không có xuống dòng', () => {
    expect(parseTsv('a\tb\r\nc\td')).toEqual([['a', 'b'], ['c', 'd']]);
  });
});

describe('parseMatrixPaste', () => {
  it('bỏ dòng tiêu đề, map đúng cột, dòng ngắn thì phần còn lại để trống', () => {
    const text = [
      HEADER,
      line('VH', 'Ambient Retail', 'Miền Bắc', 'DC Hưng Yên', 'Trưởng kho', 'TA6-T.Thuong', '4A', 'TA/ TAM', 'Trưởng phòng/Vùng', 'Bùi Thị Mai', 'Excel', 'HOD', 'Nguyễn Thị Kim Anh'),
      line('VH', 'Ambient Retail', 'Miền Bắc', 'DC Hưng Yên', 'Nhân viên Kho', 'TA6-T.Thuong', '6A', 'TA', 'DC Admin', 'Chu Thị Ngọc Trâm', 'Tính toán'),
    ].join('\n');
    const { rows, skipped } = parseMatrixPaste(text);
    expect(skipped).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ flow: 'VH', position: 'Trưởng kho', r2_assessor: 'Bùi Thị Mai', test: 'Excel', r3_role: 'HOD', r3_assessor: 'Nguyễn Thị Kim Anh', r4_role: '' });
    expect(rows[1]).toMatchObject({ rank: '6A', r2_role: 'DC Admin', r3_role: '', r4_assessor: '' });
    expect(Object.keys(rows[0])).toEqual([...MATRIX_COLUMNS]);
  });

  it('giữ ô trống ở giữa (R2 Assessor trống nhưng Test có)', () => {
    const { rows } = parseMatrixPaste(line('VH', 'Ambient FMCG', 'Miền Trung', 'TTPP Bình Thuận', 'Thủ kho', 'TA5-M.Khanh', '6A', 'TA', 'Trưởng phòng/Vùng', '', 'Không'));
    expect(rows[0]).toMatchObject({ r2_assessor: '', test: 'Không' });
  });

  it('flow viết thường được chuẩn hóa, flow trống mặc định VH', () => {
    const { rows } = parseMatrixPaste([line('bo', 'IT', 'Miền Nam', 'Head Office', 'Data Platform Administrator'), line('', 'IT', '', '', 'Dev')].join('\n'));
    expect(rows.map((r) => r.flow)).toEqual(['BO', 'VH']);
  });

  it('bỏ dòng thiếu Vị trí và báo số dòng, dòng trống bỏ im lặng', () => {
    const { rows, skipped } = parseMatrixPaste([HEADER, line('VH', 'A', 'B', 'C', ''), '', line('VH', 'A', 'B', 'C', 'Vị trí X')].join('\n'));
    expect(rows).toHaveLength(1);
    expect(skipped).toEqual([{ line: 2, reason: 'Thiếu Vị trí' }]);
  });

  it('gộp khoảng trắng thừa trong ô', () => {
    const { rows } = parseMatrixPaste(line('VH', ' Ambient  Retail ', '', '', ' Trưởng   kho '));
    expect(rows[0].dept).toBe('Ambient Retail');
    expect(rows[0].position).toBe('Trưởng kho');
  });
});

describe('filterMatrix', () => {
  const mk = (over: Partial<MatrixRow>): MatrixRow => ({
    id: 1, active: true, flow: 'VH', dept: 'Ambient Retail', region: 'Miền Bắc', unit: 'DC Hưng Yên', position: 'Trưởng kho', pic: '', rank: '4A',
    r1_role: '', r2_role: '', r2_assessor: '', test: '', r3_role: '', r3_assessor: '', r4_role: '', r4_assessor: '', ...over,
  });
  const rows = [
    mk({ id: 1 }),
    mk({ id: 2, flow: 'BO', dept: 'Finance', region: 'Miền Nam', unit: 'Head Office', position: 'Giám sát Tài chính', r2_assessor: 'Tăng Hà Ngân' }),
  ];
  it('lọc theo flow, vùng, dept', () => {
    expect(filterMatrix(rows, { flow: 'BO', region: '', dept: '', q: '' }).map((r) => r.id)).toEqual([2]);
    expect(filterMatrix(rows, { flow: '', region: 'Miền Bắc', dept: '', q: '' }).map((r) => r.id)).toEqual([1]);
    expect(filterMatrix(rows, { flow: '', region: '', dept: 'Finance', q: '' }).map((r) => r.id)).toEqual([2]);
  });
  it('tìm không phân biệt hoa thường và dấu, cả trong tên người đánh giá', () => {
    expect(filterMatrix(rows, { flow: '', region: '', dept: '', q: 'giam sat tai chinh' }).map((r) => r.id)).toEqual([2]);
    expect(filterMatrix(rows, { flow: '', region: '', dept: '', q: 'TANG HA NGAN' }).map((r) => r.id)).toEqual([2]);
    expect(filterMatrix(rows, { flow: '', region: '', dept: '', q: 'khong co' })).toEqual([]);
  });
});

describe('helper khác', () => {
  it('splitForms tách theo ; và xuống dòng, bỏ ô trống', () => {
    expect(splitForms('Mẫu JD; Email cảm ơn ;; Sheet database\nForm')).toEqual(['Mẫu JD', 'Email cảm ơn', 'Sheet database', 'Form']);
    expect(splitForms('')).toEqual([]);
  });
  it('nextStepNo = số lớn nhất + 1', () => {
    expect(nextStepNo([])).toBe(1);
    expect(nextStepNo([{ step_no: 3 }, { step_no: 19 }, { step_no: 7 }])).toBe(20);
  });
});

describe('migration 0052', () => {
  it('seed đủ 19 bước, đánh số 1..19', () => {
    const block = SQL.slice(SQL.indexOf('insert into public.interview_flow_steps'), SQL.indexOf('alter table public.interview_flow_steps'));
    const nos = [...block.matchAll(/^\s{2}\((\d+), '/gm)].map((m) => Number(m[1]));
    expect(nos).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
  });
  it('cả hai bảng bật RLS, chỉ admin ghi, anon không có quyền', () => {
    for (const t of ['interview_flow_steps', 'interview_matrix']) {
      expect(SQL).toContain(`alter table public.${t} enable row level security`);
      expect(SQL).toContain(`revoke all on public.${t} from anon, authenticated`);
    }
    expect(SQL.match(/app\.is_admin\(\)/g)!.length).toBeGreaterThanOrEqual(5);
  });
  it('cột bảng ma trận khớp danh sách cột TypeScript', () => {
    const body = SQL.slice(SQL.indexOf('create table public.interview_matrix'), SQL.indexOf('create index interview_matrix_lookup'));
    for (const k of MATRIX_COLUMNS) expect(body).toMatch(new RegExp(`^\\s+${k} text`, 'm'));
  });
});

describe('fixVietnamese', () => {
  const A = String.fromCharCode(0x301); // dấu sắc kết hợp
  it('NFC cho chữ tách dấu và bỏ dấu kết hợp bị lặp', () => {
    const nfd = 'Giap Van Thanh'.replace('a', 'a' + A); // "Gia" + dấu sắc rồi "p..." (dạng tách)
    expect(fixVietnamese(nfd)).toBe('Giáp Van Thanh');
    const doubled = 'Giá' + A + 'p Văn'; // "á" đã có dấu rồi thêm dấu sắc nữa
    expect(fixVietnamese(doubled)).toBe('Giáp Văn');
  });
  it('chữ đã chuẩn thì giữ nguyên', () => {
    expect(fixVietnamese('Nguyễn Thị Mi Soa')).toBe('Nguyễn Thị Mi Soa');
  });
  it('dán từ Sheets: hai cách gõ cùng một tên cho ra cùng một chuỗi', () => {
    const a = parseMatrixPaste(['VH', '', '', '', 'Kho', '', '', '', '', 'Giá' + A + 'p Văn Thành'].join('	')).rows[0];
    const b = parseMatrixPaste(['VH', '', '', '', 'Kho', '', '', '', '', 'Giáp Văn Thành'].join('	')).rows[0];
    expect(a.r2_assessor).toBe(b.r2_assessor);
  });
});

describe('migration 0054', () => {
  const SQL54 = readFileSync(new URL('../../supabase/migrations/0054_interview_flow_swimlane.sql', import.meta.url), 'utf8');
  it('seed VH 20 bước đánh số 1..20 và có bước "Yêu cầu tạo mã ghế" ở số 15', () => {
    const block = SQL54.slice(SQL54.indexOf('from (values'), SQL54.indexOf(') as v(step_no'));
    const nos = [...block.matchAll(/^\s{2}\((\d+),\s+'/gm)].map((m) => Number(m[1]));
    expect(nos).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(SQL54).toMatch(/\(15,\s+'Yêu cầu tạo mã ghế'/);
  });
  it('BO thêm bước 20 "Bàn giao trang thiết bị" và có số file đính kèm riêng ở bước 3 và 18', () => {
    expect(SQL54).toContain("'BO', 20, 'Bàn giao trang thiết bị'");
    expect(SQL54).toContain("attach_count = 1 where flow = 'BO' and step_no = 3");
    expect(SQL54).toContain("attach_count = 2 where flow = 'BO' and step_no = 18");
  });
  it('bảng cạnh bật RLS, chỉ admin ghi, anon không có quyền', () => {
    expect(SQL54).toContain('alter table public.interview_flow_edges enable row level security');
    expect(SQL54).toContain('revoke all on public.interview_flow_edges from anon, authenticated');
    expect(SQL54).toContain('using (app.is_admin()) with check (app.is_admin())');
  });
  it('chuẩn hóa NFC cho đủ 14 cột chữ của ma trận', () => {
    for (const k of MATRIX_COLUMNS.filter((c) => c !== 'flow')) {
      expect(SQL54).toContain(`${k} = regexp_replace(normalize(${k}, NFC)`);
    }
  });
});

describe('đổi người đánh giá hàng loạt', () => {
  const mk = (over: Partial<MatrixRow>): MatrixRow => ({
    id: 1, active: true, flow: 'BO', dept: 'Transformation', region: 'Miền Nam', unit: 'Head Office', position: 'Opex Analyst', pic: '', rank: '4C',
    r1_role: 'TA/TAM', r2_role: '', r2_assessor: '', test: '', r3_role: '', r3_assessor: '', r4_role: '', r4_assessor: '', ...over,
  });
  const rows = [
    mk({ id: 1, r2_assessor: 'Nguyễn Thái Dương', r3_assessor: 'Nguyễn Thị Kim Anh' }),
    mk({ id: 2, r2_assessor: 'Nguyễn Thị Kim Anh' }),
    mk({ id: 3, flow: 'VH', r2_assessor: '  nguyễn thị  kim anh ', r4_assessor: 'Nguyễn Thị Kim Anh' }),
    mk({ id: 4, r2_assessor: 'Nguyễn Thị Kim Anh / Filips' }),
    mk({ id: 5, r2_assessor: 'Nguyễn Thị Kim Anh 2' }),
  ];
  it('liệt kê người đánh giá kèm số ô, gộp khoảng trắng và hoa thường', () => {
    const list = listAssessors(rows);
    expect(list[0]).toEqual({ name: 'Nguyễn Thị Kim Anh', count: 4 });
    expect(list.map((p) => p.name)).toContain('Nguyễn Thái Dương');
    expect(list).toHaveLength(4);
  });
  it('chỉ đổi ô trùng đúng tên, ở mọi luồng và mọi vòng R2 / R3 / R4', () => {
    const plan = planAssessorReplace(rows, 'Nguyễn Thị Kim Anh', '  Trần Văn  B ');
    expect(plan.to).toBe('Trần Văn B');
    expect(plan.ids).toEqual({ r2_assessor: [2, 3], r3_assessor: [1], r4_assessor: [3] });
    expect(plan.cells).toBe(4);
    expect(plan.rows.map((r) => [r.row.id, r.keys])).toEqual([[1, ['r3_assessor']], [2, ['r2_assessor']], [3, ['r2_assessor', 'r4_assessor']]]);
  });
  it('tên trống thì không đổi gì', () => {
    expect(planAssessorReplace(rows, '  ', 'X').cells).toBe(0);
  });
});
