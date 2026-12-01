import { describe, expect, it } from 'vitest';
import type { FlowEdge, FlowStep, LaneKey, MatrixRow, MetricKey, PhaseKey } from '../../shared/interviewFlow.ts';
import { flowCounts, layoutFlow, metricText, routePath, wrapLabel } from '../../shared/interviewSwimlane.ts';

// Dữ liệu seed của migration 0054 (VH 20 bước), đối chiếu với bản export SVG của app cũ.
const VH_SEED: [string, LaneKey, PhaseKey, MetricKey, number][] = [
  ['Tiếp nhận yêu cầu tuyển dụng', 'recruitment', 'source', '', 0],
  ['Tạo nguồn', 'recruitment', 'source', '', 3],
  ['Phỏng vấn vòng 1', 'recruitment', 'screen', 'positions', 2],
  ['Từ chối ứng viên', 'reject', 'screen', '', 1],
  ['Sắp xếp phỏng vấn', 'recruitment', 'interview', '', 3],
  ['Theo dõi tham gia PV', 'recruitment', 'interview', '', 1],
  ['Phỏng vấn vòng 2', 'lm_hrbp', 'interview', 'positions', 2],
  ['Kiểm tra năng lực', 'recruitment', 'interview', 'test', 1],
  ['Phỏng vấn vòng 3', 'hod', 'interview', 'r3', 3],
  ['Đề xuất lương', 'recruitment', 'offer', '', 1],
  ['Thống nhất đề xuất lương', 'hrbp_cb_hod', 'offer', '', 2],
  ['Điều chỉnh / đề xuất lại', 'recruitment', 'offer', '', 2],
  ['Phê duyệt đề xuất lương', 'hrd', 'offer', '', 2],
  ['Offer', 'recruitment', 'offer', '', 3],
  ['Yêu cầu tạo mã ghế', 'recruitment', 'prep', '', 0],
  ['Nhập thông tin nhân sự & gửi email', 'recruitment', 'prep', '', 4],
  ['Duy trì kết nối với ứng viên', 'recruitment', 'prep', '', 2],
  ['Chào đón nhân sự mới & thu hồ sơ', 'recruitment', 'day1', '', 3],
  ['Ký hợp đồng thử việc', 'recruitment', 'day1', '', 0],
  ['Nhân sự mới đến bộ phận làm việc', 'recruitment', 'day1', '', 0],
];

function buildSteps(flow: string, withHandover: boolean): FlowStep[] {
  const rows = [...VH_SEED];
  if (withHandover) rows.splice(19, 0, ['Bàn giao trang thiết bị', 'recruitment', 'day1', '', 0]);
  return rows.map(([name, lane, phase, metric, attach], i) => ({
    id: (flow === 'VH' ? 100 : 200) + i + 1, flow, step_no: i + 1, name, short_name: name, owner: '', detail: '', sla: '',
    forms: '', note: '', lane, phase, metric, attach_count: attach, active: true,
  }));
}

const SPECIAL: [number, number, string, FlowEdge['kind']][] = [
  [3, 5, 'Đạt', 'next'], [3, 4, 'Không đạt', 'reject'], [7, 8, 'Đạt', 'next'], [7, 4, '', 'reject'],
  [8, 9, 'Đạt', 'next'], [8, 4, '', 'reject'], [9, 10, 'Đạt', 'next'], [9, 4, '', 'reject'],
  [11, 13, 'Đồng ý', 'next'], [11, 12, 'Không đồng ý', 'alt'], [13, 14, 'Đạt', 'next'],
];
function buildEdges(steps: FlowStep[]): FlowEdge[] {
  const id = (no: number) => steps.find((s) => s.step_no === no)!.id;
  return SPECIAL.map(([f, t, label, kind], i) => ({ id: i + 1, from_id: id(f), to_id: id(t), label, kind }));
}

const counts = { positions: 160, test: 119, r3: 59, r4: 20 };
const vhSteps = buildSteps('VH', false);
const vh = layoutFlow(vhSteps, buildEdges(vhSteps), counts);
const paths = (l: typeof vh) => l.edges.map((e) => e.d);

describe('layoutFlow VH (đối chiếu export app cũ)', () => {
  it('kích thước và 6 làn', () => {
    expect(vh.width).toBe(990);
    expect(vh.height).toBe(1366);
    expect(vh.lanes.map((l) => [l.x, l.w, l.h])).toEqual([[46, 128, 1358], [174, 162, 1358], [336, 162, 1358], [498, 162, 1358], [660, 162, 1358], [822, 162, 1358]]);
  });

  it('vị trí ô: bước n ở hàng n, đúng làn', () => {
    const at = (no: number) => vh.nodes.find((n) => n.stepNo === no)!;
    expect([at(1).x, at(1).y, at(1).w, at(1).h]).toEqual([180, 100, 150, 46]);
    expect([at(4).x, at(4).y, at(4).w]).toEqual([52, 280, 116]);
    expect([at(7).x, at(7).y]).toEqual([342, 460]);
    expect([at(9).x, at(9).y]).toEqual([504, 580]);
    expect([at(11).x, at(11).y]).toEqual([666, 700]);
    expect([at(13).x, at(13).y]).toEqual([828, 820]);
    expect([at(20).x, at(20).y]).toEqual([180, 1240]);
  });

  it('lớp CSS: hl cho ô có số liệu, rej cho ô từ chối, alt cho ô nhánh phụ', () => {
    const cls = (no: number) => vh.nodes.find((n) => n.stepNo === no)!.cls;
    expect([cls(3), cls(7), cls(8), cls(9)]).toEqual(['hl', 'hl', 'hl', 'hl']);
    expect(cls(4)).toBe('rej');
    expect(cls(12)).toBe('alt');
    expect(cls(5)).toBe('');
  });

  it('nhãn dưới tên bước lấy từ ma trận', () => {
    const sub = (no: number) => vh.nodes.find((n) => n.stepNo === no)!.sub;
    expect([sub(3), sub(7), sub(8), sub(9), sub(5)]).toEqual(['160 vị trí', '160 vị trí', '119 có test', '59 có vòng 3', '']);
  });

  it('ngắt dòng tên giống app cũ', () => {
    const lines = (no: number) => vh.nodes.find((n) => n.stepNo === no)!.lines.map((l) => l.text);
    expect(lines(1)).toEqual(['Tiếp nhận yêu cầu', 'tuyển dụng']);
    expect(lines(4)).toEqual(['Từ chối ứng', 'viên']);
    expect(lines(16)).toEqual(['Nhập thông tin nhân', 'sự & gửi email']);
    expect(lines(18)).toEqual(['Chào đón nhân sự mới', '& thu hồ sơ']);
    expect(lines(2)).toEqual(['Tạo nguồn']);
  });

  it('đường nối khớp tọa độ của app cũ', () => {
    const p = paths(vh);
    expect(p).toContain('M255,266L255,339'); // 3 → 5 đi thẳng qua hàng của bước 4
    expect(p).toContain('M255,446L255,449.5Q255,453 258.5,453L414,453Q417,453 417,456L417,459'); // 6 → 7
    expect(p).toContain('M417,506L417,509.5Q417,513 413.5,513L258,513Q255,513 255,516L255,519'); // 7 → 8
    expect(p).toContain('M741,746L741,806Q741,813 748,813L900,813Q903,813 903,816L903,819'); // 11 → 13 (Đồng ý)
    expect(p).toContain('M741,746L741,749.5Q741,753 737.5,753L258,753Q255,753 255,756L255,759'); // 11 → 12 (Không đồng ý)
    expect(p).toContain('M255,806L255,809.5Q255,813 258.5,813L900,813Q903,813 903,816L903,819'); // 12 → 13 (ngầm)
    expect(p).toContain('M255,86L255,99'); // Bắt đầu → 1
    expect(p).toContain('M255,1286L255,1299'); // 20 → Kết thúc
  });

  it('cạnh từ chối: trục dọc x=170 từ bước 3 đến bước 9, mũi tên vào bước 4', () => {
    const p = paths(vh);
    expect(p).toContain('M180,243H170');
    expect(p).toContain('M342,483H170');
    expect(p).toContain('M180,543H170');
    expect(p).toContain('M504,603H170');
    expect(p).toContain('M170,243V603');
    expect(p).toContain('M170,303H168');
  });

  it('hình thoi sau các bước 3, 7, 8, 9, 11, 13', () => {
    expect(vh.diamonds.map((d) => d.d)).toEqual([
      'M255,265L262,271L255,277L248,271Z',
      'M417,505L424,511L417,517L410,511Z',
      'M255,565L262,571L255,577L248,571Z',
      'M579,625L586,631L579,637L572,631Z',
      'M741,745L748,751L741,757L734,751Z',
      'M903,865L910,871L903,877L896,871Z',
    ]);
  });

  it('nhãn cạnh', () => {
    const l = vh.labels.map((x) => [x.text, x.x, x.y, x.anchor, x.red]);
    expect(l).toContainEqual(['Đạt', 267, 306, 'start', false]);
    expect(l).toContainEqual(['Đạt', 336, 510, 'middle', false]);
    expect(l).toContainEqual(['Đạt', 417, 570, 'middle', false]);
    expect(l).toContainEqual(['Đạt', 417, 630, 'middle', false]);
    expect(l).toContainEqual(['Đồng ý', 822, 810, 'middle', false]);
    expect(l).toContainEqual(['Đạt', 579, 870, 'middle', false]);
    expect(l).toContainEqual(['Không đồng ý', 498, 750, 'middle', true]);
    expect(l).toContainEqual(['Không đạt', 167, 238, 'end', true]);
  });

  it('dải giai đoạn bên trái', () => {
    expect(vh.phases.map((p) => [p.label, p.y, p.h])).toEqual([
      ['Nguồn', 100, 106], ['Sàng lọc', 220, 106], ['Phỏng vấn', 340, 286],
      ['Lương & Offer', 640, 286], ['Chuẩn bị nhận việc', 940, 166], ['Ngày nhận việc', 1120, 166],
    ]);
    expect(vh.phases[0].textY).toBe(153);
  });

  it('ô Bắt đầu / Kết thúc', () => {
    expect([vh.start?.x, vh.start?.y]).toEqual([213, 46]);
    expect([vh.end?.x, vh.end?.y]).toEqual([213, 1306]);
  });
});

describe('layoutFlow BO (21 bước)', () => {
  const boSteps = buildSteps('BO', true);
  const bo = layoutFlow(boSteps, buildEdges(boSteps), { positions: 38, test: 19, r3: 26, r4: 2 });

  it('cao hơn VH đúng một hàng, dải cuối 226px', () => {
    expect(bo.nodes).toHaveLength(21);
    expect(bo.height).toBe(1426);
    expect(bo.end?.y).toBe(1366);
    expect(bo.phases[bo.phases.length - 1]).toMatchObject({ label: 'Ngày nhận việc', y: 1120, h: 226 });
  });

  it('bước 20 là Bàn giao trang thiết bị, bước 21 là bước cuối', () => {
    expect(bo.nodes[19].lines.map((l) => l.text)).toEqual(['Bàn giao trang thiết', 'bị']);
    expect(bo.nodes[20].y).toBe(1300);
    expect(bo.edges.map((e) => e.d)).toContain('M255,1346L255,1359');
  });
});

describe('layoutFlow các trường hợp biên', () => {
  it('bước ẩn bị bỏ, cạnh tới bước ẩn bị bỏ và bước trước nối thẳng sang bước sau', () => {
    const steps = buildSteps('VH', false).map((s) => (s.step_no === 6 ? { ...s, active: false } : s));
    const l = layoutFlow(steps, buildEdges(steps), counts);
    expect(l.nodes).toHaveLength(19);
    expect(l.nodes.find((n) => n.stepNo === 7)!.row).toBe(6);
    // bước 5 (row 5) → bước 7 (row 6, làn LM): cạnh ngầm gập khúc
    expect(l.edges.map((e) => e.d)).toContain('M255,386L255,389.5Q255,393 258.5,393L414,393Q417,393 417,396L417,399');
  });

  it('luồng rỗng không lỗi', () => {
    const l = layoutFlow([], [], counts);
    expect(l.nodes).toEqual([]);
    expect(l.start).toBeNull();
    expect(l.end).toBeNull();
  });

  it('không có cạnh nào thì vẫn nối tuần tự các bước chính', () => {
    const l = layoutFlow(vhSteps, [], counts);
    expect(l.edges.map((e) => e.d)).toContain('M255,266L255,339');
  });
});

describe('flowCounts / metricText', () => {
  const row = (flow: string, test: string, r3: string, r4: string, active = true) =>
    ({ flow, active, test, r3_role: r3, r4_role: r4 }) as Pick<MatrixRow, 'flow' | 'active' | 'test' | 'r3_role' | 'r4_role'>;
  it('đếm theo flow, test khác trống và khác "No", bỏ dòng ẩn', () => {
    const rows = [row('VH', 'Excel', 'HOD', ''), row('VH', 'No', '', ''), row('VH', '', 'HOD', 'HRD'), row('BO', 'Excel', '', ''), row('VH', 'Excel', '', '', false)];
    expect(flowCounts(rows, 'VH')).toEqual({ positions: 3, test: 1, r3: 2, r4: 1 });
    expect(flowCounts(rows, 'BO')).toEqual({ positions: 1, test: 1, r3: 0, r4: 0 });
  });
  it('metricText', () => {
    expect(metricText('positions', counts)).toBe('160 vị trí');
    expect(metricText('r4', counts)).toBe('20 có vòng 4');
    expect(metricText('', counts)).toBe('');
  });
});

describe('wrapLabel / routePath', () => {
  it('tối đa 2 dòng, dư thì cắt có dấu …', () => {
    expect(wrapLabel('Offer', 20)).toEqual(['Offer']);
    expect(wrapLabel('một hai ba bốn năm sáu bảy tám chín mười mười-một', 10)).toEqual(['một hai ba', 'bốn năm s…']);
  });
  it('cùng làn thì thẳng; đích nằm trên nguồn thì không gập khúc ngược', () => {
    expect(routePath(255, 100, 255, 150).d).toBe('M255,100L255,150');
    expect(routePath(255, 100, 417, 90).hy).toBeNull();
  });
});
