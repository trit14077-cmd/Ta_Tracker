// Task 37 (phần 2): Hồ sơ ứng viên trên điện thoại – gọi / Zalo / Email một chạm, 3 bước R1 → R2 → OB,
// vòng hiện tại + nút "Cập nhật kết quả", thông tin chính, thẻ Checklist WD (hồ sơ đã OB). Sửa đủ các trường, file: dùng bản máy tính.
import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CalendarClock, Check, ChevronRight, ClipboardList, Mail, MapPin, MessageCircle, Monitor, Phone, RefreshCw, X } from 'lucide-react';
import { canEditPic } from '../services/authService.ts';
import { useOpenFullForm } from './guideContext.ts';
import { candidateService, type CandidateRecord } from '../services/candidateService.ts';
import { REASON_FIELD, type ReasonRound } from '../../../shared/reasonRules.ts';
import { currentRound, roundSteps, stageChip, telNumber, zaloLink, type StepState } from './candidateLogic.ts';
import { ChangeRoundSheet } from './ChangeRoundSheet.tsx';
import type { UserProfile } from '../services/authService.ts';
import { wdService } from '../services/wdService.ts';
import { summarizeWd, type WdSummary } from '../../../shared/wdFlow.ts';
import { hasWd } from './wdLogic.ts';
import { TONE_CLASS } from './MobileSearch.tsx';

interface Props {
  id: number;
  onBack: () => void;
  /** đã lưu thay đổi (để màn trước tải lại) */
  onChanged: () => void;
  onUseDesktop: () => void;
  user: UserProfile;
  /** mở Checklist WD của hồ sơ */
  onOpenWd: (id: number) => void;
}

const ROUND_NAME: Record<ReasonRound, string> = { r1: 'R1', r2: 'R2', ob: 'OB' };
const TIME_KEY: Record<ReasonRound, string> = { r1: 'r1_time', r2: 'r2_time', ob: '' };
const DATE_KEY: Record<ReasonRound, string> = { r1: 'r1_date', r2: 'r2_date', ob: 'ob_date' };
const s = (v: unknown) => String(v ?? '').trim();
const dmy = (iso: string) => (iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

export const MobileCandidate: React.FC<Props> = ({ id, user, onBack, onChanged, onUseDesktop, onOpenWd }) => {
  const [c, setC] = useState<CandidateRecord | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState('');
  const [wd, setWd] = useState<WdSummary | null>(null);
  const openFullForm = useOpenFullForm();

  const load = useCallback(async () => {
    setError('');
    try {
      setC(await candidateService.getCandidate(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tìm thấy hồ sơ ứng viên.');
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Checklist WD: chỉ hồ sơ đã OB Joined; lỗi thì vẫn hiện thẻ (0/37) để mở xem
  const joined = c ? hasWd(c) : false;
  useEffect(() => {
    if (!joined) return;
    let alive = true;
    wdService.listSteps(id).then((l) => alive && setWd(summarizeWd(l))).catch(() => alive && setWd(summarizeWd([])));
    return () => {
      alive = false;
    };
  }, [id, joined]);

  useEffect(() => {
    if (!saved) return;
    const t = window.setTimeout(() => setSaved(''), 3000);
    return () => window.clearTimeout(t);
  }, [saved]);

  const where = c ? [c.position, c.site].map(s).filter(Boolean).join(' · ') : '';
  return (
    <>
      <header className="sticky top-0 z-20 flex items-center gap-1 bg-[#10205E] pb-3 pl-1.5 pr-[18px] text-white" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
        <button type="button" onClick={onBack} aria-label="Quay lại" className="flex h-11 w-11 shrink-0 items-center justify-center"><ArrowLeft className="h-[22px] w-[22px]" /></button>
        <div className="min-w-0 flex-1" data-no-i18n>
          <h1 className="truncate text-lg font-bold leading-tight">{c ? s(c.full_name) || s(c.candidate_code) : '…'}</h1>
          {c && <p className="mt-0.5 truncate text-xs text-[#CBD5E1]">{[s(c.candidate_code), where].filter(Boolean).join(' · ')}</p>}
        </div>
      </header>

      {error ? (
        <div className="p-4">
          <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
            <span>{error}</span>
            <button type="button" onClick={load} className="flex h-11 shrink-0 items-center gap-1 px-2 font-semibold"><RefreshCw className="h-4 w-4" />Thử lại</button>
          </div>
        </div>
      ) : !c ? (
        <div className="flex flex-col gap-3 p-4" aria-hidden="true">
          <div className="h-[72px] animate-pulse rounded-[14px] bg-white" />
          <div className="h-[140px] animate-pulse rounded-[14px] bg-white" />
          <div className="h-[200px] animate-pulse rounded-[14px] bg-white" />
        </div>
      ) : (
        <Body c={c} onEdit={() => setEditing(true)} onEditFull={openFullForm && canEditPic(user, c.pic) ? () => openFullForm(id) : undefined} onUseDesktop={onUseDesktop} saved={saved} wd={joined ? wd : null} onOpenWd={() => onOpenWd(id)} />
      )}

      {editing && c && (
        <ChangeRoundSheet
          candidate={c}
          round={currentRound(c)}
          onClose={() => setEditing(false)}
          onSaved={(next) => {
            setC(next);
            setEditing(false);
            setSaved('Đã lưu kết quả.');
            onChanged();
          }}
        />
      )}
    </>
  );
};

const STEP_DOT: Record<StepState, string> = {
  done: 'bg-[#047857] text-white',
  current: 'bg-[#2563EB] text-white',
  failed: 'bg-[#DC2626] text-white',
  todo: 'bg-slate-200 text-slate-500',
};

const Body: React.FC<{ c: CandidateRecord; onEdit: () => void; onEditFull?: () => void; onUseDesktop: () => void; saved: string; wd: WdSummary | null; onOpenWd: () => void }> = ({ c, onEdit, onEditFull, onUseDesktop, saved, wd, onOpenWd }) => {
  const phone = s(c.phone);
  const tel = telNumber(phone);
  const zalo = zaloLink(phone);
  const email = s(c.email);
  const round = currentRound(c);
  const chip = stageChip(c);
  const steps = roundSteps(c);
  const status = s(c[REASON_FIELD[round].status]);
  const date = dmy(s(c[DATE_KEY[round]]));
  const time = TIME_KEY[round] ? s(c[TIME_KEY[round]]).slice(0, 5) : '';
  const reason = s(c[REASON_FIELD[round].sub]);
  const note = s(c[REASON_FIELD[round].note]);
  const contact = 'flex h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold';
  const off = 'bg-slate-100 text-slate-400 pointer-events-none';
  const on = 'bg-[#EFF6FF] text-[#1D4ED8]';

  const rows: [string, string][] = [
    ['SĐT', phone],
    ['Email', email],
    ['Nguồn', [s(c.source), s(c.sub_source)].filter(Boolean).join(' · ')],
    ['PIC', s(c.pic)],
    ['Ngày nhận hồ sơ', dmy(s(c.created_at))],
  ];

  return (
    <div className="flex flex-col gap-3 p-4">
      {saved && <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[13px] font-semibold text-emerald-800"><Check className="h-4 w-4" />{saved}</div>}

      <div className="flex gap-2">
        <a href={tel ? `tel:${tel}` : undefined} aria-disabled={!tel} className={`${contact} ${tel ? on : off}`}><Phone className="h-5 w-5" />Gọi</a>
        <a href={zalo || undefined} target="_blank" rel="noreferrer" aria-disabled={!zalo} className={`${contact} ${zalo ? on : off}`}><MessageCircle className="h-5 w-5" />Zalo</a>
        <a href={email ? `mailto:${email}` : undefined} aria-disabled={!email} className={`${contact} ${email ? on : off}`}><Mail className="h-5 w-5" />Email</a>
      </div>

      <ol className="flex items-start rounded-[14px] border border-[#E2E8F0] bg-white px-3 py-3">
        {steps.map((st, i) => (
          <li key={st.round} className="flex flex-1 items-start">
            <span className="flex flex-1 flex-col items-center gap-1 text-center">
              <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${STEP_DOT[st.state]}`}>
                {st.state === 'done' ? <Check className="h-4 w-4" /> : st.state === 'failed' ? <X className="h-4 w-4" /> : st.label}
              </span>
              <span className="text-xs font-semibold">{st.label}</span>
              <span className="text-[11.5px] text-slate-500" data-no-i18n>{st.detail || '—'}</span>
            </span>
            {i < steps.length - 1 && <span aria-hidden="true" className={`mt-3.5 h-0.5 w-6 shrink-0 ${st.state === 'done' ? 'bg-[#047857]' : 'bg-slate-200'}`} />}
          </li>
        ))}
      </ol>

      <section className="rounded-[14px] border border-[#E2E8F0] bg-white p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-bold">{`Vòng hiện tại: ${ROUND_NAME[round]}`}</h2>
          <span className={`inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-semibold ${status ? TONE_CLASS[chip.tone] : TONE_CLASS.gray}`}>
            {status ? <span data-no-i18n>{status}</span> : 'Chưa có kết quả'}
          </span>
        </div>
        {(date || time || s(c.site)) && (
          <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-slate-600">
            {(date || time) && <span className="inline-flex items-center gap-1"><CalendarClock className="h-4 w-4" /><span data-no-i18n>{[date, time].filter(Boolean).join(' ')}</span></span>}
            {s(c.site) && <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" /><span data-no-i18n>{s(c.site)}</span></span>}
          </p>
        )}
        {reason && <p className="mt-2 text-[13px]"><span className="text-slate-500">Lý do: </span><span data-no-i18n>{reason}</span></p>}
        <button type="button" onClick={onEdit} className="mt-3 h-12 w-full rounded-xl bg-[#2563EB] text-[15px] font-bold text-white">
          {`Cập nhật kết quả ${ROUND_NAME[round]}`}
        </button>
      </section>

      {wd && (
        <button type="button" onClick={onOpenWd} className="flex min-h-[56px] items-center gap-3 rounded-[14px] border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-left">
          <ClipboardList className="h-5 w-5 shrink-0 text-[#0284C7]" />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-bold">{`Checklist WD ${wd.done + wd.cutOff}/${wd.total}`}</span>
            <span className="block truncate text-[12.5px] text-slate-600">
              {wd.status === 'In-Progress' ? <>{wd.pending_at ? <>chờ <span data-no-i18n>{wd.pending_at}</span></> : 'Đang làm'}{' · '}{wd.step}</> : wd.status ? 'Không còn bước đang làm' : 'Chưa đánh dấu bước nào'}
            </span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
        </button>
      )}

      <dl className="rounded-[14px] border border-[#E2E8F0] bg-white px-3.5">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="flex gap-3 border-b border-slate-100 py-2.5 text-sm last:border-0">
            <dt className="w-[118px] shrink-0 text-slate-500">{k}</dt>
            <dd className="min-w-0 flex-1 break-words font-medium" data-no-i18n>{v}</dd>
          </div>
        ))}
        {note && (
          <div className="flex gap-3 py-2.5 text-sm">
            <dt className="w-[118px] shrink-0 text-slate-500">Ghi chú</dt>
            <dd className="min-w-0 flex-1 whitespace-pre-line break-words" data-no-i18n>{note}</dd>
          </div>
        )}
      </dl>

      {onEditFull && (
        <button type="button" onClick={onEditFull} className="h-12 w-full rounded-xl border border-[#E2E8F0] bg-white text-[15px] font-bold text-[#10205E]">Sửa đủ các trường</button>
      )}
      <p className="px-1 text-[12.5px] leading-relaxed text-slate-500">
        Đính kèm file CV, giấy tờ: dùng bản máy tính.{' '}
        <button type="button" onClick={onUseDesktop} className="inline-flex h-9 items-center gap-1 font-semibold text-[#2563EB]"><Monitor className="h-4 w-4" />Xem bản máy tính</button>
      </p>
    </div>
  );
};
