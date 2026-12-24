// Tab Bonus > Cấu hình (chỉ Admin). Form nhập liệu cho người không rành kỹ thuật; thuật ngữ theo PHAN_TICH_BONUS (Eligible, Base/Target/Outperformance/Outstanding, Scheme…).
// Quy tắc tính: shared/bonus/*.ts. Mức tiền đổi chỉ áp cho kỳ chưa chốt; kỳ đã chốt giữ số cũ.
import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { bonusService } from '../services/bonusService.ts';
import { REFERRAL_DEFAULT_RATES, cleanReferralRates, type ReferralRates } from '../../../shared/bonus/referral.ts';
import { ONSITE_DEFAULT_CONFIG, cleanOnsiteConfig, type OnsiteConfig } from '../../../shared/bonus/onsite.ts';
import {
  TA_CREDIT_DEFAULT_CONFIG, TA_LEVELS, cleanTaCreditConfig, type TaCreditConfig, type TaLevel, type TaRegion,
} from '../../../shared/bonus/taCredit.ts';
import { FREELANCER_DEFAULT_CONFIG, cleanFreelancerConfig, type FreelancerConfig } from '../../../shared/bonus/freelancer.ts';

type Notice = { ok: boolean; text: string } | null;

const fmtDigits = (s: string) => s.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const isNum = (s: string) => s.trim() !== '' && Number.isFinite(Number(s));
const toNum = (s: string) => Number(s.trim());
const money = (n: number) => fmtDigits(String(Math.round(n)));

const INPUT = 'w-full border border-slate-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#10205E]/30 focus:border-[#10205E]';
const BTN_PRIMARY = 'inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-[#10205E] text-white hover:bg-[#0a4fd6] disabled:opacity-50';
const BTN_GHOST = 'inline-flex items-center gap-2 px-3 py-1.5 text-sm rounded-md border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50';

const Card: React.FC<{ title: string; desc: string; children: React.ReactNode }> = ({ title, desc, children }) => (
  <section className="bg-white border border-slate-200 rounded-xl p-3 sm:p-6 space-y-5">
    <header className="space-y-1">
      <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-600">{desc}</p>
    </header>
    {children}
  </section>
);

const Group: React.FC<{ title: string; hint?: string; children: React.ReactNode }> = ({ title, hint, children }) => (
  <div className="space-y-2">
    <div>
      <div className="text-sm font-medium text-slate-800">{title}</div>
      {hint && <div className="text-xs text-slate-500">{hint}</div>}
    </div>
    {children}
  </div>
);

const MoneyInput: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <div className="relative">
    <input inputMode="numeric" className={`${INPUT} pr-10 text-right tabular-nums`} value={fmtDigits(value)}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} />
    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">đ</span>
  </div>
);

const NumInput: React.FC<{ value: string; onChange: (v: string) => void; suffix?: string; placeholder?: string }> = ({ value, onChange, suffix, placeholder }) => (
  <div className="relative">
    <input inputMode="decimal" placeholder={placeholder} className={`${INPUT} ${suffix ? 'pr-16' : ''} text-right tabular-nums`} value={value}
      onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))} />
    {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">{suffix}</span>}
  </div>
);

const SaveBar: React.FC<{ busy: boolean; notice: Notice; onSave: () => void; current: string }> = ({ busy, notice, onSave, current }) => (
  <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
    <button className={BTN_PRIMARY} disabled={busy} onClick={onSave}><Save className="w-4 h-4" /> Lưu thay đổi</button>
    <span className="text-sm text-slate-500">{current}</span>
    {notice && <span className={`text-sm ${notice.ok ? 'text-emerald-700' : 'text-red-600'}`}>{notice.text}</span>}
  </div>
);

const errText = (e: unknown) => (e instanceof Error ? e.message : 'Có lỗi xảy ra. Thử lại sau.');

// ---------------- Referral ----------------
export const ReferralSettings: React.FC = () => {
  const [rates, setRates] = useState<ReferralRates>(REFERRAL_DEFAULT_RATES);
  const [byDc, setByDc] = useState<[string, string][]>([]);
  const [cand, setCand] = useState('');
  const [def, setDef] = useState('');
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);

  const fill = (r: ReferralRates) => {
    setRates(r);
    setCand(String(r.candidate));
    setDef(String(r.referrerDefault));
    setByDc(Object.entries(r.referrerByDc).map(([k, v]) => [k, String(v)]));
  };
  useEffect(() => { bonusService.referralRates().then(fill).catch((e) => setNotice({ ok: false, text: errText(e) })); }, []);

  const save = async () => {
    if (!isNum(cand) || !isNum(def) || byDc.some(([, v]) => v !== '' && !isNum(v))) {
      setNotice({ ok: false, text: 'Số tiền phải là số, không để trống.' }); return;
    }
    const map: Record<string, number> = {};
    for (const [k, v] of byDc) if (k.trim() && v !== '') map[k.trim()] = toNum(v);
    const next = cleanReferralRates({ candidate: toNum(cand), referrerDefault: toNum(def), referrerByDc: map });
    setBusy(true);
    try {
      await bonusService.saveSettings('referral', { ...next });
      fill(next);
      setNotice({ ok: true, text: 'Đã lưu. Kỳ đã chốt giữ mức cũ.' });
    } catch (e) { setNotice({ ok: false, text: errText(e) }); } finally { setBusy(false); }
  };

  return (
    <Card title="Referral – giới thiệu nội bộ"
      desc="Tiền thưởng cho ứng viên được giới thiệu (Eligible for payment = Yes) và cho nhân viên giới thiệu. Nếu Eligible = No thì cả hai đều 0đ.">
      <Group title="Ứng viên được giới thiệu">
        <div className="max-w-xs"><MoneyInput value={cand} onChange={setCand} /></div>
      </Group>
      <Group title="Người giới thiệu – mức chung" hint="Áp dụng khi DC của ứng viên không có mức riêng bên dưới.">
        <div className="max-w-xs"><MoneyInput value={def} onChange={setDef} /></div>
      </Group>
      <Group title="Người giới thiệu – mức riêng theo DC của ứng viên" hint="Ví dụ: Retail Hưng Yên có mức riêng 1,500,000 đ.">
        <div className="max-w-2xl space-y-2">
          {byDc.map(([k, v], i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-3 items-center">
              <input className={INPUT} value={k} placeholder="Tên DC" onChange={(e) => setByDc((o) => o.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
              <MoneyInput value={v} onChange={(nv) => setByDc((o) => o.map((x, j) => (j === i ? [x[0], nv] : x)))} />
              <button className="p-2 text-slate-500 hover:text-red-600" title="Xóa dòng" onClick={() => setByDc((o) => o.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          <button className={BTN_GHOST} onClick={() => setByDc((o) => [...o, ['', '']])}><Plus className="w-4 h-4" /> Thêm DC</button>
        </div>
      </Group>
      <SaveBar busy={busy} notice={notice} onSave={save}
        current={`Đang áp dụng: ứng viên ${money(rates.candidate)} đ · người giới thiệu ${money(rates.referrerDefault)} đ`} />
    </Card>
  );
};

// ---------------- Onsite ----------------
export const OnsiteSettings: React.FC = () => {
  const [cfg, setCfg] = useState<OnsiteConfig>(ONSITE_DEFAULT_CONFIG);
  const [rate, setRate] = useState('');
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const fill = (c: OnsiteConfig) => { setCfg(c); setRate(String(c.ratePerDay)); };
  useEffect(() => { bonusService.onsiteConfig().then(fill).catch((e) => setNotice({ ok: false, text: errText(e) })); }, []);

  const save = async () => {
    if (!isNum(rate)) { setNotice({ ok: false, text: 'Số tiền phải là số, không để trống.' }); return; }
    const next = cleanOnsiteConfig({ ratePerDay: toNum(rate) });
    setBusy(true);
    try {
      await bonusService.saveSettings('onsite', { ...next });
      fill(next);
      setNotice({ ok: true, text: 'Đã lưu. Kỳ đã chốt giữ mức cũ.' });
    } catch (e) { setNotice({ ok: false, text: errText(e) }); } finally { setBusy(false); }
  };

  return (
    <Card title="Phụ cấp Onsite"
      desc="Mỗi ngày TA đi onsite được nhận một khoản cố định. Số ngày onsite nhập ở tab Onsite.">
      <Group title="Số tiền cho mỗi ngày onsite">
        <div className="max-w-xs"><MoneyInput value={rate} onChange={setRate} /></div>
      </Group>
      <SaveBar busy={busy} notice={notice} onSave={save} current={`Đang áp dụng: ${money(cfg.ratePerDay)} đ / ngày`} />
    </Card>
  );
};

// ---------------- TA Credit ----------------
const RANK_ROWS: [string, string][] = [
  ['6', 'Rank 6'], ['5', 'Rank 5'], ['4', 'Rank 4'], ['3', 'Rank 3 – Operation'], ['3BO', 'Rank 3 – Back Office'], ['2', 'Rank 2'],
];
const REGIONS: [TaRegion, string][] = [['North', 'Miền Bắc'], ['South', 'Miền Nam & Miền Trung']];
const LEVEL_LABEL: Record<TaLevel, string> = { Senior: 'Senior', Middle: 'Middle', Junior: 'Junior', Intern: 'Intern' };

type TierForm = Record<TaRegion, Record<TaLevel, [string, string, string]>>;

export const TaCreditSettings: React.FC = () => {
  const [cfg, setCfg] = useState<TaCreditConfig>(TA_CREDIT_DEFAULT_CONFIG);
  const [minDays, setMinDays] = useState('');
  const [rates, setRates] = useState<[string, string, string]>(['', '', '']);
  const [intern, setIntern] = useState('');
  const [sites, setSites] = useState<[string, string][]>([]);
  const [rank, setRank] = useState<Record<string, Record<TaRegion, string>>>({});
  const [tiers, setTiers] = useState<TierForm>({} as TierForm);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);

  const fill = (c: TaCreditConfig) => {
    setCfg(c);
    setMinDays(String(c.minDays));
    setRates([String(c.rates[1]), String(c.rates[2]), String(c.rates[3])]);
    setIntern(String(c.internBaseRate));
    setSites(Object.entries(c.creditSites).map(([k, v]) => [k, String(v)]));
    const r: Record<string, Record<TaRegion, string>> = {};
    for (const [k] of RANK_ROWS) r[k] = { North: String(c.rankCredits.North[k] ?? ''), South: String(c.rankCredits.South[k] ?? '') };
    setRank(r);
    const t = {} as TierForm;
    for (const [reg] of REGIONS) {
      t[reg] = {} as Record<TaLevel, [string, string, string]>;
      for (const lv of TA_LEVELS) t[reg][lv] = c.tiers[reg][lv].map(String) as [string, string, string];
    }
    setTiers(t);
  };
  useEffect(() => { bonusService.taCreditConfig().then(fill).catch((e) => setNotice({ ok: false, text: errText(e) })); }, []);

  const save = async () => {
    const all: string[] = [minDays, intern, ...rates, ...sites.map((s) => s[1]), ...RANK_ROWS.flatMap(([k]) => [rank[k]?.North ?? '', rank[k]?.South ?? '']),
      ...REGIONS.flatMap(([reg]) => TA_LEVELS.flatMap((lv) => tiers[reg]?.[lv] ?? ['', '', '']))];
    if (!all.every(isNum)) { setNotice({ ok: false, text: 'Có ô trống hoặc không phải số. Kiểm tra lại các ô màu đỏ.' }); return; }
    const next = cleanTaCreditConfig({
      ...cfg,
      minDays: toNum(minDays),
      rates: [0, toNum(rates[0]), toNum(rates[1]), toNum(rates[2])],
      internBaseRate: toNum(intern),
      creditSites: Object.fromEntries(sites.filter(([n]) => n.trim()).map(([n, c]) => [n.trim(), toNum(c)])),
      rankCredits: {
        North: Object.fromEntries(RANK_ROWS.map(([k]) => [k, toNum(rank[k].North)])),
        South: Object.fromEntries(RANK_ROWS.map(([k]) => [k, toNum(rank[k].South)])),
      },
      tiers: Object.fromEntries(REGIONS.map(([reg]) => [reg, Object.fromEntries(TA_LEVELS.map((lv) => [lv, tiers[reg][lv].map(toNum)]))])) as TaCreditConfig['tiers'],
    });
    setBusy(true);
    try {
      await bonusService.saveSettings('ta_credit', { ...next });
      fill(next);
      setNotice({ ok: true, text: 'Đã lưu. Kỳ đã chốt giữ mức cũ.' });
    } catch (e) { setNotice({ ok: false, text: errText(e) }); } finally { setBusy(false); }
  };

  return (
    <Card title="TA Credit – thưởng tuyển dụng"
      desc="Mỗi ứng viên đủ số ngày làm (OB Joined và làm đủ ngày tối thiểu) được quy ra credit. Tổng credit của TA trong tháng nằm ở khung nào thì nhận đơn giá của khung đó.">
      <Group title="Số ngày làm tối thiểu để được tính credit" hint="Tính theo ngày lịch, tới ngày nghỉ việc hoặc ngày chốt.">
        <div className="max-w-xs"><NumInput value={minDays} onChange={setMinDays} suffix="ngày" /></div>
      </Group>

      <Group title="Đơn giá 4 khung (đồng cho mỗi credit)" hint="Base không trả tiền. Target, Outperformance và Outstanding trả theo đơn giá dưới.">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div><div className="text-xs text-slate-500 mb-1">Base</div><div className="text-sm text-slate-500 py-2">Không trả</div></div>
          <div><div className="text-xs text-slate-500 mb-1">Target</div><MoneyInput value={rates[0]} onChange={(v) => setRates([v, rates[1], rates[2]])} /></div>
          <div><div className="text-xs text-slate-500 mb-1">Outperformance</div><MoneyInput value={rates[1]} onChange={(v) => setRates([rates[0], v, rates[2]])} /></div>
          <div><div className="text-xs text-slate-500 mb-1">Outstanding</div><MoneyInput value={rates[2]} onChange={(v) => setRates([rates[0], rates[1], v])} /></div>
        </div>
      </Group>

      <Group title="Đơn giá phần Base của Intern (đồng cho mỗi credit)" hint="Intern được trả tiền cho phần Base. Để 0 nếu không trả.">
        <div className="max-w-xs"><MoneyInput value={intern} onChange={setIntern} /></div>
      </Group>

      <Group title="Credit theo site" hint="Ứng viên OB tại các site này được tính credit cố định.">
        <div className="max-w-2xl space-y-2">
          {sites.map(([n, c], i) => (
            <div key={i} className="grid grid-cols-[1fr_9rem_auto] gap-3 items-center">
              <input className={INPUT} value={n} placeholder="Tên site" onChange={(e) => setSites((o) => o.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
              <NumInput value={c} suffix="credit" onChange={(v) => setSites((o) => o.map((x, j) => (j === i ? [x[0], v] : x)))} />
              <button className="p-2 text-slate-500 hover:text-red-600" title="Xóa dòng" onClick={() => setSites((o) => o.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          <button className={BTN_GHOST} onClick={() => setSites((o) => [...o, ['', '']])}><Plus className="w-4 h-4" /> Thêm site</button>
        </div>
      </Group>

      <Group title="Credit theo rank" hint="Áp dụng cho ứng viên không thuộc các site ở trên. Rank 3 Back Office khác Rank 3 Operation.">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-slate-600">
              <tr>
                <th className="py-2 pr-4 font-medium">Rank</th>
                {REGIONS.map(([reg, label]) => <th key={reg} className="py-2 px-2 font-medium">{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {RANK_ROWS.map(([k, label]) => (
                <tr key={k} className="border-t border-slate-100">
                  <td className="py-2 pr-4 text-slate-800">{label}</td>
                  {REGIONS.map(([reg]) => (
                    <td key={reg} className="py-2 px-2 w-40">
                      <NumInput value={rank[k]?.[reg] ?? ''} suffix="credit" onChange={(v) => setRank((o) => ({ ...o, [k]: { ...o[k], [reg]: v } }))} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Group>

      <Group title="Mốc chia khung theo cấp độ (Level) và vùng của TA" hint="Mỗi số là credit tối đa của khung đó. Ví dụ: Senior miền Bắc Base ≤ 15 nghĩa là từ 16 credit trở lên là Target.">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-slate-600">
              <tr>
                <th rowSpan={2} className="py-2 pr-4 font-medium align-bottom">Cấp độ</th>
                {REGIONS.map(([reg, label]) => <th key={reg} colSpan={3} className="py-2 px-2 font-medium text-center border-l border-slate-200">{label}</th>)}
              </tr>
              <tr className="text-xs text-slate-500">
                {REGIONS.map(([reg]) => ['Base tới', 'Target tới', 'Outperformance tới'].map((h) => <th key={`${reg}-${h}`} className="py-1 px-2 font-normal border-l border-slate-200 first:border-l-0">{h}</th>))}
              </tr>
            </thead>
            <tbody>
              {TA_LEVELS.map((lv) => (
                <tr key={lv} className="border-t border-slate-100">
                  <td className="py-2 pr-4 text-slate-800">{LEVEL_LABEL[lv]}</td>
                  {REGIONS.map(([reg]) => [0, 1, 2].map((idx) => (
                    <td key={`${reg}-${idx}`} className="py-2 px-2 w-32">
                      <NumInput value={tiers[reg]?.[lv]?.[idx] ?? ''} onChange={(v) => setTiers((o) => {
                        const row = [...(o[reg]?.[lv] ?? ['', '', ''])] as [string, string, string];
                        row[idx] = v;
                        return { ...o, [reg]: { ...o[reg], [lv]: row } };
                      })} />
                    </td>
                  )))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="text-xs text-slate-500">Outstanding là từ trên mức Outperformance trở lên, theo đơn giá khung Outstanding.</div>
      </Group>

      <SaveBar busy={busy} notice={notice} onSave={save}
        current={`Đang áp dụng: tối thiểu ${cfg.minDays} ngày · Target ${money(cfg.rates[1])} đ · Outperformance ${money(cfg.rates[2])} đ · Outstanding ${money(cfg.rates[3])} đ · Intern Base ${money(cfg.internBaseRate)} đ / credit`} />
    </Card>
  );
};

// ---------------- Freelancer ----------------
export const FreelancerSettings: React.FC = () => {
  const [cfg, setCfg] = useState<FreelancerConfig>(FREELANCER_DEFAULT_CONFIG);
  const [minDays, setMinDays] = useState('');
  const [pct, setPct] = useState('');
  const [tiers, setTiers] = useState<[string, string][]>([]);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);

  const fill = (c: FreelancerConfig) => {
    setCfg(c);
    setMinDays(String(c.minDays));
    setPct(String(Math.round(c.pitRate * 100)));
    setTiers(c.tiers.map((t) => [t.max == null ? '' : String(t.max), String(t.amount)]));
  };
  useEffect(() => { bonusService.freelancerConfig().then(fill).catch((e) => setNotice({ ok: false, text: errText(e) })); }, []);

  const save = async () => {
    const lastIdx = tiers.length - 1;
    const okTiers = tiers.every(([m, a], i) => isNum(a) && (i === lastIdx ? true : isNum(m)));
    if (!isNum(minDays) || !isNum(pct) || !okTiers) { setNotice({ ok: false, text: 'Có ô trống hoặc không phải số.' }); return; }
    const next = cleanFreelancerConfig({
      minDays: toNum(minDays),
      pitRate: toNum(pct) / 100,
      tiers: tiers.map(([m, a], i) => ({ max: i === lastIdx ? null : toNum(m), amount: toNum(a) })),
    });
    setBusy(true);
    try {
      await bonusService.saveSettings('freelancer', { ...next });
      fill(next);
      setNotice({ ok: true, text: 'Đã lưu. Kỳ đã chốt giữ mức cũ.' });
    } catch (e) { setNotice({ ok: false, text: errText(e) }); } finally { setBusy(false); }
  };

  return (
    <Card title="Freelancer / CTV – thưởng giới thiệu ứng viên"
      desc="Freelancer (CTV) được thưởng khi ứng viên họ giới thiệu làm đủ số ngày. Mức thưởng áp cho cả lô theo tổng số ứng viên đủ điều kiện của CTV trong kỳ. Thuế TNCN được khấu trừ trước khi trả.">
      <Group title="Số ngày làm tối thiểu để được tính" hint="Tính theo ngày lịch kể từ ngày OB.">
        <div className="max-w-xs"><NumInput value={minDays} onChange={setMinDays} suffix="ngày" /></div>
      </Group>

      <Group title="Mức thưởng theo số ứng viên của CTV trong kỳ" hint="Ví dụ: có từ 1 đến 3 ứng viên đủ điều kiện thì mỗi ứng viên được 800,000 đ.">
        <div className="max-w-2xl space-y-2">
          {tiers.map(([m, a], i) => {
            const last = i === tiers.length - 1;
            return (
              <div key={i} className="grid grid-cols-[1fr_1fr] gap-3 items-center">
                <div className="flex items-center gap-2 text-sm text-slate-700">
                  {last
                    ? <span>Từ {tiers[i - 1] ? Number(tiers[i - 1][0]) + 1 : 1} ứng viên trở lên</span>
                    : <>
                        <span className="whitespace-nowrap">Đến</span>
                        <div className="w-28"><NumInput value={m} suffix="người" onChange={(v) => setTiers((o) => o.map((x, j) => (j === i ? [v, x[1]] : x)))} /></div>
                      </>}
                </div>
                <MoneyInput value={a} onChange={(v) => setTiers((o) => o.map((x, j) => (j === i ? [x[0], v] : x)))} />
              </div>
            );
          })}
        </div>
      </Group>

      <Group title="Thuế TNCN khấu trừ" hint="Phần trăm được trừ trên tiền thưởng trước khi trả.">
        <div className="max-w-xs"><NumInput value={pct} onChange={setPct} suffix="%" /></div>
      </Group>

      <SaveBar busy={busy} notice={notice} onSave={save}
        current={`Đang áp dụng: đủ ${cfg.minDays} ngày · thuế ${Math.round(cfg.pitRate * 100)}%`} />
    </Card>
  );
};
