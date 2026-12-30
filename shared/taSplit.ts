// Chia target tuần theo kho · vị trí. Port từ công thức TA_Split!A2 của Sheet tuyển dụng.
// Tự động: Intern nhận floor(Needs × % miền) chia đều, người hỗ trợ nhận round(Needs × %), TA phụ trách nhận phần còn lại.
// Thủ công: kho · vị trí nào có dòng giao tay trong tuần thì các dòng đó thay phần của TA và Intern.

export const STAGES = ['Leads', 'R1', 'LU', 'SU', 'R2', 'OB'] as const;

export interface SplitSettings {
  interns: { pic: string; region: string }[];
  /** Phần của Intern theo miền, 0..1. */
  internShare: Record<string, number>;
  /** Intern chỉ nhận vị trí có rank bắt đầu bằng chuỗi này. */
  rankPrefix: string;
  /** Intern không nhận kho có tên chứa chuỗi này. */
  excludeSite: string;
  support: { site: string; position: string; pic: string; pct: number }[];
  /** Ghi đè: mỗi Intern tuyển đúng số người này cho kho · vị trí. */
  overrides: { site: string; position: string; perIntern: number }[];
  /** Kế hoạch phễu = target × hệ số, theo thứ tự STAGES. */
  funnel: number[];
  /** Người được chia thủ công mọi kho · vị trí của một miền (0096). */
  splitters: { username: string; region: string }[];
}

export const DEFAULT_SETTINGS: SplitSettings = {
  interns: [],
  internShare: {},
  rankPrefix: '6',
  excludeSite: 'Head Office',
  support: [],
  overrides: [],
  funnel: [7.8641, 5.3476, 3.1551, 1.8615, 1.2658, 1],
  splitters: [],
};

export interface SplitNeed {
  site: string; position: string; region: string; rank: string;
  ta: string; status: string; needs: number;
}

export interface ManualAssign { site: string; position: string; pic: string; value: number }

export type SplitRole = 'TA' | 'Intern' | 'Hỗ trợ';

export interface SplitRow {
  pic: string; site: string; position: string; region: string; status: string;
  needs: number; target: number; role: SplitRole; ta: string; manual: boolean;
}

const t = (s: string) => (s || '').normalize('NFC').trim();
const keyOf = (site: string, position: string) => `${t(site)} · ${t(position)}`;
const roleOfManual = (pic: string): SplitRole => (/^intern/i.test(pic) ? 'Intern' : 'TA');
const REGION_ORDER = ['Miền Bắc', 'Miền Trung', 'Miền Nam'];

export function isHiring(status: string): boolean {
  return /^(critical|urgent)$/i.test(t(status));
}

/**
 * needs: mọi kho · vị trí đang tuyển trong tuần (Critical / Urgent), theo thứ tự ổn định.
 * manual: các dòng giao tay của tuần đó.
 */
export function splitWeek(needs: SplitNeed[], manual: ManualAssign[], cfg: SplitSettings): SplitRow[] {
  const manualBy = new Map<string, ManualAssign[]>();
  for (const m of manual) {
    if (!t(m.pic)) continue;
    const k = keyOf(m.site, m.position);
    manualBy.set(k, [...(manualBy.get(k) ?? []), m]);
  }

  const units: SplitNeed[] = needs.filter((n) => isHiring(n.status));
  const known = new Set(units.map((n) => keyOf(n.site, n.position)));
  // Giao tay cho kho · vị trí ngoài danh sách đang tuyển: thêm thành một dòng riêng.
  for (const [k, ms] of manualBy) {
    if (known.has(k)) continue;
    const total = ms.reduce((s, m) => s + m.value, 0);
    if (total <= 0) continue;
    const info = needs.find((n) => keyOf(n.site, n.position) === k);
    units.push({ site: t(ms[0].site), position: t(ms[0].position), region: info?.region ?? '', rank: info?.rank ?? '', ta: t(ms[0].pic), status: 'Urgent', needs: total });
  }

  const out: SplitRow[] = [];
  const internSoFar = new Map<string, number>();
  const push = (r: SplitRow, keep: boolean) => {
    if (r.role === 'Intern') internSoFar.set(r.pic, (internSoFar.get(r.pic) ?? 0) + r.target);
    if (keep) out.push(r);
  };

  for (const u of units) {
    const k = keyOf(u.site, u.position);
    const nn = u.needs;
    const base = { site: u.site, position: u.position, region: u.region, status: u.status, needs: nn, ta: u.ta };

    const support = cfg.support.filter((s) => keyOf(s.site, s.position) === k && t(s.pic));
    const supportRows: SplitRow[] = support.map((s) => ({ ...base, pic: t(s.pic), target: Math.round(nn * s.pct), role: /^intern/i.test(s.pic) ? 'Intern' : 'Hỗ trợ', manual: false }));

    const ms = manualBy.get(k);
    if (ms?.length) {
      for (const m of ms) push({ ...base, pic: t(m.pic), target: m.value, role: roleOfManual(t(m.pic)), manual: true }, m.value > 0);
      const named = new Set(ms.map((m) => t(m.pic)));
      for (const r of supportRows) if (!named.has(r.pic)) push(r, r.target > 0);
      continue;
    }

    const share = cfg.internShare[u.region] ?? 0;
    const interns = cfg.interns.filter((i) => i.region === u.region && t(i.pic));
    const ok = interns.length > 0 && share > 0 && u.rank.startsWith(cfg.rankPrefix) && !(cfg.excludeSite && u.site.includes(cfg.excludeSite));
    const ovr = cfg.overrides.find((o) => keyOf(o.site, o.position) === k);
    const pool = !ok ? 0 : ovr ? interns.length * ovr.perIntern : Math.floor(nn * share);
    const supportTotal = supportRows.reduce((s, r) => s + r.target, 0);
    push({ ...base, pic: u.ta, target: Math.max(0, nn - pool - supportTotal), role: 'TA', manual: false }, true);

    if (ok) {
      // Phần dư chia cho Intern đang ít target nhất.
      const soFar = interns.map((i) => internSoFar.get(t(i.pic)) ?? 0);
      const order = soFar.map((v, i) => soFar.filter((w, j) => w < v || (w === v && j < i)).length);
      interns.forEach((i, j) => {
        const target = Math.floor(pool / interns.length) + (order[j] < pool % interns.length ? 1 : 0);
        push({ ...base, pic: t(i.pic), target, role: 'Intern', manual: false }, target > 0);
      });
    }
    for (const r of supportRows) push(r, r.target > 0);
  }

  const reg = (r: SplitRow) => { const i = REGION_ORDER.indexOf(r.region); return i < 0 ? REGION_ORDER.length : i; };
  const cmp = (a: string, b: string) => a.localeCompare(b, 'vi');
  return out.sort((a, b) => reg(a) - reg(b) || cmp(a.site, b.site) || cmp(a.position, b.position) || cmp(b.role, a.role) || cmp(a.pic, b.pic));
}

/** Gom các dòng FFM thành danh sách kho · vị trí của một tuần (cộng Needs của các dòng trùng kho · vị trí). */
export function needsOfWeek(
  positions: { site: string; position: string; region: string; rank: string; pic: string; weeks: Record<string, object> }[],
  week: number,
): SplitNeed[] {
  const by = new Map<string, SplitNeed>();
  for (const p of positions) {
    const v = (p.weeks?.[String(week)] ?? {}) as { status?: unknown; needs?: unknown };
    const status = typeof v.status === 'string' ? t(v.status) : '';
    const n = Math.max(0, Number(v.needs) || 0);
    const k = keyOf(p.site, p.position);
    const cur = by.get(k);
    if (!cur) by.set(k, { site: t(p.site), position: t(p.position), region: t(p.region), rank: t(p.rank), ta: t(p.pic), status, needs: isHiring(status) ? n : 0 });
    else if (isHiring(status)) {
      if (!isHiring(cur.status)) Object.assign(cur, { status, ta: t(p.pic), region: t(p.region), rank: t(p.rank) });
      cur.needs += n;
    }
  }
  return [...by.values()].sort((a, b) => a.ta.localeCompare(b.ta, 'vi') || a.site.localeCompare(b.site, 'vi') || a.position.localeCompare(b.position, 'vi'));
}

/** Số thực tế theo STAGES của một PIC tại một kho · vị trí. */
export interface ActualCount { pic: string; site: string; position: string; counts: number[] }

/**
 * Gắn actual cho từng dòng chia. Người được chia đếm theo PIC của họ; dòng TA tự động nhận phần còn lại
 * của kho · vị trí (tổng trừ những người khác đang có dòng), giống Sheet.
 */
export function withActuals(rows: SplitRow[], actuals: ActualCount[]): (SplitRow & { actual: number[] })[] {
  const zero = () => STAGES.map(() => 0);
  const add = (a: number[], b: number[]) => a.map((x, i) => x + (b[i] ?? 0));
  const byPic = new Map<string, number[]>();
  const byKey = new Map<string, number[]>();
  for (const a of actuals) {
    const k = keyOf(a.site, a.position), pk = `${t(a.pic)}|${k}`;
    byPic.set(pk, add(byPic.get(pk) ?? zero(), a.counts));
    byKey.set(k, add(byKey.get(k) ?? zero(), a.counts));
  }
  return rows.map((r) => {
    const k = keyOf(r.site, r.position);
    if (r.role !== 'TA' || r.manual) return { ...r, actual: byPic.get(`${r.pic}|${k}`) ?? zero() };
    let rest = byKey.get(k) ?? zero();
    for (const o of rows) {
      if (o !== r && o.pic !== r.pic && keyOf(o.site, o.position) === k) rest = add(rest, (byPic.get(`${o.pic}|${k}`) ?? zero()).map((x) => -x));
    }
    return { ...r, actual: rest.map((x) => Math.max(0, x)) };
  });
}

export interface PersonSplit {
  /** Danh sách giao tay mới của kho · vị trí (rỗng = về chia tự động). */
  list: { pic: string; value: number }[];
  /** Phần của những người khác sau khi lưu, chỉ gồm người có target. */
  others: { pic: string; value: number }[];
  needs: number;
}

/**
 * Giao một kho · vị trí cho MỘT người mà giữ phần của những người khác. value = null: bỏ phần giao tay của người đó.
 * Kho đang giao tay: phần của người khác giữ nguyên. Kho đang chia tự động: số giao được trừ vào TA trước, rồi Intern,
 * rồi người hỗ trợ, để tổng vẫn bằng Needs.
 */
export function splitForPerson(needs: SplitNeed[], manual: ManualAssign[], cfg: SplitSettings, unit: { site: string; position: string; pic: string }, value: number | null): PersonSplit {
  const k = keyOf(unit.site, unit.position), me = t(unit.pic);
  const rows = splitWeek(needs, manual, cfg).filter((r) => keyOf(r.site, r.position) === k && t(r.pic) !== me);
  const total = needs.filter((n) => keyOf(n.site, n.position) === k && isHiring(n.status)).reduce((s, n) => s + n.needs, 0);
  const mine = value === null ? [] : [{ pic: me, value }];
  const given = manual.filter((m) => t(m.pic) && keyOf(m.site, m.position) === k);
  const named = (xs: { pic: string; value: number }[]) => xs.filter((x) => x.pic && x.value > 0);
  if (given.length || value === null) {
    const list = [...given.filter((m) => t(m.pic) !== me).map((m) => ({ pic: t(m.pic), value: m.value })), ...mine];
    const after = [...manual.filter((m) => keyOf(m.site, m.position) !== k), ...list.map((x) => ({ site: unit.site, position: unit.position, ...x }))];
    const others = splitWeek(needs, after, cfg).filter((r) => keyOf(r.site, r.position) === k && t(r.pic) !== me).map((r) => ({ pic: r.pic, value: r.target }));
    return { list, others: named(others), needs: total };
  }
  const left = rows.map((r) => ({ pic: t(r.pic), value: r.target, role: r.role }));
  let over = Math.min(value, Math.max(0, value + left.reduce((s, x) => s + x.value, 0) - total));
  for (const role of ['TA', 'Intern', 'Hỗ trợ'] as const) {
    for (const x of left) {
      if (x.role !== role) continue;
      const cut = Math.min(over, x.value);
      x.value -= cut;
      over -= cut;
    }
  }
  // Người hỗ trợ bị trừ hết vẫn phải ghi số 0, không thì cấu hình tự cộng lại phần của họ.
  const support = new Set(cfg.support.filter((s) => keyOf(s.site, s.position) === k).map((s) => t(s.pic)));
  const kept = left.filter((x) => x.pic && (x.value > 0 || support.has(x.pic))).map(({ pic, value: v }) => ({ pic, value: v }));
  return { list: [...kept, ...mine], others: named(kept), needs: total };
}

/**
 * Xóa target của MỘT người ở một kho · vị trí: người đó về 0, người khác giữ nguyên số đang có, không ai nhận phần vừa xóa.
 * Ghi số 0 chứ không bỏ dòng: danh sách rỗng nghĩa là về chia tự động và target sẽ hiện lại.
 * null: kho có phần chưa gắn người phụ trách, không giữ lại được khi chuyển sang giao tay.
 */
export function removeFromSplit(needs: SplitNeed[], manual: ManualAssign[], cfg: SplitSettings, unit: { site: string; position: string; pic: string }): { pic: string; value: number }[] | null {
  const k = keyOf(unit.site, unit.position);
  const given = manual.filter((m) => t(m.pic) && keyOf(m.site, m.position) === k);
  const now = given.length
    ? given.map((m) => ({ pic: t(m.pic), value: m.value }))
    : splitWeek(needs, manual, cfg).filter((r) => keyOf(r.site, r.position) === k).map((r) => ({ pic: t(r.pic), value: r.target }));
  if (now.some((x) => !x.pic && x.value > 0)) return null;
  const by = new Map<string, number>();
  for (const x of now) if (x.pic) by.set(x.pic, (by.get(x.pic) ?? 0) + x.value);
  by.set(t(unit.pic), 0);
  return [...by].map(([pic, value]) => ({ pic, value }));
}

/** Cột "Trạng thái hành động" của tab TA_Target. plan, actual theo STAGES. */
export function actionStatus(plan: number[], actual: number[]): string {
  const po = plan[5] ?? 0, ao = actual[5] ?? 0;
  if (po > 0 && ao >= po) return '✅ Đạt target';
  if (po === 0) return '➕ Hỗ trợ ngoài target';
  if (!actual[0]) return '🔴 Chưa có ứng viên';
  const ratio = plan.slice(0, 5).map((p, i) => (p > 0 ? actual[i] / p : 9));
  const min = Math.min(...ratio), at = ratio.indexOf(min);
  if (min >= 0.8) return '🟢 Đúng tiến độ';
  return at === 0 ? '⚠️ Đẩy sourcing' : `🔻 Xem lại ${STAGES[at]}`;
}
