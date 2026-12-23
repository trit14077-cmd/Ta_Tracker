// Chế độ "Tra cứu" của tab Hiring Operation: danh sách vị trí gom theo site (trái) + khung JD (phải), kiểu trang tìm việc.
// Chỉ hiển thị; việc sửa / thêm / xóa do HiringOperationView xử lý (qua các hàm truyền vào).
import React, { useMemo, useState } from 'react';
import { ArrowLeft, ExternalLink, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  buildCandidateSummary,
  groupBySite,
  parseInterviewSteps,
  positionEnTitle,
  rankTone,
  safeHref,
  shortMoney,
  siteLabel,
  type HoRow,
  type RankTone,
} from '../../../shared/hiringOperation.ts';

const TONE_TEXT: Record<RankTone, string> = {
  red: 'text-red-600', orange: 'text-orange-500', blue: 'text-blue-600', green: 'text-emerald-600', slate: 'text-slate-500',
};
const TONE_PILL: Record<RankTone, string> = {
  red: 'border-red-300 text-red-600', orange: 'border-orange-300 text-orange-600', blue: 'border-blue-300 text-blue-600',
  green: 'border-emerald-300 text-emerald-700', slate: 'border-slate-300 text-slate-600',
};

const act = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
const actPrimary = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md border border-[#10205E] bg-[#10205E] text-white hover:bg-[#1B2F7A]';

const CopyBtn: React.FC<{ text: string; label?: string; className?: string }> = ({ text, label = 'Copy', className = '' }) => {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setDone(true); window.setTimeout(() => setDone(false), 1500); }
    catch { window.prompt('Sao chép nội dung:', text); }
  };
  return (
    <button type="button" onClick={() => void copy()} className={className || 'px-2 py-0.5 text-xs rounded border border-slate-200 text-slate-600 hover:bg-slate-50'}>
      {done ? 'Đã copy' : label}
    </button>
  );
};

const Empty: React.FC<{ text: string }> = ({ text }) => <p className="text-sm text-slate-500">{text}</p>;

interface Props {
  list: HoRow[];
  all: HoRow[];
  selId: number | null;
  onSelect: (id: number) => void;
  isAdmin: boolean;
  onEdit: (r: HoRow) => void;
  onAddSameSite: (r: HoRow) => void;
  onDelete: (r: HoRow) => void;
}

export const HiringLookup: React.FC<Props> = ({ list, all, selId, onSelect, isAdmin, onEdit, onAddSameSite, onDelete }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const groups = useMemo(() => groupBySite(list), [list]);
  const selected = useMemo(() => list.find((r) => r.id === selId) ?? list[0] ?? null, [list, selId]);
  const sameSite = useMemo(
    () => (selected ? all.filter((r) => r.id !== selected.id && siteLabel(r) === siteLabel(selected)) : []),
    [all, selected],
  );

  if (list.length === 0) {
    return <div className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm p-6 text-center text-xs text-slate-600">Không có vị trí nào khớp bộ lọc.</div>;
  }

  const r = selected;
  const steps = r ? parseInterviewSteps(r.interview_process) : [];
  const jd = r ? safeHref(r.jd_link) : null;
  const map = r ? safeHref(r.map_link) : null;
  const tone = r ? rankTone(r.ranking) : 'slate';
  const perks = r ? ([['Cơm', r.meal_allowance], ['Thu hút', r.attraction_allowance], ['Thâm niên', r.seniority_allowance], ['LCB', r.lcb]] as const).filter(([, v]) => v) : [];

  return (
    <div className="grid md:grid-cols-[minmax(280px,340px)_1fr] gap-4 items-start">
      <div className={`bg-white border border-[#E6EAF1] rounded-xl shadow-sm overflow-y-auto md:max-h-[calc(100vh-14rem)] ${mobileOpen ? 'hidden md:block' : ''}`}>
        {groups.map((g) => (
          <section key={g.site}>
            <h3 className="sticky top-0 z-10 bg-white px-4 pt-3 pb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{g.site}</h3>
            <ul>
              {g.rows.map((x) => {
                const on = x.id === r?.id;
                const money = shortMoney(x.salary || x.peer_salary);
                return (
                  <li key={x.id}>
                    <button type="button" onClick={() => { onSelect(x.id); setMobileOpen(true); }}
                      className={`w-full text-left px-4 py-2.5 border-l-[3px] ${on ? 'border-[#10205E] bg-blue-50' : 'border-transparent hover:bg-slate-50'} ${x.active ? '' : 'opacity-50'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[13px]" data-no-i18n><span className="font-semibold text-slate-800">{x.position}</span>{positionEnTitle(x.position) && <span className="text-xs text-slate-500"> / {positionEnTitle(x.position)}</span>}</span>
                        <span className={`shrink-0 text-xs font-bold ${TONE_TEXT[rankTone(x.ranking)]}`}>{x.ranking}</span>
                      </div>
                      <div className="flex items-end justify-between gap-2 text-xs text-slate-500">
                        <span>{x.dept}</span>
                        <span className="shrink-0">{money}</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {r && (
        <article className={`bg-white border border-[#E6EAF1] rounded-xl shadow-sm p-5 md:p-6 space-y-6 md:max-h-[calc(100vh-14rem)] md:overflow-y-auto ${mobileOpen ? '' : 'hidden md:block'}`}>
          <button type="button" onClick={() => setMobileOpen(false)} className="md:hidden inline-flex items-center gap-1 text-xs text-blue-700">
            <ArrowLeft className="w-3.5 h-3.5" /> Danh sách
          </button>

          <header className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
              {r.ranking && <span className={`px-2 py-0.5 rounded-full border text-xs font-semibold ${TONE_PILL[tone]}`}>Rank {r.ranking}</span>}
              <span>{[r.dept, siteLabel(r), r.region].filter(Boolean).join(' / ')}</span>
            </div>
            <h2 className="text-2xl font-semibold text-blue-700" data-no-i18n>{r.position}{positionEnTitle(r.position) && <span className="text-sm font-normal text-slate-500"> / {positionEnTitle(r.position)}</span>}</h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
              {r.title_sap && <span>SAP/WD: <b className="text-slate-800">{r.title_sap}</b></span>}
              {r.address && <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-red-500" />{r.address}</span>}
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <CopyBtn text={buildCandidateSummary(r)} label="Copy tóm tắt gửi ứng viên" className={actPrimary} />
              {jd && <a href={jd} target="_blank" rel="noopener noreferrer" className={act}><ExternalLink className="w-3.5 h-3.5" /> Xem JD</a>}
              {!jd && r.jd_link && <span className="self-center text-xs text-slate-500">JD: {r.jd_link}</span>}
              {isAdmin && <button type="button" className={act} onClick={() => onEdit(r)}><Pencil className="w-3.5 h-3.5" /> Sửa</button>}
              {isAdmin && <button type="button" className={act} onClick={() => onAddSameSite(r)}><Plus className="w-3.5 h-3.5" /> Thêm vị trí cùng site</button>}
              {isAdmin && <button type="button" className={`${act} text-red-600`} onClick={() => onDelete(r)}><Trash2 className="w-3.5 h-3.5" /> Xóa</button>}
              {map && <a href={map} target="_blank" rel="noopener noreferrer" className={act}>Bản đồ <ExternalLink className="w-3 h-3" /></a>}
              {r.address && <CopyBtn text={r.address} label="Copy địa chỉ" className={act} />}
            </div>
          </header>

          <section className="rounded-xl bg-sky-50 p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-sky-700">Mức lương</div>
            {r.salary ? <div className="text-lg font-semibold text-slate-900 whitespace-pre-line">{r.salary}</div> : <div className="text-sm text-slate-500">Chưa có thông tin</div>}
            {r.peer_salary && r.peer_salary !== r.salary && <div className="text-xs text-slate-600">Peer: {r.peer_salary}</div>}
            {perks.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t border-sky-200 pt-3">
                {perks.map(([label, v]) => (
                  <span key={label} className="px-3 py-1 rounded-full bg-white text-xs text-slate-600">{label} <b className="text-slate-800 ml-1">{v}</b></span>
                ))}
              </div>
            )}
          </section>

          <section>
            <h3 className="text-base font-semibold text-blue-700 mb-2">Chế độ làm việc</h3>
            <dl className="text-sm divide-y divide-slate-100 border-t border-slate-100">
              {([['Thời gian làm việc', r.work_time], ['BHXH', r.insurance], ['Tăng ca', r.overtime]] as const).map(([label, v]) => (
                <div key={label} className="grid grid-cols-[130px_1fr] sm:grid-cols-[170px_1fr] gap-3 py-2.5">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="font-medium text-slate-800 whitespace-pre-line">{v || <span className="text-slate-300 font-normal">-</span>}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <div className="flex items-center gap-2 mb-2">
              <h3 className="text-base font-semibold text-blue-700">Quy trình phỏng vấn</h3>
              {r.interview_process && <CopyBtn text={r.interview_process} />}
            </div>
            {steps.length > 0 ? (
              <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {steps.map((s, i) => (
                  <li key={i} className="rounded-lg border border-slate-200 p-3">
                    <span className="inline-flex w-6 h-6 items-center justify-center rounded-full bg-[#10205E] text-white text-xs font-semibold mb-2">{i + 1}</span>
                    <div className="text-sm font-semibold text-slate-800">{s.title}</div>
                    {s.detail && <div className="text-sm text-slate-600 whitespace-pre-line">{s.detail}</div>}
                  </li>
                ))}
              </ol>
            ) : r.interview_process ? <p className="text-sm text-slate-700 whitespace-pre-line">{r.interview_process}</p> : <Empty text="Chưa có quy trình phỏng vấn" />}
          </section>

          <section>
            <div className="flex items-center gap-2 mb-2">
              <h3 className="text-base font-semibold text-blue-700">Yêu cầu ứng viên</h3>
              {r.requirements && <CopyBtn text={r.requirements} />}
            </div>
            {r.requirements ? <p className="text-sm text-slate-700 whitespace-pre-line">{r.requirements}</p> : <Empty text="Chưa có yêu cầu" />}
          </section>

          <section>
            <h3 className="text-base font-semibold text-blue-700 mb-2">Thưởng giới thiệu và nhận việc</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-lg border border-slate-200 border-t-4 border-t-emerald-500 p-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700 mb-1">Referral</div>
                {r.referral ? <p className="text-sm text-slate-700 whitespace-pre-line">{r.referral}</p> : <Empty text="Chưa có thông tin" />}
              </div>
              <div className="rounded-lg border border-slate-200 border-t-4 border-t-orange-500 p-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-orange-600 mb-1">Sign-on</div>
                {r.signon ? <p className="text-sm text-slate-700 whitespace-pre-line">{r.signon}</p> : <Empty text="Chưa có thông tin" />}
              </div>
            </div>
          </section>

          {sameSite.length > 0 && (
            <section>
              <h3 className="text-base font-semibold text-blue-700 mb-2">Vị trí khác tại {siteLabel(r)}</h3>
              <div className="flex flex-wrap gap-2">
                {sameSite.map((x) => (
                  <button key={x.id} type="button" onClick={() => onSelect(x.id)}
                    className="px-3 py-1 rounded-full border border-slate-200 text-sm text-slate-700 hover:border-blue-400 hover:text-blue-700">
                    {x.position} <span className="text-xs text-slate-500">{x.ranking}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </article>
      )}
    </div>
  );
};
