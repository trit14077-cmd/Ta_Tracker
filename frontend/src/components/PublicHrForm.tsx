// Form "Thông tin nhân viên" ứng viên tự điền bằng link riêng (0107). Cùng danh sách ô và cách kiểm với form của TA (shared/hrInfoRules).
// Chỉ tiếng Việt như trang ứng tuyển. Bản đang điền dở giữ trong sessionStorage của tab này, gửi xong hoặc đóng tab là mất.
import React, { useEffect, useState } from 'react';
import { CircleCheck, LoaderCircle, Lock, Send } from 'lucide-react';
import { HR_FIELDS, HR_GROUPS, validateHrInfo, type HrField } from '../../../shared/hrInfoRules.ts';
import { ApiError } from '../services/candidateService.ts';
import { hrService } from '../services/hrService.ts';
import markUrl from '../assets/supra-mark.png';

/** Gõ số tới đâu tự thêm dấu / tới đó: 20102021 -> 20/10/2021. Đang xóa hoặc gõ dấu khác thì để nguyên. */
function typeDate(v: string, prev: string): string {
  if (v.length <= prev.length || /[^\d/]/.test(v)) return v;
  const d = v.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}
const NUMERIC = new Set(['date', 'phone', 'cccd', 'cmnd', 'account']);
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
      className: `w-full px-3.5 py-2.5 text-base text-slate-900 border rounded-xl bg-white focus:outline-none focus:ring-4 focus:ring-[#1C2E8C]/15 focus:border-[#1C2E8C] ${err ? 'border-red-500' : 'border-slate-300'}`,
    };
    if (f.type === 'select') {
      return (
        <select {...common}>
          <option value="">Chọn</option>
          {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      );
    }
    if (f.type === 'textarea') return <textarea {...common} rows={2} maxLength={500} />;
    return (
      <input {...common} maxLength={300} autoComplete="off" type={f.type === 'email' ? 'email' : 'text'}
        inputMode={NUMERIC.has(f.type) ? 'numeric' : undefined} placeholder={f.type === 'date' ? 'DD/MM/YYYY' : undefined} />
    );
  };

  return (
    <div className="min-h-screen">
      <header className="bg-[#1C2E8C] text-white">
        <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
          <div className="flex items-center gap-3">
            <img src={markUrl} alt="" className="h-9 w-auto brightness-0 invert" />
            <span className="font-extrabold tracking-wide">THE SUPRA</span>
          </div>
          <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">Thông tin nhân viên</h1>
          {state === 'ok' && (
            <p className="mt-2 text-[15px] leading-relaxed text-[#DCE4F8]">
              Chào <strong className="text-white">{name}</strong>, vui lòng điền thông tin để công ty làm hồ sơ nhận việc. Nên chuẩn bị sẵn CCCD và số tài khoản ngân hàng.
            </p>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        {state === 'checking' && <p className="flex items-center gap-2 py-10 text-slate-600"><LoaderCircle className="h-5 w-5 animate-spin" /> Đang mở form...</p>}
        {(state === 'bad' || state === 'offline') && (
          <div role="alert" className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-bold">{state === 'bad' ? 'Không mở được form' : 'Chưa kết nối được'}</h2>
            <p className="mt-2 text-slate-700">{state === 'bad' ? linkMsg : 'Vui lòng kiểm tra mạng rồi thử lại.'}</p>
            {state === 'offline' && <button type="button" onClick={check} className="mt-4 rounded-xl bg-[#1C2E8C] px-5 py-2.5 font-semibold text-white">Thử lại</button>}
          </div>
        )}
        {state === 'done' && (
          <div role="status" className="rounded-2xl border border-emerald-200 bg-white p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold text-emerald-800"><CircleCheck className="h-6 w-6" /> Đã gửi thông tin</h2>
            <p className="mt-2 text-slate-700">THE SUPRA đã nhận được thông tin của bạn. Nếu cần sửa, vui lòng liên hệ chuyên viên tuyển dụng để nhận link mới.</p>
          </div>
        )}
        {state === 'ok' && (
          <form onSubmit={submit} noValidate className="space-y-5">
            {HR_GROUPS.map((g) => (
              <fieldset key={g.id} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
                <legend className="float-left mb-4 w-full text-lg font-bold text-[#0E1A4F]">{g.title}</legend>
                <div className="clear-both grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
                  {HR_FIELDS.filter((f) => f.group === g.id).map((f) => (
                    <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                      <label htmlFor={`hr-${f.key}`} className="mb-1 block text-sm font-semibold text-slate-800">
                        {f.label} {f.required && <span className="text-red-600">*</span>}
                      </label>
                      {control(f)}
                      {errors[f.key]
                        ? <p id={`hr-${f.key}-note`} className="mt-1 text-sm text-red-700">{errors[f.key]}</p>
                        : f.hint && <p id={`hr-${f.key}-note`} className="mt-1 text-sm text-slate-500">{f.hint}</p>}
                    </div>
                  ))}
                </div>
              </fieldset>
            ))}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
              <label className="flex items-start gap-3 text-[15px] text-slate-800">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#1C2E8C]" />
                Tôi xác nhận thông tin trên là đúng và đồng ý cho THE SUPRA sử dụng để làm hồ sơ nhân sự, trả lương, thuế và bảo hiểm.
              </label>
              {sendError && <p role="alert" className="mt-3 text-[15px] font-semibold text-red-700">{sendError}</p>}
              <button type="submit" disabled={sending || !consent}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1C2E8C] px-6 py-3 text-base font-bold text-white hover:bg-[#14226B] disabled:opacity-50 sm:w-auto">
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
