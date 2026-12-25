// Form "Thông tin nhân viên" ứng viên tự điền bằng link riêng (0107). Cùng danh sách ô và cách kiểm với form của TA (shared/hrInfoRules).
// Chỉ tiếng Việt như trang ứng tuyển. Bản đang điền dở giữ trong sessionStorage của tab này, gửi xong hoặc đóng tab là mất.
import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, CircleCheck, LoaderCircle, Lock, Send } from 'lucide-react';
import { HR_FIELDS, HR_GROUPS, validateHrInfo, type HrField } from '../../../shared/hrInfoRules.ts';
import { ApiError } from '../services/candidateService.ts';
import { hrService } from '../services/hrService.ts';
import markUrl from '../assets/supra-mark.png';
import truckUrl from '../assets/hr-form-truck.jpg';

/** Gõ số tới đâu tự thêm dấu / tới đó: 20102021 -> 20/10/2021. Đang xóa hoặc gõ dấu khác thì để nguyên. */
function typeDate(v: string, prev: string): string {
  if (v.length <= prev.length || /[^\d/]/.test(v)) return v;
  const d = v.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}
const NUMERIC = new Set(['date', 'phone', 'cccd', 'cmnd', 'account']);
const REQUIRED = HR_FIELDS.filter((f) => f.required);
const SECTION = 'min-w-0 px-5 py-7 sm:px-0 lg:py-8';
const NOTICE = 'm-5 rounded-2xl border border-[#D3DAEA] bg-white p-6 sm:mx-0 sm:p-8';
/** Ô ngày đã có DD/MM/YYYY nằm mờ trong ô, không nhắc lại bên dưới. */
const hint = (f: HrField) => (f.hint === 'DD/MM/YYYY' ? '' : f.hint);
/** Lời nhắc dài của ô email nằm trong ô khi màn hình đủ rộng, hẹp hơn thì xuống dưới ô để không bị cắt chữ. */
const HINT_INSIDE = new Set(['email']);
const toIso = (v: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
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
        className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-[#0B1B5C] hover:bg-[#EDF3FF] focus-visible:outline-2 focus-visible:outline-[#1D5FE0]">
        <CalendarDays aria-hidden="true" className="h-5 w-5" />
      </button>
    </>
  );
};

/** Nền trang: các mảng cong xanh nhạt ở góc phải, đứng yên khi cuộn. */
const Backdrop = () => (
  <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 hidden bg-[linear-gradient(100deg,#E6EFFF_30%,#FFFFFF_52%)] lg:block">
    <svg viewBox="0 0 420 200" className="absolute right-0 top-0 w-[23vw]">
      <path d="M210 0H420V120C340 165 250 185 160 180C200 140 225 70 210 0Z" fill="#DCE8FF" opacity=".4" />
      <path d="M340 0H420V90C370 100 320 95 280 80C310 55 330 28 340 0Z" fill="#A9C5FB" opacity=".45" />
    </svg>
    <svg viewBox="0 0 150 130" className="absolute bottom-0 right-0 w-[8.5vw]">
      <path d="M0 130C35 75 85 30 150 0V130Z" fill="#DCE8FF" />
      <path d="M45 130C75 90 110 62 150 45V130Z" fill="#B5CEFC" />
    </svg>
  </div>
);

export const PublicHrForm: React.FC<{ token: string }> = ({ token }) => {
  const draftKey = `hr-form:${token.slice(0, 12)}`;
  const [state, setState] = useState<'checking' | 'ok' | 'bad' | 'offline' | 'done'>('checking');
  const [linkMsg, setLinkMsg] = useState('');
  const [name, setName] = useState('');
  const [data, setData] = useState<Record<string, string>>(() => {
    try { return JSON.parse(sessionStorage.getItem(draftKey) || '{}'); } catch { return {}; }
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');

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
  };
  const blur = (f: HrField) => {
    const e = validateHrInfo(data, 'draft').errors[f.key];
    if (e) setErrors((x) => ({ ...x, [f.key]: e }));
  };
  const showErrors = (errs: Record<string, string>) => {
    setErrors(errs);
    const first = HR_FIELDS.find((f) => errs[f.key]);
    if (first) document.getElementById(`hr-${first.key}`)?.focus();
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSendError('');
    const v = validateHrInfo(data, 'submit');
    const n = Object.keys(v.errors).length;
    if (n) {
      setSendError(`Còn ${n} ô chưa đúng hoặc chưa điền. Vui lòng xem các ô báo đỏ.`);
      return showErrors(v.errors);
    }
    setSending(true);
    try {
      await hrService.submitLink(token, v.clean, consent);
      try { sessionStorage.removeItem(draftKey); } catch { /* không sao */ }
      setData({});
      setState('done');
      window.scrollTo(0, 0);
    } catch (e) {
      if (e instanceof ApiError && LINK_CODES.has(e.code ?? '')) {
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
    const common = {
      id: `hr-${f.key}`,
      name: f.key,
      value: data[f.key] ?? '',
      'aria-invalid': Boolean(err),
      'aria-describedby': err || hint(f) ? `hr-${f.key}-note` : undefined,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(f, e.target.value),
      onBlur: () => blur(f),
      // chữ 16px để iPhone không tự phóng to; scroll-mt chừa chỗ cho nhãn và thanh tiến độ khi nhảy tới ô lỗi
      className: `block w-full min-h-12 scroll-mt-28 rounded-2xl border px-5 py-3 text-base text-[#0F1A3D] placeholder:text-slate-500 transition-colors focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#1D5FE0]/15 focus:border-[#1D5FE0] ${err ? 'border-red-500 bg-red-50' : 'border-[#C9D1E3] bg-white hover:border-[#8BA2DC]'}`,
    };
    if (f.type === 'select') {
      return (
        <div className="relative">
          <select {...common} className={`${common.className} appearance-none pr-12`}>
            <option value="">Chọn</option>
            {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#0B1B5C]" />
        </div>
      );
    }
    if (f.type === 'textarea') return <textarea {...common} rows={2} maxLength={500} />;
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
      <input {...common} className={`${common.className} ${inside ? 'placeholder:text-transparent 2xl:placeholder:text-sm 2xl:placeholder:text-slate-500' : ''}`}
        maxLength={300} autoComplete="off" type={f.type === 'email' ? 'email' : 'text'}
        inputMode={NUMERIC.has(f.type) ? 'numeric' : undefined} placeholder={inside ? f.hint : undefined} />
    );
  };

  const filled = (f: HrField) => Boolean((data[f.key] ?? '').trim()) && !errors[f.key];
  const count = REQUIRED.filter(filled).length;
  const groupDone = (id: string) => REQUIRED.filter((f) => f.group === id).every(filled);

  return (
    <div className="relative isolate min-h-screen bg-white text-[#0F1A3D] antialiased lg:grid lg:grid-cols-[35vw_minmax(0,1fr)] lg:bg-transparent">
      <Backdrop />
      {/* Hai đường cong của cột trái trên máy tính: dải xanh phía sau, ảnh phía trước */}
      <svg aria-hidden="true" className="absolute h-0 w-0">
        <clipPath id="hr-band" clipPathUnits="objectBoundingBox"><path d="M0 0H1C.89 .2 .775 .37 .775 .56C.775 .74 .86 .88 .934 1H0Z" /></clipPath>
        <clipPath id="hr-photo" clipPathUnits="objectBoundingBox"><path d="M0 0H.918C.84 .19 .775 .37 .775 .56C.775 .74 .82 .89 .863 1H0Z" /></clipPath>
      </svg>
      <header className="relative overflow-hidden bg-[#0A3FA8] text-white lg:sticky lg:top-0 lg:h-screen lg:bg-transparent">
        <div aria-hidden="true" className="absolute inset-0 hidden bg-[linear-gradient(180deg,#1D63DF_0%,#7FB0FA_45%,#A9CBFF_100%)] lg:block lg:[clip-path:url(#hr-band)]" />
        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,#053089_0%,#0A48B0_45%,#2F6FC4_100%)] lg:[clip-path:url(#hr-photo)]">
          <img src={truckUrl} alt="" className="absolute bottom-0 left-0 h-[300px] w-full select-none object-cover object-bottom [mask-image:linear-gradient(180deg,transparent_0%,#000_45%)] lg:h-auto lg:w-[87%] lg:[mask-image:linear-gradient(180deg,transparent_0%,#000_13%)]" />
        </div>
        <div className="relative px-5 pb-[270px] pt-6 sm:px-8 lg:w-[74%] lg:pb-0 lg:pl-[8%] lg:pr-0 lg:pt-[5.5vh]">
          <div className="flex items-center gap-3">
            <img src={markUrl} alt="" className="h-10 w-auto [filter:brightness(0)_invert(1)_drop-shadow(0_0_0_#fff)_drop-shadow(0_0_0_#fff)]" />
            <span className="text-base font-extrabold">THE SUPRA</span>
          </div>
          <h1 className="mt-7 text-3xl font-extrabold leading-[1.15] tracking-[-0.02em] lg:mt-[5vh] lg:text-[clamp(2rem,2.9vw,3.5rem)]">Thông tin <br className="hidden lg:block" />nhân viên</h1>
          <div aria-hidden="true" className="mt-5 h-[3px] w-20 rounded-full bg-[#8DB8FF]" />
          {state === 'ok' && (
            <p className="mt-5 max-w-[520px] text-base leading-relaxed text-white">
              Chào <strong>{name}</strong>, vui lòng điền thông tin để công ty làm hồ sơ nhận việc. Nên chuẩn bị sẵn CCCD và số tài khoản ngân hàng.
            </p>
          )}
        </div>
      </header>

      <main className="w-full pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8 lg:max-w-[1060px] lg:py-12 lg:pl-[3.3vw] lg:pr-10">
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
        {state === 'ok' && (
          <form onSubmit={submit} noValidate>
            <div className="sticky top-0 z-20 border-b border-[#E3E8F4] bg-white px-5 py-3 sm:-mx-8 sm:px-8 lg:hidden">
              <div className="mb-2 flex justify-between text-sm font-semibold text-[#0E1A4F]"><span>Ô bắt buộc đã điền</span><span className="tabular-nums">{count}/{REQUIRED.length}</span></div>
              <div role="progressbar" aria-label="Ô bắt buộc đã điền" aria-valuemin={0} aria-valuemax={REQUIRED.length} aria-valuenow={count} className="h-1.5 overflow-hidden rounded-full bg-[#E3E8F4]">
                <div className="h-full rounded-full bg-[#1D63DF] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(count / REQUIRED.length) * 100}%` }} />
              </div>
            </div>
            {HR_GROUPS.map((g) => (
              <fieldset key={g.id} className={SECTION}>
                <legend className="float-left mb-6 flex w-full items-center justify-between gap-3 text-2xl font-extrabold tracking-[-0.01em] text-[#0B1B5C] before:absolute before:-top-4 before:left-0 before:h-1 before:w-20 before:rounded-full before:bg-[#1D63DF] relative mt-4 lg:text-[32px] lg:leading-tight">
                  {g.title}
                  {groupDone(g.id) && <CircleCheck aria-label="Đã điền đủ" className="h-6 w-6 shrink-0 text-emerald-700" />}
                </legend>
                <div className="clear-both grid grid-cols-1 gap-x-10 gap-y-6 sm:grid-cols-2">
                  {HR_FIELDS.filter((f) => f.group === g.id).map((f) => (
                    <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                      <label htmlFor={`hr-${f.key}`} className="mb-1.5 block text-base font-bold text-[#0B1B5C]">
                        {f.label} {f.required && <span className="text-red-600">*</span>}
                      </label>
                      {control(f)}
                      {errors[f.key]
                        ? <p id={`hr-${f.key}-note`} className="mt-1.5 text-sm font-medium text-red-700">{errors[f.key]}</p>
                        : hint(f) && <p id={`hr-${f.key}-note`} className={`mt-1.5 text-sm text-slate-600 ${HINT_INSIDE.has(f.key) ? '2xl:hidden' : ''}`}>{f.hint}</p>}
                    </div>
                  ))}
                </div>
              </fieldset>
            ))}
            <div className={SECTION}>
              <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-relaxed text-slate-800">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-[#1550C4]" />
                Tôi xác nhận thông tin trên là đúng và đồng ý cho THE SUPRA sử dụng để làm hồ sơ nhân sự, trả lương, thuế và bảo hiểm.
              </label>
              {sendError && <p role="alert" className="mt-3 text-[15px] font-semibold text-red-700">{sendError}</p>}
              <button type="submit" disabled={sending || !consent}
                className="mt-5 inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-[#1550C4] px-8 py-3.5 text-base font-bold text-white hover:bg-[#0B3B9C] disabled:opacity-50 sm:w-auto">
                {sending ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />} {sending ? 'Đang gửi...' : 'Gửi thông tin'}
              </button>
              <p className="mt-3 flex items-start gap-2 text-sm text-slate-600"><Lock className="mt-0.5 h-4 w-4 shrink-0" /> Link này chỉ dành cho bạn và chỉ gửi được một lần. Vui lòng không chuyển cho người khác.</p>
            </div>
          </form>
        )}
      </main>
    </div>
  );
};
