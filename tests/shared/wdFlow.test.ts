// Checklist Workday (0051): danh mục bước khớp dropdown cũ + migration SQL, và quy tắc tóm tắt summarizeWd.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INITIAL_DROPDOWN_LISTS } from '../../shared/seedData.ts';
import { WD_STAGES, WD_STEPS, WD_STEP_BY_KEY, planWdTableEdit, summarizeWd, wdStepsToDoneBefore, type WdAutoKey, type WdStepRow, type WdTableEdit } from '../../shared/wdFlow.ts';

const SQL = readFileSync(new URL('../../supabase/migrations/0051_wd_steps.sql', import.meta.url), 'utf8');
const ORDER_SQL = readFileSync(new URL('../../supabase/migrations/0097_wd_step_order.sql', import.meta.url), 'utf8');
const list = (key: string): string[] => INITIAL_DROPDOWN_LISTS.find((l) => l.listKey === key)?.options ?? [];
const row = (step_key: string, status: WdStepRow['status'], pending_at = ''): WdStepRow => ({ step_key, status, pending_at, note: '' });
const CORE = ['hire', 'org_assignment', 'pay_group', 'contract', 'probation'];

describe('danh mục bước WD', () => {
  it('khoá và thứ tự không trùng, thứ tự liên tục 1..N', () => {
    expect(new Set(WD_STEPS.map((s) => s.key)).size).toBe(WD_STEPS.length);
    expect(WD_STEPS.map((s) => s.ord)).toEqual(WD_STEPS.map((_, i) => i + 1));
    expect(Object.keys(WD_STEP_BY_KEY)).toHaveLength(WD_STEPS.length);
  });
  it('giai đoạn tăng dần theo thứ tự và đều có tên', () => {
    const stages = WD_STEPS.map((s) => s.stage);
    expect([...stages].sort((a, b) => a - b)).toEqual(stages);
    for (const g of WD_STAGES) expect(WD_STEPS.some((s) => s.stage === g.id)).toBe(true);
  });
  it('Quy trình và Bước đều có trong dropdown wd_process / wd_step', () => {
    const procs = new Set(list('wd_process'));
    const steps = new Set(list('wd_step'));
    expect(procs.size).toBeGreaterThan(0);
    expect(WD_STEPS.filter((s) => !procs.has(s.process)).map((s) => s.key)).toEqual([]);
    expect(WD_STEPS.filter((s) => !steps.has(s.step)).map((s) => s.key)).toEqual([]);
  });
  it('cặp (Quy trình, Bước) không trùng nhau', () => {
    expect(new Set(WD_STEPS.map((s) => `${s.process}|${s.step}`)).size).toBe(WD_STEPS.length);
  });
  it('5 bước cốt lõi', () => {
    expect(WD_STEPS.filter((s) => s.core).map((s) => s.key).sort()).toEqual([...CORE].sort());
  });
  it('khớp bảng wd_step_catalog trong migration 0051 + thứ tự ở 0097', () => {
    const moved = new Map([...ORDER_SQL.matchAll(/^\s+\('([a-z_]+)', (\d), (\d+)\)/gm)].map((m) => [m[1], { stage: Number(m[2]), ord: Number(m[3]) }]));
    expect(moved.size).toBe(10);
    const rows = [...SQL.matchAll(/^\s+\('([a-z_]+)', (\d), (\d+), '((?:[^']|'')*)', '((?:[^']|'')*)', '((?:[^']|'')*)', (true|false)\)/gm)]
      .map((m) => ({ key: m[1], stage: Number(m[2]), ord: Number(m[3]), process: m[4].replace(/''/g, "'"), step: m[5].replace(/''/g, "'"), owner: m[6].replace(/''/g, "'"), core: m[7] === 'true' }))
      .map((r) => ({ ...r, ...moved.get(r.key) }))
      .sort((a, b) => a.ord - b.ord);
    expect(rows).toEqual(WD_STEPS.map((s) => ({ key: s.key, stage: s.stage, ord: s.ord, process: s.process, step: s.step, owner: s.owner, core: s.core })));
  });
});

describe('summarizeWd', () => {
  it('chưa có dòng nào: không có tóm tắt', () => {
    const s = summarizeWd([]);
    expect(s.status).toBe('');
    expect(s.total).toBe(WD_STEPS.length);
  });
  it('bỏ qua khoá bước lạ', () => {
    expect(summarizeWd([row('khong_co', 'Done')]).status).toBe('');
  });
  it('có bước đang làm: lấy bước nhỏ nhất và người chờ của bước đó', () => {
    const s = summarizeWd([row('contract', 'In-Progress', 'COE'), row('hire', 'In-Progress', 'Chị A'), row('photo', 'In-Progress', 'NV')]);
    expect(s).toMatchObject({ status: 'In-Progress', step: 'Thuê tuyển', pending_at: 'Chị A', stage: 1, inProgress: 3 });
  });
  it('hết bước đang làm nhưng còn bước cốt lõi: In-Progress, bước kế là bước cốt lõi đầu tiên chưa xong', () => {
    const s = summarizeWd([row('hire', 'Done'), row('contract', 'Done')]);
    expect(s).toMatchObject({ status: 'In-Progress', step: 'Thay đổi chỉ định tổ chức', pending_at: '' });
  });
  it('mọi bước cốt lõi Done hoặc Cut-off: Done, bước hiện tại là bước cuối theo thứ tự', () => {
    const rows = [...CORE.slice(0, 4).map((k) => row(k, 'Done')), row('probation', 'Cut-off'), row('photo', 'Done')];
    const s = summarizeWd(rows);
    expect(s).toMatchObject({ status: 'Done', step: WD_STEP_BY_KEY.photo.step, done: 5, cutOff: 1 });
  });
  it('bước xa nhất là Cut-off (các bước trên đã Done): Cut-off', () => {
    const rows = [...CORE.filter((k) => k !== 'pay_group').map((k) => row(k, 'Done')), row('pay_group', 'Cut-off')];
    expect(summarizeWd(rows).status).toBe('Cut-off');
    expect(summarizeWd([...CORE.map((k) => row(k, 'Done')), row('photo', 'Cut-off')]).status).toBe('Cut-off');
  });
  it('mọi dòng đều Cut-off và đủ cốt lõi: Cut-off', () => {
    expect(summarizeWd(CORE.map((k) => row(k, 'Cut-off'))).status).toBe('Cut-off');
  });
  it('mở lại một bước sau khi xong: quay về In-Progress', () => {
    const rows = [...CORE.map((k) => row(k, 'Done'))];
    expect(summarizeWd(rows).status).toBe('Done');
    rows[4] = row('probation', 'In-Progress', 'Manager B');
    expect(summarizeWd(rows)).toMatchObject({ status: 'In-Progress', pending_at: 'Manager B' });
  });
});

describe('wdStepsToDoneBefore', () => {
  const k = WD_STEPS.map((d) => d.key);
  it('mọi bước phía trên, qua cả giai đoạn; In-Progress thành Done, Done và Cut-off giữ nguyên', () => {
    const rows = { [k[0]]: { status: 'Done' }, [k[2]]: { status: 'Cut-off' }, [k[3]]: { status: 'In-Progress' } };
    expect(wdStepsToDoneBefore(rows, k[10])).toEqual([k[1], ...k.slice(3, 10)]);
  });
  it('bước đầu tiên hoặc bước lạ thì không có gì', () => {
    expect(wdStepsToDoneBefore({}, k[0])).toEqual([]);
    expect(wdStepsToDoneBefore({}, 'khong_co')).toEqual([]);
  });
});

describe('planWdTableEdit – chọn thẳng ở bảng Follow WD', () => {
  const row = (step_key: string, status: WdStepRow['status'], note = ''): WdStepRow => ({ step_key, status, pending_at: '', note });
  const apply = (rows: WdStepRow[], p: WdTableEdit): WdStepRow[] => {
    const by = new Map(rows.map((r) => [r.step_key, r]));
    const put = (k: string, patch: Partial<WdStepRow>) => by.set(k, { ...(by.get(k) ?? row(k, 'Done')), ...patch });
    p.done.forEach((k) => put(k, { status: 'Done' }));
    p.cutOff.forEach((k) => put(k, { status: 'Cut-off' }));
    if (p.one) put(p.one.key, { status: p.one.status, ...(p.one.pending_at === undefined ? {} : { pending_at: p.one.pending_at }) });
    p.clear.forEach((k) => by.delete(k));
    return [...by.values()];
  };
  const shown = (rows: WdStepRow[]) => { const s = summarizeWd(rows); return { status: s.status, process: s.process, step: s.step }; };
  const edit = (rows: WdStepRow[], field: WdAutoKey, value: string) => apply(rows, planWdTableEdit(rows, shown(rows), field, value));
  const stepName = (key: string) => WD_STEPS.find((d) => d.key === key)!.step;
  const at = (key: string) => edit([row('hire', 'In-Progress')], 'wd_step', stepName(key));

  it('chọn Bước: bước đó đang làm, mọi bước trên Done; chọn lùi thì bỏ bước vừa thay', () => {
    const rows = at('comp_head');
    expect(shown(rows)).toMatchObject({ status: 'In-Progress', step: stepName('comp_head') });
    expect(rows.filter((r) => r.status === 'Done')).toHaveLength(10);
    const back = edit(rows, 'wd_step', stepName('contract'));
    expect(shown(back).step).toBe(stepName('contract'));
    const earlier = edit(back, 'wd_step', stepName('comp_review'));
    expect(shown(earlier).step).toBe(stepName('comp_review'));
    expect(earlier.some((r) => r.step_key === 'contract')).toBe(false);
  });

  it('chọn Bước không đè bước đã Done hoặc Cut-off phía trên', () => {
    const p = planWdTableEdit([row('hire', 'Done'), row('wd_account', 'Cut-off')], { status: 'In-Progress', process: '', step: '' }, 'wd_step', stepName('id_doc'));
    expect(p.done).toEqual(['personal_info', 'personal_info_review']);
  });

  it('bước checklist không có thì chỉ ghi vào hồ sơ', () => {
    const p = planWdTableEdit([row('hire', 'In-Progress')], { status: 'In-Progress', process: '', step: '' }, 'wd_step', 'Sửa hộ chiếu và thị thực');
    expect(p).toMatchObject({ done: [], one: null, patch: { wd_step: 'Sửa hộ chiếu và thị thực' } });
  });

  it('WD Status Done rồi mở lại In-Progress', () => {
    const done = edit(at('comp_head'), 'wd_status', 'Done');
    expect(summarizeWd(done)).toMatchObject({ status: 'Done', inProgress: 0 });
    expect(summarizeWd(edit(done, 'wd_status', 'In-Progress')).status).toBe('In-Progress');
  });

  it('Cut-off giữ các bước đã Done và ghi ô tổng', () => {
    const rows = at('comp_head');
    const p = planWdTableEdit(rows, shown(rows), 'wd_status', 'Cut-off');
    expect(p.cutOff).toEqual(['comp_head']);
    expect(p.patch).toMatchObject({ wd_status: 'Cut-off', wd_step: stepName('comp_head') });
  });

  it('Pending Ai? ghi vào bước đang làm; hồ sơ đã Done thì ghi vào hồ sơ', () => {
    const rows = at('comp_head');
    expect(summarizeWd(edit(rows, 'pending_at', 'Chị A')).pending_at).toBe('Chị A');
    const done = edit(rows, 'wd_status', 'Done');
    expect(planWdTableEdit(done, shown(done), 'pending_at', 'Chị A')).toMatchObject({ one: null, patch: { pending_at: 'Chị A' } });
  });
});
