// Tab "Hướng dẫn": ai đăng nhập cũng đọc được. Mỗi tab của app có: làm được việc gì (bấm mở từng bước)
// và dữ liệu đi từ đâu đến đâu. Nội dung nằm trong guide/guide.vi.json (chỉ tiếng Việt, người soạn sửa không cần đụng code).
import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, Cloud, Database, Eye, Globe, LifeBuoy, Search, Server, ShieldCheck, User } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { BTN } from './ui.tsx';
import type { UserProfile } from '../services/authService.ts';
import guide from '../guide/guide.vi.json';

type Job = { title: string; desc: string; steps?: string[]; warn?: string };
type GuideTab = { id: string; group: number; who: 'all' | 'admin'; whoText: string; purpose: string; jobs: Job[]; flow: string[]; timeline?: { title: string; desc: string }[] };
const GROUPS = guide.groups as string[];
const TABS = guide.tabs as GuideTab[];

const FLOW_STAGES: { label: string; icon: LucideIcon }[] = [
  { label: 'Bạn nhập', icon: User },
  { label: 'Hệ thống kiểm tra', icon: ShieldCheck },
  { label: 'Lưu tại', icon: Database },
  { label: 'Ai xem', icon: Eye },
];
const FLOW_TECH = [
  'Trình duyệt chạy giao diện.',
  'Cloudflare Pages phát giao diện và chuyển lệnh sang máy chủ riêng.',
  'Caddy giữ HTTPS, GoTrue kiểm tra đăng nhập, PostgREST gọi hàm database.',
  'Bảng trong Postgres, quyền được kiểm tra ở database. Sao lưu mỗi đêm.',
];
const SYSTEM: { title: string; text: string; tech: string; icon: LucideIcon }[] = [
  { title: 'Bạn thao tác', text: 'Bấm nút trên màn hình.', tech: 'Trình duyệt chạy giao diện.', icon: User },
  { title: 'Trang web', text: 'Giao diện TA Tracker.', tech: 'Cloudflare Pages và proxy.', icon: Globe },
  { title: 'Máy chủ riêng', text: 'Kiểm tra bạn là ai và được làm gì.', tech: 'Caddy, GoTrue, PostgREST, các hàm Deno.', icon: Server },
  { title: 'Cơ sở dữ liệu', text: 'Nơi lưu toàn bộ hồ sơ.', tech: 'Postgres.', icon: Database },
  { title: 'Sao lưu', text: 'Mỗi đêm có một bản dự phòng.', tech: 'Cloud Storage.', icon: Cloud },
];
const POPULAR: { tab: string; label: string; hint: string }[] = [
  { tab: 'candidates', label: 'Thêm ứng viên mới', hint: 'Tab Ứng viên' },
  { tab: 'follow_wd', label: 'Tick checklist WD', hint: 'Tab Theo dõi WD' },
  { tab: 'bonus', label: 'Xem bonus của tôi', hint: 'Tab Bonus' },
  { tab: 'reports', label: 'Xem báo cáo', hint: 'Tab Báo cáo' },
  { tab: 'help', label: 'Báo lỗi hoặc góp ý', hint: 'Tab Help / Góp ý' },
];

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();
const CARD = 'bg-white rounded-xl border border-[#E6EAF1] shadow-sm';

const FlowRow: React.FC<{ nodes: { title: string; text: string; tech: string; icon: LucideIcon }[]; tech: boolean }> = ({ nodes, tech }) => (
  <ol className="grid gap-5 sm:gap-0" style={{ gridTemplateColumns: `repeat(${nodes.length}, minmax(0, 1fr))` }}>
    {nodes.map((n, i) => (
      <li key={n.title} className="relative text-center px-2 max-sm:col-span-full max-sm:flex max-sm:gap-3 max-sm:text-left">
        {i < nodes.length - 1 && <span aria-hidden="true" className="max-sm:hidden absolute top-[30px] left-[calc(50%+38px)] right-[calc(-50%+38px)] h-0.5 bg-[#10205E]/25" />}
        {i < nodes.length - 1 && <ArrowRight aria-hidden="true" className="max-sm:hidden absolute top-[22px] right-[calc(-50%+22px)] w-4 h-4 text-[#10205E]/60" />}
        <span className="relative mx-auto max-sm:mx-0 mb-2 w-[60px] h-[60px] shrink-0 rounded-full bg-[#EEF2FF] text-[#10205E] ring-2 ring-[#10205E]/30 grid place-items-center">
          <n.icon className="w-6 h-6" />
        </span>
        <span className="block">
          <b className="block text-[15px] text-slate-900">{n.title}</b>
          <span className="block text-sm text-slate-600 leading-snug mt-0.5">{n.text}</span>
          {tech && <span className="block mt-2 text-xs text-slate-700 bg-slate-100 rounded-md px-2 py-1 text-left">{n.tech}</span>}
        </span>
      </li>
    ))}
  </ol>
);

const TechToggle: React.FC<{ on: boolean; set: (v: boolean) => void }> = ({ on, set }) => (
  <button type="button" aria-pressed={on} onClick={() => set(!on)} className={`text-xs font-semibold rounded-full border px-3 py-1 ${on ? 'bg-[#10205E] text-white border-[#10205E]' : 'bg-white text-slate-600 border-[#D5DBE6]'}`}>
    {on ? 'Chi tiết kỹ thuật: đang bật' : 'Chi tiết kỹ thuật: tắt'}
  </button>
);

const JobItem: React.FC<{ job: Job; n: number }> = ({ job, n }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className={`${CARD} overflow-hidden`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="w-full flex items-center gap-3 px-4 py-3.5 text-left">
        <span className="w-7 h-7 shrink-0 rounded-full bg-[#EEF2FF] text-[#10205E] text-sm font-bold grid place-items-center">{n}</span>
        <span className="min-w-0 flex-1">
          <b className="block text-[15px] text-slate-900">{job.title}</b>
          <span className="block text-sm text-slate-600">{job.desc}</span>
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-4 pb-4 pl-[3.75rem]">
          {job.steps ? (
            <ol className="space-y-2">
              {job.steps.map((s, i) => (
                <li key={s} className="flex gap-2.5 text-[14.5px] text-slate-800">
                  <span className="w-6 h-6 shrink-0 rounded-full bg-[#10205E] text-white text-xs font-bold grid place-items-center mt-0.5">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-slate-600 bg-slate-50 rounded-lg px-3 py-2">Hướng dẫn từng bước cho việc này đang được soạn.</p>
          )}
          {job.warn && <p className="mt-3 text-sm bg-amber-50 border-l-4 border-amber-500 rounded-md px-3 py-2 text-amber-900">{job.warn}</p>}
        </div>
      )}
    </div>
  );
};

const TabGuide: React.FC<{ tab: GuideTab; label: string; tech: boolean; setTech: (v: boolean) => void; onOpenTab: (id: string) => void; prev?: string; next?: string; go: (id: string) => void; labelOf: (id: string) => string }> = ({ tab, label, tech, setTech, onOpenTab, prev, next, go, labelOf }) => {
  const [voted, setVoted] = useState<'' | 'yes' | 'no'>('');
  const nodes = FLOW_STAGES.map((s, i) => ({ title: s.label, text: tab.flow[i] ?? '', tech: FLOW_TECH[i], icon: s.icon }));
  return (
    <div className="space-y-6">
      <div className={`${CARD} p-5 flex flex-wrap items-start gap-3`}>
        <div className="min-w-0 flex-1">
          <div className="text-xs text-slate-500 mb-1">{GROUPS[tab.group]}</div>
          <h2 className="text-2xl font-bold text-slate-900">{label}</h2>
          <p className="text-[15px] text-slate-600 mt-1 max-w-[62ch]">{tab.purpose}</p>
          <span className={`inline-block mt-3 text-xs font-semibold rounded-full px-3 py-1 ${tab.who === 'admin' ? 'bg-red-50 text-red-800' : 'bg-[#EEF2FF] text-[#1e3a8a]'}`}>{tab.whoText}</span>
        </div>
        {tab.id !== 'guide' && <button type="button" className={BTN.primary} onClick={() => onOpenTab(tab.id)}>{`Mở tab ${label}`}</button>}
      </div>

      <section>
        <h3 className="text-lg font-bold text-slate-900">Làm được những việc gì</h3>
        <p className="text-sm text-slate-600 mb-3">Bấm vào một việc để xem cách làm.</p>
        <div className="space-y-2.5">{tab.jobs.map((j, i) => <JobItem key={j.title} job={j} n={i + 1} />)}</div>
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Dữ liệu đi từ đâu đến đâu</h3>
            <p className="text-sm text-slate-600">Để biết thông tin bạn nhập được dùng thế nào và ai nhìn thấy nó.</p>
          </div>
          <TechToggle on={tech} set={setTech} />
        </div>
        <div className={`${CARD} p-5`}><FlowRow nodes={nodes} tech={tech} /></div>
      </section>

      {tab.timeline && (
        <section>
          <h3 className="text-lg font-bold text-slate-900">Đi chi tiết một lượt gửi</h3>
          <p className="text-sm text-slate-600 mb-3">Từ lúc bấm Gửi đến lúc Admin thấy.</p>
          <ol className={`${CARD} p-5 space-y-3`}>
            {tab.timeline.map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span className="w-7 h-7 shrink-0 rounded-full bg-[#10205E] text-white text-sm font-bold grid place-items-center">{i + 1}</span>
                <span><b className="block text-[15px]">{s.title}</b><span className="text-sm text-slate-600">{s.desc}</span></span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className={`${CARD} p-4 flex flex-wrap items-center gap-3`}>
        <b className="mr-auto text-[15px]">Bài này có giúp ích không?</b>
        <button type="button" className={BTN.outline} onClick={() => setVoted('yes')}>Có</button>
        <button type="button" className={BTN.outline} onClick={() => setVoted('no')}>Chưa rõ</button>
        {voted === 'yes' && <span className="text-sm text-slate-600">Cảm ơn bạn!</span>}
        {voted === 'no' && (
          <span className="text-sm text-slate-600">
            Hãy báo cho nhóm ở tab{' '}
            <button type="button" className="text-[#10205E] font-semibold underline inline-flex items-center gap-1" onClick={() => onOpenTab('help')}><LifeBuoy className="w-3.5 h-3.5" />Help / Góp ý</button>
            {' '}để bài được sửa.
          </span>
        )}
      </div>

      <div className="flex justify-between gap-2">
        {prev ? <button type="button" className={BTN.outline} onClick={() => go(prev)}>{`← ${labelOf(prev)}`}</button> : <span />}
        {next ? <button type="button" className={BTN.outline} onClick={() => go(next)}>{`${labelOf(next)} →`}</button> : <span />}
      </div>
    </div>
  );
};

export const GuideView: React.FC<{ user: UserProfile; labels: Record<string, string>; onOpenTab: (id: string) => void }> = ({ user, labels, onOpenTab }) => {
  const isAdmin = user.role === 'admin';
  const [cur, setCur] = useState<string>('');
  const [q, setQ] = useState('');
  const [tech, setTech] = useState(false);
  const labelOf = (id: string) => labels[id] ?? id;
  const visible = useMemo(() => TABS.filter((t) => isAdmin || t.who !== 'admin'), [isAdmin]);
  const list = useMemo(() => {
    const f = fold(q.trim());
    return f ? visible.filter((t) => fold(`${labels[t.id] ?? t.id} ${t.purpose} ${t.jobs.map((j) => `${j.title} ${j.desc}`).join(' ')}`).includes(f)) : visible;
  }, [visible, q, labels]);
  const idx = visible.findIndex((t) => t.id === cur);
  const tab = idx >= 0 ? visible[idx] : undefined;
  const go = (id: string) => { setCur(id); window.scrollTo({ top: 0 }); };

  return (
    <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)] items-start">
      <aside className={`${CARD} p-3 lg:sticky lg:top-3 lg:max-h-[calc(100vh-24px)] lg:overflow-auto`}>
        <label className="relative block mb-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm: thêm ứng viên, bonus..." aria-label="Tìm hướng dẫn" className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#D5DBE6] text-sm focus:outline-none focus:border-[#10205E]" />
        </label>
        <button type="button" onClick={() => go('')} className={`w-full text-left px-3 py-2 rounded-lg text-sm ${!tab ? 'bg-[#10205E] text-white font-semibold' : 'text-slate-700 hover:bg-slate-100'}`}>Trang chủ hướng dẫn</button>
        {GROUPS.map((g, gi) => {
          const items = list.filter((t) => t.group === gi);
          if (!items.length) return null;
          return (
            <div key={g} className="mt-3">
              <div className="px-3 pb-1 text-[11px] uppercase tracking-wider font-semibold text-slate-500">{g}</div>
              {items.map((t) => (
                <button key={t.id} type="button" onClick={() => go(t.id)} className={`w-full text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2 ${cur === t.id ? 'bg-[#10205E] text-white font-semibold' : 'text-slate-700 hover:bg-slate-100'}`}>
                  <span className="truncate">{labelOf(t.id)}</span>
                  {t.who === 'admin' && <span className="ml-auto text-[10px] rounded-full bg-red-100 text-red-800 px-1.5">Admin</span>}
                </button>
              ))}
            </div>
          );
        })}
        {q && list.length === 0 && <p className="px-3 py-4 text-sm text-slate-500">Không thấy kết quả.</p>}
      </aside>

      <div className="min-w-0">
        {tab ? (
          <TabGuide tab={tab} label={labelOf(tab.id)} tech={tech} setTech={setTech} onOpenTab={onOpenTab} go={go} labelOf={labelOf}
            prev={idx > 0 ? visible[idx - 1].id : undefined} next={idx < visible.length - 1 ? visible[idx + 1].id : undefined} />
        ) : (
          <div className="space-y-7">
            <section>
              <h2 className="text-2xl font-bold text-slate-900">Bạn muốn làm gì?</h2>
              <p className="text-[15px] text-slate-600 mb-3">Chọn một việc hay làm, hoặc gõ vào ô tìm kiếm bên trái.</p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {POPULAR.filter((p) => visible.some((t) => t.id === p.tab)).map((p) => (
                  <button key={p.label} type="button" onClick={() => go(p.tab)} className={`${CARD} p-4 text-left hover:border-[#10205E] transition-colors`}>
                    <b className="block text-[15px] text-slate-900">{p.label}</b>
                    <span className="text-sm text-slate-600">{p.hint}</span>
                  </button>
                ))}
              </div>
            </section>
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Hệ thống chạy thế nào?</h3>
                  <p className="text-sm text-slate-600">Ví dụ: bạn bấm Lưu hồ sơ.</p>
                </div>
                <TechToggle on={tech} set={setTech} />
              </div>
              <div className={`${CARD} p-5`}><FlowRow nodes={SYSTEM} tech={tech} /></div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
