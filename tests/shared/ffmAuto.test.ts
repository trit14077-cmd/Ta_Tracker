import { describe, expect, it } from 'vitest';
import { applyAutoCounts, liveFfm, type FfmAutoCount } from '../../shared/ffmAuto.ts';
import type { FfmPosition } from '../../shared/ffm.ts';

const pos = (o: Partial<FfmPosition> = {}): FfmPosition => ({
  dept: 'Ambient FMCG', region: 'Miền Nam', site: 'FMCG Sóng Thần-New', position: 'Thủ kho', pic: '', rank: '6A', ap: 10,
  weeks: {
    1: { request: 10, actual_begin: 5, actual_end: 4, attrition: 1, needs: 6, gap: 6, ffm_rq: 0.4, ffm_ap: 0.4, gap_needs: 6 },
    2: { request: 10, actual_begin: 4, actual_end: 4, gap: 6, ffm_rq: 0.4, ffm_ap: 0.4, gap_needs: 0 },
  }, ...o,
});
const c = (o: Partial<FfmAutoCount> = {}): FfmAutoCount => ({ region: 'Miền Nam', site: 'FMCG Sóng Thần (New)', position: 'Thủ Kho', rank: '6A', week: 1, ob: 2, incoming: 0, ...o });

describe('OB, Incoming tự đếm từ hồ sơ', () => {
  it('OB cộng vào Actual End, đẩy sang tuần sau, GAP/Needs trừ OB', () => {
    const { positions: [p], missed } = applyAutoCounts([pos()], [c(), c({ week: 2, ob: 0, incoming: 3 })]);
    expect(missed).toEqual([]);
    expect(p.weeks[1]).toMatchObject({ ob: 2, incoming: 0, actual_begin: 5, actual_end: 6, gap: 4, ffm_rq: 0.6, ffm_ap: 0.6, gap_needs: 4 });
    expect(p.weeks[2]).toMatchObject({ ob: 0, incoming: 3, actual_begin: 6, actual_end: 6, gap: 4 });
  });
  it('thay số OB đã gõ tay, không cộng hai lần', () => {
    const typed = pos();
    typed.weeks[1] = { ...typed.weeks[1], ob: 2, actual_end: 6 };
    typed.weeks[2] = { ...typed.weeks[2], actual_begin: 6, actual_end: 6 };
    expect(applyAutoCounts([typed], [c({ ob: 2 })]).positions[0].weeks[1].actual_end).toBe(6);
    expect(applyAutoCounts([typed], []).positions[0].weeks[2]).toMatchObject({ actual_begin: 4, actual_end: 4 });
  });
  it('khớp tên kho và chức danh viết khác, Head Office theo thành phố', () => {
    const list = [pos({ site: 'HO-HCM', position: 'Chuyên viên Tiền lương và Phúc lợi' }), pos({ site: 'FMCG Đồng Nai-VNCF', position: 'Nhân viên Kiểm soát Số liệu Kho vận' })];
    const r = applyAutoCounts(list, [
      c({ site: 'Head Office', position: 'Chuyên viên Tiền lương & Phúc lợi' }),
      c({ site: 'TTPP Đồng Nai 1 - VinaCafe', position: 'Nhân viên Kiểm soát Dữ liệu Kho vận' }),
    ]);
    expect(r.missed).toEqual([]);
    expect(r.positions.map((p) => p.weeks[1].ob)).toEqual([2, 2]);
  });
  it('nhiều dòng trùng thì vào đúng Rank, chỉ tính một lần', () => {
    const list = [pos({ rank: '5C' }), pos({ rank: '5A/5B', line: 1 })];
    const ob = (rank: string) => applyAutoCounts(list, [c({ rank })]).positions.map((p) => p.weeks[1].ob);
    expect(ob('5B')).toEqual([0, 2]);
    expect(ob('5C')).toEqual([2, 0]);
    expect(ob('')).toEqual([2, 0]);
  });
  it('sai vùng hoặc vị trí lạ thì báo chưa khớp; tuần ngoài bảng thì bỏ qua', () => {
    const r = applyAutoCounts([pos()], [c({ region: 'Miền Bắc' }), c({ position: 'Lạ' }), c({ week: 30 })]);
    expect(r.missed).toHaveLength(2);
    expect(r.positions[0].weeks[1]).toMatchObject({ ob: 0, actual_end: 4 });
  });
  it('không có số đếm thì giữ nguyên; số hiển thị gồm cả thuyên chuyển', () => {
    const list = [pos()];
    expect(applyAutoCounts(list, null).positions).toBe(list);
    const key = { dept: 'Ambient FMCG', region: 'Miền Nam', site: 'FMCG Sóng Thần-New', position: 'Thủ kho' };
    const [p] = liveFfm({ positions: list, auto: [c()], transfers: [{ id: 1, year: 2027, week: 2, effective_date: '2027-01-12', from: null, to: key, qty: 1, note: '' }] });
    expect(p.weeks[2]).toMatchObject({ actual_begin: 6, actual_end: 7, gap: 3 });
  });
});
