// Form "Thông tin nhân viên" ứng viên tự điền bằng link riêng (0107). Cùng danh sách ô và cách kiểm với form của TA (shared/hrInfoRules).
// Chỉ tiếng Việt như trang ứng tuyển. Bản đang điền dở giữ trong sessionStorage của tab này, gửi xong hoặc đóng tab là mất.
import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, CircleCheck, LoaderCircle, Lock, Send } from 'lucide-react';
import { HR_FIELDS, HR_GROUPS, validateHrInfo, type HrField } from '../../../shared/hrInfoRules.ts';
import { ApiError } from '../services/candidateService.ts';
import { hrService } from '../services/hrService.ts';
import markUrl from '../assets/supra-mark.png';
import truckUrl from '../assets/apply-hero.jpg';

/** Gõ số tới đâu tự thêm dấu / tới đó: 20102021 -> 20/10/2021. Đang xóa hoặc gõ dấu khác thì để nguyên. */
function typeDate(v: string, prev: string): string {
  if (v.length <= prev.length || /[^\d/]/.test(v)) return v;
  const d = v.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}
const NUMERIC = new Set(['date', 'phone', 'cccd', 'cmnd', 'account']);
const REQUIRED = HR_FIELDS.filter((f) => f.required);
const CARD = 'rounded-3xl border border-[#E3E8F4] bg-white shadow-[0_12px_32px_rgba(28,46,140,0.08)]';
const LINK_CODES = new Set(['BAD_LINK', 'LINK_USED', 'LINK_EXPIRED']);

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
      'aria-describedby': err || f.hint ? `hr-${f.key}-note` : undefined,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(f, e.target.value),
      onBlur: () => blur(f),
      // chữ 16px để iPhone không tự phóng to; scroll-mt chừa chỗ cho nhãn và thanh tiến độ khi nhảy tới ô lỗi
      className: `block w-full min-h-12 scroll-mt-28 rounded-2xl border px-4 py-3 text-base text-[#0F1A3D] placeholder:text-slate-500 transition-colors focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#1C2E8C]/15 focus:border-[#1C2E8C] ${err ? 'border-red-500 bg-red-50' : 'border-[#CBD5EA] bg-[#F4F7FC]'}`,
    };
    if (f.type === 'select') {
      return (
        <div className="relative">
          <select {...common} className={`${common.className} appearance-none pr-11`}>
            <option value="">Chọn</option>
            {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
        </div>
      );
    }
    if (f.type === 'textarea') return <textarea {...common} rows={2} maxLength={500} />;
    return (
      <input {...common} maxLength={300} autoComplete="off" type={f.type === 'email' ? 'email' : 'text'}
        inputMode={NUMERIC.has(f.type) ? 'numeric' : undefined} placeholder={f.type === 'date' ? 'DD/MM/YYYY' : undefined} />
    );
  };

  const filled = (f: HrField) => Boolean((data[f.key] ?? '').trim()) && !errors[f.key];
  const count = REQUIRED.filter(filled).length;

  return (
    <div className="min-h-screen bg-[#F4F6FB] text-[#0F1A3D] antialiased">
      {/* Màn đầu: cùng ảnh và lớp phủ với trang ứng tuyển (PublicApplyForm) */}
      <header className="relative overflow-hidden bg-[#1C2E8C] text-white">
        <img src={truckUrl} alt="" className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-[12%_85%] lg:object-[50%_62%]" />
        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(14,26,79,0.82)_0%,rgba(22,36,110,0.74)_60%,rgba(28,46,140,0.92)_100%)] lg:bg-[linear-gradient(90deg,rgba(14,26,79,0.94)_0%,rgba(28,46,140,0.78)_45%,rgba(47,77,181,0.15)_100%)]" />
        <div className="relative mx-auto max-w-4xl px-5 pb-24 pt-5 sm:px-6 sm:pt-8 lg:pb-32">
          <div className="flex items-center gap-3">
            <img src={markUrl} alt="" className="h-10 w-auto brightness-0 invert sm:h-11" />
            <span className="text-base font-extrabold tracking-[0.04em]">THE SUPRA</span>
          </div>
          <h1 className="mt-8 text-[32px] font-extrabold leading-[1.15] tracking-[-0.02em] sm:text-5xl lg:mt-12">Thông tin nhân viên</h1>
          {state === 'ok' && (
            <p className="mt-3 max-w-[540px] text-base leading-relaxed text-[#E4EAFA] sm:text-lg">
              Chào <strong className="text-white">{name}</strong>, vui lòng điền thông tin để công ty làm hồ sơ nhận việc. Nên chuẩn bị sẵn CCCD và số tài khoản ngân hàng.
            </p>
          )}
        </div>
      </header>

      <main className="relative z-10 mx-auto -mt-14 max-w-4xl px-3 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:-mt-20">
        {state === 'checking' && <p className={`${CARD} flex items-center gap-2 p-6 text-slate-700`}><LoaderCircle className="h-5 w-5 animate-spin" /> Đang mở form...</p>}
        {(state === 'bad' || state === 'offline') && (
          <div role="alert" className={`${CARD} p-6 sm:p-8`}>
            <h2 className="text-lg font-bold">{state === 'bad' ? 'Không mở được form' : 'Chưa kết nối được'}</h2>
            <p className="mt-2 text-slate-700">{state === 'bad' ? linkMsg : 'Vui lòng kiểm tra mạng rồi thử lại.'}</p>
            {state === 'offline' && <button type="button" onClick={check} className="mt-5 min-h-12 w-full rounded-2xl bg-[#1C2E8C] px-6 font-bold text-white sm:w-auto">Thử lại</button>}
          </div>
        )}
        {state === 'done' && (
          <div role="status" className={`${CARD} p-6 sm:p-8`}>
            <h2 className="flex items-center gap-2 text-lg font-bold text-emerald-800"><CircleCheck className="h-6 w-6" /> Đã gửi thông tin</h2>
            <p className="mt-2 text-slate-700">THE SUPRA đã nhận được thông tin của bạn. Nếu cần sửa, vui lòng liên hệ chuyên viên tuyển dụng để nhận link mới.</p>
          </div>
        )}
        {state === 'ok' && (
          <form onSubmit={submit} noValidate className="space-y-4 sm:space-y-5">
            <div className={`${CARD} sticky top-2 z-20 px-4 py-3 sm:px-6`}>
              <div className="flex items-center justify-between gap-3 text-sm font-semibold text-[#0E1A4F]">
                <span id="hr-progress">Ô bắt buộc đã điền</span>
                <span className="tabular-nums">{count}/{REQUIRED.length}</span>
              </div>
              <div role="progressbar" aria-labelledby="hr-progress" aria-valuemin={0} aria-valuemax={REQUIRED.length} aria-valuenow={count} className="mt-2 h-2 overflow-hidden rounded-full bg-[#E3E8F4]">
                <div className="h-full rounded-full bg-[#2F4DB5] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(count / REQUIRED.length) * 100}%` }} />
              </div>
            </div>
            {HR_GROUPS.map((g, i) => (
              <fieldset key={g.id} className={`${CARD} min-w-0 p-4 sm:p-7`}>
                <legend className="float-left mb-5 flex w-full items-center gap-3 text-lg font-extrabold text-[#0E1A4F] sm:text-xl">
                  {REQUIRED.filter((f) => f.group === g.id).every(filled)
                    ? <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-white"><Check aria-label="Đã điền đủ" className="h-5 w-5" /></span>
                    : <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E6ECFA] text-sm text-[#1C2E8C]">{i + 1}</span>}
                  {g.title}
                </legend>
                <div className="clear-both grid grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2">
                  {HR_FIELDS.filter((f) => f.group === g.id).map((f) => (
                    <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                      <label htmlFor={`hr-${f.key}`} className="mb-1.5 block text-[15px] font-semibold text-[#0E1A4F] sm:text-sm">
                        {f.label} {f.required && <span className="text-red-600">*</span>}
                      </label>
                      {control(f)}
                      {errors[f.key]
                        ? <p id={`hr-${f.key}-note`} className="mt-1.5 text-sm font-medium text-red-700">{errors[f.key]}</p>
                        : f.hint && <p id={`hr-${f.key}-note`} className="mt-1.5 text-sm text-slate-600">{f.hint}</p>}
                    </div>
                  ))}
                </div>
              </fieldset>
            ))}
            <div className={`${CARD} p-4 sm:p-7`}>
              <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-relaxed text-slate-800">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-[#1C2E8C]" />
                Tôi xác nhận thông tin trên là đúng và đồng ý cho THE SUPRA sử dụng để làm hồ sơ nhân sự, trả lương, thuế và bảo hiểm.
              </label>
              {sendError && <p role="alert" className="mt-3 text-[15px] font-semibold text-red-700">{sendError}</p>}
              <button type="submit" disabled={sending || !consent}
                className="mt-5 inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[#1C2E8C] px-8 py-3.5 text-base font-bold text-white hover:bg-[#14226B] disabled:opacity-50 sm:w-auto">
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
