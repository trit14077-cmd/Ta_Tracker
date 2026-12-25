// Form "Thông tin nhân viên" ứng viên tự điền bằng link riêng (0107). Cùng danh sách ô và cách kiểm với form của TA (shared/hrInfoRules).
// Chỉ tiếng Việt như trang ứng tuyển. Chia 3 bước trên cùng một trang, chỉ gửi một lần ở bước cuối.
// Bản đang điền dở giữ trong sessionStorage của tab này. Bấm "Lưu nháp" mới ghi vào localStorage của máy, xóa khi gửi xong hoặc sau 14 ngày (hạn của link).
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Calendar, ChevronDown, CircleCheck, LoaderCircle, Lock, MapPin, Phone, Send, User, type LucideIcon } from 'lucide-react';
import { HR_FIELDS, validateHrInfo, type HrField } from '../../../shared/hrInfoRules.ts';
import { ApiError } from '../services/candidateService.ts';
import { hrService } from '../services/hrService.ts';
import markUrl from '../assets/supra-mark.png';
import heroUrl from '../assets/hr-form-hero.jpg';

/** Gõ số tới đâu tự thêm dấu / tới đó: 20102021 -> 20/10/2021. Đang xóa hoặc gõ dấu khác thì để nguyên. */
function typeDate(v: string, prev: string): string {
  if (v.length <= prev.length || /[^\d/]/.test(v)) return v;
  const d = v.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}
const NUMERIC = new Set(['date', 'phone', 'cccd', 'cmnd', 'account']);
const REQUIRED = HR_FIELDS.filter((f) => f.required);
const WRAP = 'mx-auto w-full max-w-[1920px] px-5 sm:px-8 lg:px-14';
const NOTICE = 'my-8 max-w-2xl rounded-xl border border-[#D5DCE8] bg-white p-6 sm:p-8';

interface Section { title: string; sub: string; desc: string; step: number; fields: HrField[] }
const ADDRESS = new Set(['address_permanent', 'address_current']);
const inGroup = (id: string) => HR_FIELDS.filter((f) => f.group === id && !ADDRESS.has(f.key));
const STEPS = ['Thông tin cá nhân', 'Giấy tờ và học vấn', 'Ngân hàng, thuế và bảo hiểm'];
const LAST = STEPS.length - 1;
const SECTIONS: Section[] = [
  { step: 0, title: 'Thông tin cá nhân', sub: 'Thông tin cơ bản', desc: 'Vui lòng nhập chính xác theo thông tin trên CCCD gắn chip.', fields: inGroup('personal') },
  { step: 0, title: 'Địa chỉ cư trú', sub: 'Địa chỉ hộ khẩu và hiện tại', desc: 'Cung cấp địa chỉ hiện tại và theo hộ khẩu để làm bảo hiểm, hồ sơ lao động.', fields: HR_FIELDS.filter((f) => ADDRESS.has(f.key)) },
  { step: 1, title: 'Giấy tờ tùy thân', sub: 'Căn cước công dân', desc: 'Xem số, ngày cấp, ngày hết hạn và nơi cấp trên thẻ CCCD.', fields: inGroup('id') },
  { step: 1, title: 'Học vấn', sub: 'Trình độ cao nhất', desc: 'Ghi trình độ cao nhất đã học và thời gian học.', fields: inGroup('education') },
  { step: 2, title: 'Ngân hàng', sub: 'Tài khoản nhận lương', desc: 'Tài khoản phải chính chủ. Kiểm tra kỹ số tài khoản trước khi gửi.', fields: inGroup('bank') },
  { step: 2, title: 'Người liên hệ khẩn cấp', sub: 'Người thân', desc: 'Người công ty sẽ gọi khi cần báo tin.', fields: inGroup('emergency') },
  { step: 2, title: 'Thuế', sub: 'Thuế thu nhập cá nhân', desc: 'Dùng để khai thuế và giảm trừ gia cảnh.', fields: inGroup('tax') },
  { step: 2, title: 'Bảo hiểm', sub: 'BHXH và BHYT', desc: 'Dùng để đăng ký bảo hiểm và nơi khám chữa bệnh.', fields: inGroup('insurance') },
];
const stepOf = (key: string) => SECTIONS.find((x) => x.fields.some((f) => f.key === key))?.step ?? 0;
const ICONS: Partial<Record<string, LucideIcon>> = { full_name: User, phone: Phone, birth_place: MapPin, address_permanent: MapPin, address_current: MapPin, emergency_name: User, emergency_phone: Phone };

const DRAFT = 'hr-form-draft:';
const DRAFT_MS = 14 * 86_400_000;
/** Đọc nháp đã lưu trên máy; tiện thể xóa mọi nháp quá 14 ngày để thông tin cá nhân không nằm lại. */
function readDraft(id: string): Record<string, string> {
  try {
    for (const k of Object.keys(localStorage).filter((x) => x.startsWith(DRAFT))) {
      const at = Number(JSON.parse(localStorage.getItem(k) || '{}').at);
      if (!(Date.now() - at < DRAFT_MS)) localStorage.removeItem(k);
    }
    return JSON.parse(localStorage.getItem(DRAFT + id) || '{}').data ?? {};
  } catch { return {}; }
}
/** Ô ngày đã có DD/MM/YYYY nằm mờ trong ô, không nhắc lại bên dưới. */
const hint = (f: HrField) => (f.hint === 'DD/MM/YYYY' ? '' : f.hint);
/** Lời nhắc dài của ô email nằm trong ô khi màn hình đủ rộng, hẹp hơn thì xuống dưới ô để không bị cắt chữ. */
const HINT_INSIDE = new Set(['email']);
const toIso = (v: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
/** Ô lẻ cuối hàng (không có ô bên cạnh) kéo hết hàng để không trống một nửa. */
const FULL_ROW = new Set<string>();
for (const { fields } of SECTIONS) {
  let left: HrField | null = null;
  for (const f of fields) {
    if (f.type === 'textarea') {
      FULL_ROW.add(f.key);
      if (left) FULL_ROW.add(left.key);
      left = null;
    } else left = left ? null : f;
  }
  if (left) FULL_ROW.add(left.key);
}
/** Font thiết kế cho tiếng Việt, chỉ dùng ở trang này: dấu không bị lệch như Plus Jakarta Sans. */
const FONT = { '--font-sans': "'Be Vietnam Pro', 'Segoe UI', Arial, sans-serif", '--font-display': "'Be Vietnam Pro', 'Segoe UI', Arial, sans-serif", fontFamily: 'var(--font-sans)' } as React.CSSProperties;
const LINK_CODES = new Set(['BAD_LINK', 'LINK_USED', 'LINK_EXPIRED']);

/** Nút lịch trong ô ngày: mở bộ chọn ngày của trình duyệt, vẫn gõ tay được như cũ. */
const DatePick: React.FC<{ label: string; value: string; onPick: (v: string) => void }> = ({ label, value, onPick }) => {
  const ref = useRef<HTMLInputElement>(null);
  const open = () => { try { ref.current?.showPicker(); } catch { /* trình duyệt cũ: gõ tay */ } };
  return (
    <>
      <input ref={ref} type="date" tabIndex={-1} aria-hidden="true" value={toIso(value)}
        onChange={(e) => { if (e.target.value) onPick(e.target.value.split('-').reverse().join('/')); }}
        className="pointer-events-none absolute bottom-0 right-0 h-full w-12 opacity-0" />
      <button type="button" onClick={open} aria-label={`Chọn ngày: ${label}`}
        className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-lg text-slate-600 hover:bg-[#EDF3FF] focus-visible:outline-2 focus-visible:outline-[#1D5FE0]">
        <Calendar aria-hidden="true" className="h-5 w-5" />
      </button>
    </>
  );
};

export const PublicHrForm: React.FC<{ token: string }> = ({ token }) => {
  const draftId = token.slice(0, 12);
  const draftKey = `hr-form:${draftId}`;
  const [state, setState] = useState<'checking' | 'ok' | 'bad' | 'offline' | 'done'>('checking');
  const [linkMsg, setLinkMsg] = useState('');
  const [name, setName] = useState('');
  const [data, setData] = useState<Record<string, string>>(() => {
    const saved = readDraft(draftId);
    try { return JSON.parse(sessionStorage.getItem(draftKey) || 'null') ?? saved; } catch { return saved; }
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [step, setStep] = useState(0);
  const [saved, setSaved] = useState('');
  const topRef = useRef<HTMLDivElement>(null);
  const focusId = useRef('');

  const clearDraft = () => {
    try { sessionStorage.removeItem(draftKey); localStorage.removeItem(DRAFT + draftId); } catch { /* không sao */ }
  };
  const saveDraft = () => {
    setSendError('');
    try {
      localStorage.setItem(DRAFT + draftId, JSON.stringify({ at: Date.now(), data }));
      setSaved('Đã lưu nháp trên máy này. Mở lại link để điền tiếp.');
    } catch { setSaved('Trình duyệt không cho lưu nháp. Vui lòng điền và gửi trong một lần.'); }
  };
  const goStep = (n: number) => {
    setStep(n);
    setSendError('');
    setSaved('');
    topRef.current?.focus({ preventScroll: true });
    topRef.current?.scrollIntoView();
  };
  // ô lỗi có thể nằm ở bước khác: đổi bước xong mới nhảy tới ô đó
  useEffect(() => {
    if (!focusId.current) return;
    document.getElementById(focusId.current)?.focus();
    focusId.current = '';
  });

  const check = () => {
    setState('checking');
    hrService.openLink(token).then(
      (r) => {
        setName(r.full_name);
        setData((d) => ({ ...d, full_name: d.full_name || r.full_name }));
        setState('ok');
      },
      (e) => {
        const bad = e instanceof ApiError && LINK_CODES.has(e.code ?? '');
        if (bad) clearDraft();
        setLinkMsg(e instanceof Error ? e.message : '');
        setState(bad ? 'bad' : 'offline');
      },
    );
  };
  // chỉ kiểm link một lần khi mở trang
  useEffect(check, [token]);

  const set = (f: HrField, raw: string) => {
    setData((d) => {
      const next = { ...d, [f.key]: f.type === 'date' ? typeDate(raw, d[f.key] ?? '') : raw };
      try { sessionStorage.setItem(draftKey, JSON.stringify(next)); } catch { /* trình duyệt chặn lưu: vẫn điền được */ }
      return next;
    });
    setErrors((e) => ({ ...e, [f.key]: '' }));
    setSaved('');
    setSendError('');
  };
  const blur = (f: HrField) => {
    const e = validateHrInfo(data, 'draft').errors[f.key];
    if (e) setErrors((x) => ({ ...x, [f.key]: e }));
  };
  const showErrors = (errs: Record<string, string>) => {
    setErrors(errs);
    const first = HR_FIELDS.find((f) => errs[f.key]);
    if (first) {
      focusId.current = `hr-${first.key}`;
      setStep(stepOf(first.key));
    }
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSendError('');
    const v = validateHrInfo(data, 'submit');
    // chưa tới bước cuối thì chỉ báo lỗi các ô đã đi qua
    const errs = Object.fromEntries(Object.entries(v.errors).filter(([k]) => stepOf(k) <= step));
    const n = Object.keys(errs).length;
    if (n) {
      setSendError(`Còn ${n} ô chưa đúng hoặc chưa điền. Vui lòng xem các ô báo đỏ.`);
      return showErrors(errs);
    }
    if (step < LAST) return goStep(step + 1);
    setSending(true);
    try {
      await hrService.submitLink(token, v.clean, consent);
      clearDraft();
      setData({});
      setState('done');
      window.scrollTo(0, 0);
    } catch (e) {
      if (e instanceof ApiError && LINK_CODES.has(e.code ?? '')) {
        clearDraft();
        setLinkMsg(e.message);
        setState('bad');
      } else {
        if (e instanceof ApiError && e.fields) showErrors(e.fields);
        setSendError(e instanceof Error ? e.message : 'Chưa gửi được. Vui lòng thử lại.');
      }
    } finally {
      setSending(false);
    }
  };

  const control = (f: HrField) => {
    const err = errors[f.key];
    const Icon = ICONS[f.key];
    const common = {
      id: `hr-${f.key}`,
      name: f.key,
      value: data[f.key] ?? '',
      'aria-invalid': Boolean(err),
      'aria-describedby': err || hint(f) ? `hr-${f.key}-note` : undefined,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(f, e.target.value),
      onBlur: () => blur(f),
      // chữ 16px trên điện thoại để iPhone không tự phóng to; scroll-m chừa chỗ cho nhãn và thanh nút dưới cùng khi nhảy tới ô
      className: `block w-full min-h-12 scroll-mb-32 scroll-mt-16 rounded-lg border py-2.5 pr-3.5 text-base text-[#0F172A] placeholder:text-slate-500 transition-colors focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] sm:min-h-11 sm:text-[15px] ${Icon ? 'pl-11' : 'pl-3.5'} ${err ? 'border-red-500 bg-red-50' : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8]'}`,
    };
    const icon = Icon && <Icon aria-hidden="true" className="pointer-events-none absolute left-3.5 top-3.5 h-[18px] w-[18px] text-slate-500 sm:top-3" />;
    if (f.type === 'select') {
      return (
        <div className="relative">
          <select {...common} className={`${common.className} appearance-none pr-12`}>
            <option value="">Chọn</option>
            {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-600" />
        </div>
      );
    }
    if (f.type === 'textarea') return <div className="relative">{icon}<textarea {...common} className={`${common.className} field-sizing-content resize-none`} rows={1} maxLength={500} /></div>;
    if (f.type === 'date') {
      return (
        <div className="relative">
          <input {...common} className={`${common.className} pr-13`} maxLength={300} autoComplete="off" type="text" inputMode="numeric" placeholder="DD/MM/YYYY" />
          <DatePick label={f.label} value={common.value} onPick={(v) => set(f, v)} />
        </div>
      );
    }
    const inside = HINT_INSIDE.has(f.key);
    return (
      <div className="relative">
        {icon}
        <input {...common} className={`${common.className} ${inside ? 'placeholder:text-transparent min-[1340px]:placeholder:text-sm min-[1340px]:placeholder:text-slate-500' : ''}`}
          maxLength={300} autoComplete="off" type={f.type === 'email' ? 'email' : 'text'}
          inputMode={NUMERIC.has(f.type) ? 'numeric' : undefined} placeholder={inside ? f.hint : f.type === 'phone' ? 'Số điện thoại' : undefined} />
      </div>
    );
  };

  const filled = (f: HrField) => Boolean((data[f.key] ?? '').trim()) && !errors[f.key];
  const count = REQUIRED.filter(filled).length;
  const pct = Math.round((count / REQUIRED.length) * 100);
  const button = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 text-[15px] font-semibold sm:min-h-11';

  return (
    <div style={FONT} className="flex min-h-dvh flex-col bg-white text-[#0F172A] antialiased">
      {/* Máy tính: ảnh nằm bên phải, mờ dần vào nền xanh; điện thoại: ảnh nằm dưới phần chữ */}
      <header className="relative overflow-hidden bg-[#0A1A42] text-white">
        <div className="absolute inset-x-0 bottom-0 lg:left-auto lg:top-0 lg:w-[min(52%,730px)]">
          <img src={heroUrl} alt="" className="aspect-[2.65] w-full select-none object-cover object-[50%_80%] [mask-image:linear-gradient(180deg,transparent,#000_30%)] lg:aspect-auto lg:h-full lg:[mask-image:linear-gradient(90deg,transparent,#000_32%)]" />
        </div>
        <div className={`${WRAP} relative pb-[calc(37.7vw+0.5rem)] pt-5 lg:pb-9 lg:pt-8`}>
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <img src={markUrl} alt="" className="h-9 w-auto [filter:brightness(0)_invert(1)_drop-shadow(0_0_0_#fff)_drop-shadow(0_0_0_#fff)]" />
              <span className="font-semibold">THE SUPRA</span>
            </div>
            {state === 'ok' && (
              <div className="flex flex-col items-end gap-1.5 text-xs font-medium">
                <span className="hidden rounded-full bg-[#0A1A42]/75 px-3 py-1 tracking-[0.08em] lg:block">ONBOARDING PORTAL</span>
                <span className="rounded-full bg-[#0A1A42]/75 px-3 py-1.5 tabular-nums ring-1 ring-white/25">Bước {step + 1} / {STEPS.length} · Tiến độ {pct}%</span>
              </div>
            )}
          </div>
          <h1 className="mt-7 text-[28px] font-bold leading-tight sm:text-4xl lg:mt-10">Thông tin nhân viên</h1>
          {state === 'ok' && (
            <p className="mt-3 max-w-[500px] text-[15px] leading-relaxed text-[#D5DEF2]">
              Chào {name}, vui lòng điền thông tin để công ty làm hồ sơ nhận việc. Nên chuẩn bị sẵn CCCD và số tài khoản ngân hàng.
            </p>
          )}
        </div>
      </header>

      <main ref={topRef} tabIndex={-1} aria-label={state === 'ok' ? `Bước ${step + 1}: ${STEPS[step]}` : undefined} className="flex-1 outline-none">
        {state !== 'ok' && <div className={WRAP}>
        {state === 'checking' && <p className={`${NOTICE} flex items-center gap-2 text-slate-700`}><LoaderCircle className="h-5 w-5 animate-spin" /> Đang mở form...</p>}
        {(state === 'bad' || state === 'offline') && (
          <div role="alert" className={NOTICE}>
            <h2 className="text-lg font-bold">{state === 'bad' ? 'Không mở được form' : 'Chưa kết nối được'}</h2>
            <p className="mt-2 text-slate-700">{state === 'bad' ? linkMsg : 'Vui lòng kiểm tra mạng rồi thử lại.'}</p>
            {state === 'offline' && <button type="button" onClick={check} className="mt-5 min-h-12 w-full rounded-2xl bg-[#1550C4] px-6 font-bold text-white sm:w-auto">Thử lại</button>}
          </div>
        )}
        {state === 'done' && (
          <div role="status" className={NOTICE}>
            <h2 className="flex items-center gap-2 text-lg font-bold text-emerald-800"><CircleCheck className="h-6 w-6" /> Đã gửi thông tin</h2>
            <p className="mt-2 text-slate-700">THE SUPRA đã nhận được thông tin của bạn. Nếu cần sửa, vui lòng liên hệ chuyên viên tuyển dụng để nhận link mới.</p>
          </div>
        )}
        </div>}
        {state === 'ok' && (
          <form onSubmit={submit} noValidate>
            <div className={WRAP}>
              {SECTIONS.map((g, i) => g.step === step && (
                <section key={g.title} aria-labelledby={`sec-${i}`} className="grid gap-x-10 gap-y-6 border-b border-[#E2E8F0] py-8 last:border-b-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.15fr)] lg:py-9">
                  <div>
                    <h2 id={`sec-${i}`} className="flex items-center gap-2 text-xl font-semibold text-[#0B1B45]">
                      {String(i + 1).padStart(2, '0')} / {g.title}
                      {g.fields.every((f) => !f.required || filled(f)) && <CircleCheck aria-label="Đã điền đủ" className="h-5 w-5 shrink-0 text-emerald-700" />}
                    </h2>
                    <p className="mt-1.5 text-xs font-medium uppercase tracking-[0.06em] text-slate-600">{g.sub}</p>
                    <p className="mt-3 max-w-[290px] text-sm leading-relaxed text-slate-600 max-lg:max-w-none">{g.desc}</p>
                  </div>
                  <div className="grid grid-cols-1 content-start gap-x-5 gap-y-5 sm:grid-cols-2">
                    {g.fields.map((f) => (
                      <div key={f.key} className={FULL_ROW.has(f.key) ? 'sm:col-span-2' : ''}>
                        <label htmlFor={`hr-${f.key}`} className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                          {f.label}{f.required && <span className="text-red-600">{'\u00a0*'}</span>}
                        </label>
                        {control(f)}
                        {errors[f.key]
                          ? <p id={`hr-${f.key}-note`} className="mt-1.5 text-sm font-medium text-red-700">{errors[f.key]}</p>
                          : hint(f) && <p id={`hr-${f.key}-note`} className={`mt-1.5 text-[13px] text-slate-600 ${HINT_INSIDE.has(f.key) ? 'min-[1340px]:hidden' : ''}`}>{f.hint}</p>}
                      </div>
                    ))}
                  </div>
                </section>
              ))}
              {step === LAST && (
                <div className="border-t border-[#E2E8F0] py-8">
                  <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-relaxed text-slate-800">
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-[#1D4ED8]" />
                    Tôi xác nhận thông tin trên là đúng và đồng ý cho THE SUPRA sử dụng để làm hồ sơ nhân sự, trả lương, thuế và bảo hiểm.
                  </label>
                  <p className="mt-4 flex items-start gap-2 text-sm text-slate-600"><Lock className="mt-0.5 h-4 w-4 shrink-0" /> Link này chỉ dành cho bạn và chỉ gửi được một lần. Vui lòng không chuyển cho người khác.</p>
                </div>
              )}
            </div>
            <div className="sticky bottom-0 z-20 border-t border-[#E2E8F0] bg-white pb-[env(safe-area-inset-bottom)]">
              <div className={`${WRAP} flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3`}>
                <div className="min-w-0 text-sm text-slate-600 max-sm:w-full">
                  {sendError ? <p role="alert" className="font-semibold text-red-700">{sendError}</p>
                    : saved ? <p role="status" className="font-medium text-slate-800">{saved}</p>
                      : <p className="max-sm:hidden">Bước {step + 1} / {STEPS.length} · {STEPS[step]}</p>}
                </div>
                <div className="flex gap-2.5 max-sm:w-full">
                  {step > 0 && (
                    <button type="button" onClick={() => goStep(step - 1)} disabled={sending} aria-label="Quay lại bước trước" className={`${button} text-slate-700 hover:bg-slate-100 disabled:opacity-50`}>
                      <ArrowLeft className="h-4 w-4" /> <span className="max-sm:hidden">Quay lại</span>
                    </button>
                  )}
                  <button type="button" onClick={saveDraft} disabled={sending} className={`${button} border border-[#CBD5E1] bg-white hover:bg-slate-50 disabled:opacity-50`}>Lưu nháp</button>
                  <button type="submit" disabled={sending || (step === LAST && !consent)} className={`${button} bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-50 max-sm:flex-1`}>
                    {step < LAST ? <>Tiếp tục <ArrowRight className="h-4 w-4" /></>
                      : sending ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Đang gửi...</>
                        : <><Send className="h-4 w-4" /> Gửi thông tin</>}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </main>
    </div>
  );
};
