import { describe, expect, it } from 'vitest';
import { actionStatus, DEFAULT_SETTINGS, needsOfWeek, removeFromSplit, splitForPerson, splitWeek, withActuals, type SplitNeed, type SplitSettings } from '../../shared/taSplit.ts';

const cfg: SplitSettings = {
  ...DEFAULT_SETTINGS,
  interns: [{ pic: 'Intern1', region: 'Miền Bắc' }, { pic: 'Intern2', region: 'Miền Bắc' }],
  internShare: { 'Miền Bắc': 0.5 },
};
const need = (needs: number, over: Partial<SplitNeed> = {}): SplitNeed =>
  ({ site: 'DC A', position: 'Nhân viên Kho', region: 'Miền Bắc', rank: '6A', ta: 'TA1', status: 'Urgent', needs, ...over });
const short = (rows: ReturnType<typeof splitWeek>) => rows.map((r) => `${r.pic}:${r.target}`).sort();

describe('splitWeek', () => {
  it('Intern nhận floor(Needs × %), chia đều, TA nhận phần còn lại', () => {
    expect(short(splitWeek([need(9)], [], cfg))).toEqual(['Intern1:2', 'Intern2:2', 'TA1:5']);
  });
  it('phần dư dồn cho Intern đang ít target hơn', () => {
    const rows = splitWeek([need(2), need(2, { site: 'DC B' })], [], cfg);
    expect(short(rows)).toEqual(['Intern1:1', 'Intern2:1', 'TA1:1', 'TA1:1']);
  });
  it('rank không phải 6, kho Head Office, miền không có %: TA nhận hết', () => {
    for (const over of [{ rank: '5' }, { site: 'Head Office - HN' }, { region: 'Miền Nam' }]) {
      expect(short(splitWeek([need(6, over)], [], cfg))).toEqual(['TA1:6']);
    }
  });
  it('người hỗ trợ lấy % nằm trong Needs; ghi đè số người mỗi Intern', () => {
    const c = { ...cfg, support: [{ site: 'DC A', position: 'Nhân viên Kho', pic: 'TA9', pct: 0.2 }], overrides: [{ site: 'DC A', position: 'Nhân viên Kho', perIntern: 1 }] };
    expect(short(splitWeek([need(10)], [], c))).toEqual(['Intern1:1', 'Intern2:1', 'TA1:6', 'TA9:2']);
  });
  it('giao tay thay phần TA và Intern, giữ người hỗ trợ chưa được nêu tên', () => {
    const c = { ...cfg, support: [{ site: 'DC A', position: 'Nhân viên Kho', pic: 'TA9', pct: 0.2 }] };
    const rows = splitWeek([need(10)], [{ site: 'DC A', position: 'Nhân viên Kho', pic: 'TA2', value: 7 }], c);
    expect(short(rows)).toEqual(['TA2:7', 'TA9:2']);
  });
  it('giao tay cho kho · vị trí ngoài danh sách đang tuyển vẫn hiện', () => {
    const rows = splitWeek([], [{ site: 'DC C', position: 'Giám sát kho', pic: 'TA3', value: 2 }], cfg);
    expect(rows).toMatchObject([{ pic: 'TA3', site: 'DC C', target: 2, manual: true }]);
  });
  it('vị trí không Critical/Urgent không chia', () => {
    expect(splitWeek([need(4, { status: 'Normal' })], [], cfg)).toEqual([]);
  });
});

describe('needsOfWeek', () => {
  it('cộng Needs của các dòng FFM cùng kho · vị trí, chỉ lấy dòng đang tuyển', () => {
    const p = (pic: string, status: string, n: number) => ({ site: 'DC A', position: 'NV', region: 'Miền Bắc', rank: '6', pic, weeks: { '51': { status, needs: n } } });
    expect(needsOfWeek([p('TA0', 'Normal', 9), p('TA1', 'Urgent', 2), p('TA2', 'Critical', 3)], 51))
      .toMatchObject([{ ta: 'TA1', status: 'Urgent', needs: 5 }]);
  });
});

describe('withActuals', () => {
  it('dòng TA tự động nhận phần còn lại của kho · vị trí', () => {
    const rows = splitWeek([need(9)], [], cfg);
    const at = { site: 'DC A', position: 'Nhân viên Kho' };
    const out = withActuals(rows, [
      { ...at, pic: 'TA1', counts: [5, 0, 0, 0, 0, 1] },
      { ...at, pic: 'TA-khac', counts: [3, 0, 0, 0, 0, 0] },
      { ...at, pic: 'Intern1', counts: [4, 0, 0, 0, 0, 2] },
    ]);
    const get = (pic: string) => out.find((r) => r.pic === pic)!.actual;
    expect(get('TA1')).toEqual([8, 0, 0, 0, 0, 1]);
    expect(get('Intern1')).toEqual([4, 0, 0, 0, 0, 2]);
    expect(get('Intern2')).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe('actionStatus', () => {
  const plan = [80, 50, 30, 20, 12, 10];
  it.each([
    [[80, 50, 30, 20, 12, 10], '✅ Đạt target'],
    [[0, 0, 0, 0, 0, 0], '🔴 Chưa có ứng viên'],
    [[70, 45, 28, 18, 11, 3], '🟢 Đúng tiến độ'],
    [[10, 45, 28, 18, 11, 3], '⚠️ Đẩy sourcing'],
    [[70, 45, 28, 2, 11, 3], '🔻 Xem lại SU'],
  ])('%j → %s', (actual, want) => expect(actionStatus(plan, actual)).toBe(want));
  it('target 0', () => expect(actionStatus([0, 0, 0, 0, 0, 0], [3, 0, 0, 0, 0, 0])).toBe('➕ Hỗ trợ ngoài target'));
});

describe('splitForPerson: giao một kho cho một người, giữ phần người khác', () => {
  const unit = { site: 'DC A', position: 'Nhân viên Kho' };
  const give = (needs: SplitNeed[], manual: { pic: string; value: number }[], pic: string, value: number | null, c = cfg) => {
    const r = splitForPerson(needs, manual.map((m) => ({ ...unit, ...m })), c, { ...unit, pic }, value);
    return { list: r.list.map((x) => `${x.pic}:${x.value}`), others: r.others.map((x) => `${x.pic}:${x.value}`), needs: r.needs };
  };
  it('đang chia tự động: trừ vào TA trước, tổng vẫn bằng Needs', () => {
    expect(give([need(9)], [], 'TA2', 4)).toEqual({ list: ['TA1:1', 'Intern1:2', 'Intern2:2', 'TA2:4'], others: ['TA1:1', 'Intern1:2', 'Intern2:2'], needs: 9 });
  });
  it('giao hết Needs thì người đó phụ trách cả kho', () => {
    expect(give([need(9)], [], 'TA2', 9).list).toEqual(['TA2:9']);
  });
  it('người hỗ trợ bị trừ hết vẫn ghi 0 để cấu hình không cộng lại', () => {
    const c = { ...cfg, internShare: {}, support: [{ ...unit, pic: 'TA9', pct: 0.2 }] };
    const r = give([need(10)], [], 'TA2', 10, c);
    expect(r).toEqual({ list: ['TA9:0', 'TA2:10'], others: [], needs: 10 });
    expect(short(splitWeek([need(10)], [{ ...unit, pic: 'TA9', value: 0 }, { ...unit, pic: 'TA2', value: 10 }], c))).toEqual(['TA2:10']);
  });
  it('đang giao tay: người khác giữ nguyên, người này đổi số hoặc được bỏ ra', () => {
    const manual = [{ pic: 'TA1', value: 5 }, { pic: 'TA2', value: 4 }];
    expect(give([need(9)], manual, 'TA2', 3).list).toEqual(['TA1:5', 'TA2:3']);
    expect(give([need(9)], manual, 'TA2', null).list).toEqual(['TA1:5']);
  });
  it('bỏ người giao tay duy nhất thì về chia tự động', () => {
    expect(give([need(9)], [{ pic: 'TA2', value: 9 }], 'TA2', null)).toEqual({ list: [], others: ['TA1:5', 'Intern1:2', 'Intern2:2'], needs: 9 });
  });
  it('vị trí không có Needs vẫn giao được', () => {
    expect(give([], [], 'TA2', 2)).toEqual({ list: ['TA2:2'], others: [], needs: 0 });
  });
});

describe('removeFromSplit: xóa target của một người', () => {
  const unit = { site: 'DC A', position: 'Nhân viên Kho' };
  const after = (needs: SplitNeed[], manual: { pic: string; value: number }[], pic: string, c = cfg) => {
    const list = removeFromSplit(needs, manual.map((m) => ({ ...unit, ...m })), c, { ...unit, pic });
    return list && short(splitWeek(needs, list.map((m) => ({ ...unit, ...m })), c));
  };
  it('dòng chia tự động: người khác giữ nguyên, không ai nhận phần vừa xóa', () => {
    expect(after([need(9)], [], 'TA1')).toEqual(['Intern1:2', 'Intern2:2']);
    expect(after([need(9)], [], 'Intern1')).toEqual(['Intern2:2', 'TA1:5']);
  });
  it('dòng giao tay: chỉ mất người bị xóa', () => {
    expect(after([need(6)], [{ pic: 'TA1', value: 4 }, { pic: 'TA2', value: 2 }], 'TA2')).toEqual(['TA1:4']);
  });
  it('người duy nhất: dòng mất hẳn, không quay về chia tự động', () => {
    expect(after([need(1, { rank: '5' })], [], 'TA1')).toEqual([]);
    expect(after([need(6)], [{ pic: 'TA1', value: 4 }], 'TA1')).toEqual([]);
  });
  it('người hỗ trợ theo cấu hình: xóa rồi không tự hiện lại', () => {
    const c = { ...cfg, support: [{ ...unit, pic: 'TA9', pct: 0.2 }] };
    expect(after([need(10)], [], 'TA9', c)).toEqual(['Intern1:3', 'Intern2:2', 'TA1:3']);
  });
  it('phần chưa có người phụ trách: không xóa để khỏi mất số', () => {
    expect(after([need(9, { ta: '' })], [], 'Intern1')).toBeNull();
  });
});
