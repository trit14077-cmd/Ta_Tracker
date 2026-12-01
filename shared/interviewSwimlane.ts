/**
 * Sơ đồ swimlane của tab Interview Flow (migration 0054): phần thuần, không đụng DOM/mạng, để test.
 * Hình học lấy từ bản export của app cũ: mỗi bước một hàng (bước thứ n nằm ở hàng n), hàng cách nhau 60px,
 * ô cao 46px; sáu làn cố định; giai đoạn là dải dọc bên trái phủ các hàng liên tiếp cùng giai đoạn.
 */
import {
  LANE_LABELS,
  PHASE_LABELS,
  type FlowEdge,
  type FlowEdgeKind,
  type FlowStep,
  type LaneKey,
  type MatrixRow,
  type MetricKey,
  type PhaseKey,
} from './interviewFlow.ts';

export const SVG_WIDTH = 990;
const ROW_TOP = 40;
const PITCH = 60;
const NODE_H = 46;
const LANE_Y = 4;

export const LANE_COLORS: Record<LaneKey, string> = {
  reject: '#dc2626',
  recruitment: '#2563eb',
  lm_hrbp: '#7c3aed',
  hod: '#d97706',
  hrbp_cb_hod: '#0d9488',
  hrd: '#db2777',
};
export const PHASE_COLORS: Record<PhaseKey, string> = {
  '': '#64748b',
  source: '#2563eb',
  screen: '#7c3aed',
  interview: '#d97706',
  offer: '#0d9488',
  prep: '#db2777',
  day1: '#16a34a',
};

const LANE_BOXES: { key: LaneKey; x: number; w: number }[] = [
  { key: 'reject', x: 46, w: 128 },
  { key: 'recruitment', x: 174, w: 162 },
  { key: 'lm_hrbp', x: 336, w: 162 },
  { key: 'hod', x: 498, w: 162 },
  { key: 'hrbp_cb_hod', x: 660, w: 162 },
  { key: 'hrd', x: 822, w: 162 },
];

/** Số liệu từ ma trận cho một luồng: số vị trí, có test (khác trống và khác "No"), có vòng 3, có vòng 4. */
export interface FlowCounts { positions: number; test: number; r3: number; r4: number }

export function flowCounts(
  rows: Pick<MatrixRow, 'flow' | 'active' | 'test' | 'r3_role' | 'r4_role'>[],
  flow: string,
): FlowCounts {
  const c: FlowCounts = { positions: 0, test: 0, r3: 0, r4: 0 };
  for (const r of rows) {
    if (r.flow !== flow || !r.active) continue;
    c.positions++;
    const t = r.test.trim().toLowerCase();
    if (t && t !== 'no') c.test++;
    if (r.r3_role.trim()) c.r3++;
    if (r.r4_role.trim()) c.r4++;
  }
  return c;
}

export function metricText(metric: MetricKey, c: FlowCounts): string {
  switch (metric) {
    case 'positions': return `${c.positions} vị trí`;
    case 'test': return `${c.test} có test`;
    case 'r3': return `${c.r3} có vòng 3`;
    case 'r4': return `${c.r4} có vòng 4`;
    default: return '';
  }
}

/** Ngắt tên thành tối đa 2 dòng theo từ; dư thì dòng 2 bị cắt và thêm "…". */
export function wrapLabel(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > maxChars) { lines.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w;
  }
  lines.push(cur);
  if (lines.length <= 2) return lines;
  const second = lines.slice(1).join(' ');
  return [lines[0], second.length > maxChars ? `${second.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…` : second];
}

export interface LayoutNode {
  id: number;
  stepNo: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
  lane: LaneKey;
  color: string;
  title: string;
  lines: { text: string; y: number }[];
  sub: string;
  subY: number;
  attach: number;
  /** hl: có số liệu từ ma trận; rej: ô từ chối; alt: ô nhánh phụ (đích của cạnh alt). */
  cls: '' | 'hl' | 'rej' | 'alt';
}

export interface LayoutEdge { id: string; d: string; dashed: boolean; arrow: 'ar' | 'ard' | null }
export interface LayoutLabel { id: string; x: number; y: number; text: string; anchor: 'start' | 'middle' | 'end'; red: boolean }
export interface LayoutPill { x: number; y: number; w: number; h: number; text: string }

export interface SwimlaneLayout {
  width: number;
  height: number;
  lanes: { key: LaneKey; label: string; x: number; y: number; w: number; h: number; color: string }[];
  phases: { key: PhaseKey; label: string; x: number; y: number; w: number; h: number; color: string; textY: number }[];
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  diamonds: { id: string; d: string }[];
  labels: LayoutLabel[];
  start: LayoutPill | null;
  end: LayoutPill | null;
}

/** Đường từ đáy ô nguồn (sx, sb) tới đỉnh ô đích (tx, tt): thẳng nếu cùng làn, ngược lại gập khúc có bo góc. */
export function routePath(sx: number, sb: number, tx: number, tt: number): { d: string; hy: number | null } {
  if (sx === tx || tt <= sb + 6) return { d: `M${sx},${sb}L${tx},${tt}`, hy: null };
  const hy = tt - 6;
  const dir = tx > sx ? 1 : -1;
  const r1 = hy - sb > 20 ? 7 : 3.5;
  const d = `M${sx},${sb}L${sx},${hy - r1}Q${sx},${hy} ${sx + dir * r1},${hy}L${tx - dir * 3},${hy}Q${tx},${hy} ${tx},${hy + 3}L${tx},${tt}`;
  return { d, hy };
}

interface ResolvedEdge { from: LayoutNode; to: LayoutNode; label: string; kind: FlowEdgeKind }

export function layoutFlow(allSteps: FlowStep[], allEdges: FlowEdge[], counts: FlowCounts): SwimlaneLayout {
  const steps = allSteps.filter((s) => s.active).sort((a, b) => a.step_no - b.step_no || a.id - b.id);
  const laneBox = (k: LaneKey) => LANE_BOXES.find((l) => l.key === k) ?? LANE_BOXES[1];
  const main = laneBox('recruitment');
  const mainCx = main.x + main.w / 2;
  const n = steps.length;

  const nodes: LayoutNode[] = steps.map((s, i) => {
    const row = i + 1;
    const lb = laneBox(s.lane);
    const w = lb.w - 12;
    const y = ROW_TOP + PITCH * row;
    const sub = metricText(s.metric, counts);
    const name = (s.short_name || s.name).trim();
    const maxChars = Math.floor((w - 34) / 5.8);
    let lines: { text: string; y: number }[];
    if (sub) {
      const w1 = wrapLabel(name, maxChars);
      lines = [{ text: w1.length > 1 ? `${w1[0]}…` : w1[0], y: 17 }];
    } else {
      const w1 = wrapLabel(name, maxChars);
      lines = w1.length === 1 ? [{ text: w1[0], y: 27 }] : [{ text: w1[0], y: 21 }, { text: w1[1], y: 33 }];
    }
    return {
      id: s.id, stepNo: s.step_no, row, x: lb.x + 6, y, w, h: NODE_H, lane: s.lane, color: LANE_COLORS[s.lane],
      title: `${s.step_no}. ${s.name}`, lines, sub, subY: 39, attach: s.attach_count,
      cls: s.lane === 'reject' ? 'rej' : sub ? 'hl' : '',
    };
  });
  const byId = new Map(nodes.map((nd) => [nd.id, nd]));
  const cx = (nd: LayoutNode) => nd.x + nd.w / 2;

  // Cạnh hợp lệ (cả hai đầu đang hiện) + cạnh "next" ngầm: bước chính chưa có cạnh next thì nối sang bước chính kế tiếp.
  const edges: ResolvedEdge[] = [];
  for (const e of allEdges) {
    const from = byId.get(e.from_id);
    const to = byId.get(e.to_id);
    if (from && to && from !== to) edges.push({ from, to, label: e.label, kind: e.kind });
  }
  const mainNodes = nodes.filter((nd) => nd.lane !== 'reject');
  mainNodes.forEach((nd, i) => {
    const next = mainNodes[i + 1];
    if (next && !edges.some((e) => e.from === nd && e.kind === 'next')) edges.push({ from: nd, to: next, label: '', kind: 'next' });
  });
  for (const e of edges) if (e.kind === 'alt') e.to.cls = e.to.cls || 'alt';

  const outEdges: LayoutEdge[] = [];
  const labels: LayoutLabel[] = [];
  const diamondOf = new Set<LayoutNode>();

  for (const e of edges) {
    if (e.kind === 'reject') { diamondOf.add(e.from); continue; }
    if (e.label) diamondOf.add(e.from);
    const sx = cx(e.from);
    const sb = e.from.y + NODE_H;
    const tx = cx(e.to);
    const tt = e.to.y - 1;
    const { d, hy } = routePath(sx, sb, tx, tt);
    const id = `e${e.from.id}-${e.to.id}`;
    const alt = e.kind === 'alt';
    outEdges.push({ id, d, dashed: alt, arrow: alt ? 'ard' : 'ar' });
    if (e.label) {
      if (hy === null) labels.push({ id, x: sx + 12, y: Math.round((sb + tt) / 2 + 3.5), text: e.label, anchor: 'start', red: alt });
      else labels.push({ id, x: (sx + tx) / 2, y: hy - 3, text: e.label, anchor: 'middle', red: alt });
    }
  }

  // Cạnh từ chối: ô nguồn → trục dọc sát làn Từ chối → mũi tên vào ô đích; nhãn ghi ở cạnh trên cùng.
  const rejectByTarget = new Map<LayoutNode, ResolvedEdge[]>();
  for (const e of edges) {
    if (e.kind !== 'reject' || e.from === e.to) continue;
    rejectByTarget.set(e.to, [...(rejectByTarget.get(e.to) ?? []), e]);
  }
  for (const [target, list] of rejectByTarget) {
    const lb = laneBox(target.lane);
    const trunkX = lb.x + lb.w - 4;
    const sorted = [...list].sort((a, b) => a.from.row - b.from.row);
    const ys = sorted.map((e) => e.from.y + 23);
    const targetY = target.y + 23;
    sorted.forEach((e, i) => {
      outEdges.push({ id: `r${e.from.id}-${target.id}`, d: `M${e.from.x},${ys[i]}H${trunkX}`, dashed: true, arrow: null });
    });
    const lo = Math.min(...ys, targetY);
    const hi = Math.max(...ys, targetY);
    outEdges.push({ id: `rt${target.id}`, d: `M${trunkX},${lo}V${hi}`, dashed: true, arrow: null });
    outEdges.push({ id: `ra${target.id}`, d: `M${trunkX},${targetY}H${target.x + target.w}`, dashed: true, arrow: 'ard' });
    const labelled = sorted.findIndex((e) => e.label);
    if (labelled >= 0) {
      labels.push({ id: `rl${target.id}`, x: trunkX - 3, y: ys[labelled] - 5, text: sorted[labelled].label, anchor: 'end', red: true });
    }
  }

  const diamonds = [...diamondOf].map((nd) => {
    const x = cx(nd);
    const y = nd.y + NODE_H + 5;
    return { id: `d${nd.id}`, d: `M${x},${y - 6}L${x + 7},${y}L${x},${y + 6}L${x - 7},${y}Z` };
  });

  // Dải giai đoạn: phủ các hàng liên tiếp có cùng phase.
  const phases: SwimlaneLayout['phases'] = [];
  const stepOf = new Map(steps.map((s) => [s.id, s]));
  for (const nd of nodes) {
    const ph = stepOf.get(nd.id)?.phase ?? '';
    if (!ph) continue;
    const last = phases[phases.length - 1];
    if (last && last.key === ph) {
      last.h = nd.y + NODE_H - last.y;
      last.textY = last.y + last.h / 2;
    } else {
      phases.push({ key: ph, label: PHASE_LABELS[ph], x: 4, y: nd.y, w: 32, h: NODE_H, color: PHASE_COLORS[ph], textY: nd.y + NODE_H / 2 });
    }
  }

  const endY = ROW_TOP + PITCH * (n + 1) + 6;
  const height = endY + 60;
  const lanes = LANE_BOXES.map((l) => ({
    key: l.key, label: LANE_LABELS[l.key], x: l.x, y: LANE_Y, w: l.w, h: height - 8, color: LANE_COLORS[l.key],
  }));

  let start: LayoutPill | null = null;
  let end: LayoutPill | null = null;
  const first = mainNodes[0];
  const last = mainNodes[mainNodes.length - 1];
  if (first && last) {
    start = { x: mainCx - 42, y: ROW_TOP + 6, w: 84, h: 34, text: 'Bắt đầu' };
    end = { x: mainCx - 42, y: endY, w: 84, h: 34, text: 'Kết thúc' };
    outEdges.push({ id: 'start', ...routeFromPill(mainCx, start.y + start.h + 6, cx(first), first.y - 1) });
    outEdges.push({ id: 'end', ...routeFromPill(cx(last), last.y + NODE_H, mainCx, ROW_TOP + PITCH * (n + 1) - 1) });
  }

  return { width: SVG_WIDTH, height, lanes, phases, nodes, edges: outEdges, diamonds, labels, start, end };
}

function routeFromPill(sx: number, sb: number, tx: number, tt: number): Omit<LayoutEdge, 'id'> {
  return { d: routePath(sx, sb, tx, tt).d, dashed: false, arrow: 'ar' };
}
