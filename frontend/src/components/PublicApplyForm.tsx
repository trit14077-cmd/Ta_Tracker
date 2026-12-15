import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CircleCheck,
  FileText,
  Handshake,
  LoaderCircle,
  MapPin,
  MessagesSquare,
  PhoneCall,
  ShieldCheck,
  Send,
  Upload,
  Wallet,
  X,
  ChevronDown,
} from 'lucide-react';
import { ApiError } from '../services/candidateService.ts';
import { applicationsService as dataService, type ApplicationForm } from '../services/applicationsService.ts';
import logoUrl from '../assets/the-supra-logo.png';
import markUrl from '../assets/supra-mark.png';
import buildingUrl from '../assets/supra-building.jpg';
import workerUrl from '../assets/apply-worker.jpg';
import patternUrl from '../assets/apply-pattern.jpg';

// Chép nguyên từ OLD/src/components/PublicApplyForm.tsx (M7-3). Gửi qua Edge `apply` (multipart, không base64).
/**
 * Public careers page with the application form ("Ứng tuyển chung"), opened from <web app>?apply=<code> without login.
 * One action: send the application. What the candidate sends goes to the inbox of the TA whose link it is
 * (apps-script/Apply.gs). Everything shown comes from the system (steps of the process, regions of the drop-lists);
 * no invented numbers or testimonials.
 */

const MAX_BYTES = 5 * 1024 * 1024;
// Ảnh tòa nhà mờ dần lên trên và sang phải để hòa vào nền (giống trang đăng nhập).
const BUILDING_MASK = 'linear-gradient(to bottom, transparent 0%, #000 30%), linear-gradient(to right, #000 60%, transparent 100%)';
const EXT = ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png'];
type Errors = Partial<Record<'full_name' | 'phone' | 'email' | 'area' | 'position' | 'note' | 'consent' | 'cv', string>>;
type Region = { region: string; locations: string[] };


/**
 * Photos over 700 KB become a JPEG of at most 1800 px on the long side (quality 0.82): still easy to read, usually
 * 300-600 KB. Anything that cannot be read as an image (or does not get smaller) is kept as it is.
 */
async function shrinkImage(file: File): Promise<File> {
  if (file.size <= 700 * 1024 || typeof createImageBitmap !== 'function') return file;
  try {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff'; // transparent PNG areas become white, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.(png|jpe?g)$/i, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

const STEPS = [
  { icon: Send, title: 'Gửi thông tin', text: 'Điền form bên trên trong khoảng 2 phút. CV có thể gửi kèm hoặc bổ sung sau.' },
  { icon: PhoneCall, title: 'Trao đổi qua điện thoại', text: 'Chuyên viên tuyển dụng gọi cho bạn để tìm hiểu nhu cầu, khu vực và ca làm mong muốn.' },
  { icon: MessagesSquare, title: 'Phỏng vấn', text: 'Bạn gặp trực tiếp quản lý bộ phận để trao đổi về công việc và môi trường làm việc.' },
  { icon: Handshake, title: 'Nhận việc', text: 'Hoàn tất giấy tờ, nhận lịch đi làm và được hướng dẫn trong những ngày đầu.' },
];

const FAQ = [
  { q: 'Tôi chưa có CV thì có ứng tuyển được không?', a: 'Được. CV không bắt buộc. Bạn chỉ cần để lại họ tên và số điện thoại; nếu cần, chuyên viên tuyển dụng sẽ hướng dẫn bạn bổ sung sau.' },
  { q: 'Ứng tuyển có mất phí không?', a: 'Không. THE SUPRA không thu bất kỳ khoản phí nào trong suốt quá trình tuyển dụng. Nếu có ai yêu cầu bạn nộp tiền để được nhận việc, hãy từ chối và báo cho chúng tôi.' },
  { q: 'Khi nào tôi được liên hệ?', a: 'Hồ sơ được chuyển ngay đến bộ phận tuyển dụng. Chúng tôi sẽ gọi cho bạn qua số điện thoại đã đăng ký khi có vị trí phù hợp với khu vực bạn mong muốn.' },
  { q: 'Thông tin của tôi được dùng vào việc gì?', a: 'Chỉ dùng cho mục đích tuyển dụng của THE SUPRA và chỉ bộ phận tuyển dụng được xem. Chúng tôi không chia sẻ thông tin của bạn cho bên ngoài.' },
  { q: 'Tôi muốn làm ở khu vực khác thì sao?', a: 'Bạn ghi rõ tỉnh / thành phố mong muốn ở ô "Khu vực mong muốn làm việc". Bạn có thể ghi nhiều nơi trong phần Giới thiệu ngắn.' },
  { q: 'Tôi gửi nhầm thông tin thì làm thế nào?', a: 'Bạn có thể gửi lại form sau ít phút với thông tin đúng, hoặc báo lại khi chuyên viên tuyển dụng gọi cho bạn.' },
];

export const PublicApplyForm: React.FC<{ code: string }> = ({ code }) => {
  const [linkState, setLinkState] = useState<'checking' | 'ok' | 'bad'>('checking');
  const [linkError, setLinkError] = useState('');
  const [regions, setRegions] = useState<Region[]>([]);
  const [positions, setPositions] = useState<string[]>([]);
  useEffect(() => {
    dataService.checkApplyLink(code).then(
      (r) => {
        setRegions(r.regions);
        setPositions(r.positions);
        setLinkState('ok');
      },
      (e) => {
        // Chỉ link sai thật (404 BAD_LINK) mới thay form bằng thông báo; lỗi mạng thì vẫn cho điền (khi gửi trang tự thử lại).
        if (e instanceof ApiError && e.status === 404) {
          setLinkState('bad');
          setLinkError(e.message);
        } else setLinkState('ok');
      }
    );
  }, [code]);

  const [form, setForm] = useState<ApplicationForm>({ full_name: '', phone: '', email: '', area: '', position: '', note: '', consent: false, website: '' });
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [sendError, setSendError] = useState('');
  const [done, setDone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLElement>(null);

  const goToForm = () => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    formRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    window.setTimeout(() => document.getElementById('ap-name')?.focus({ preventScroll: true }), reduce ? 0 : 500);
  };

  const set = (k: keyof ApplicationForm, v: string | boolean) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const pickFile = async (picked: File | null | undefined) => {
    if (!picked) return;
    const ext = (picked.name.split('.').pop() || '').toLowerCase();
    if (!EXT.includes(ext)) return setErrors((e) => ({ ...e, cv: 'Chỉ nhận file PDF, DOC, DOCX, JPG, PNG.' }));
    // A photo of a CV taken on a phone is often 3-5 MB: shrink it here, so it uploads in a moment on 4G.
    const f = ['jpg', 'jpeg', 'png'].includes(ext) ? await shrinkImage(picked) : picked;
    if (f.size > MAX_BYTES) return setErrors((e) => ({ ...e, cv: 'File CV tối đa 5 MB.' }));
    setErrors((e) => ({ ...e, cv: undefined }));
    setFile(f);
  };

  const validate = (): Errors => {
    const e: Errors = {};
    if (!form.full_name.trim()) e.full_name = 'Vui lòng nhập họ và tên.';
    const digits = form.phone.replace(/\D/g, '');
    if (!form.phone.trim()) e.phone = 'Vui lòng nhập số điện thoại.';
    else if (digits.length < 9 || digits.length > 12) e.phone = 'Số điện thoại chưa đúng (VD: 0912345678).';
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = 'Email chưa đúng định dạng.';
    if (!form.position || !positions.includes(form.position)) e.position = 'Vui lòng chọn vị trí ứng tuyển.';
    if (!form.consent) e.consent = 'Vui lòng đồng ý để chúng tôi lưu và sử dụng thông tin.';
    return e;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSendError('');
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      const first = (['full_name', 'phone', 'email', 'consent'] as const).find((k) => e[k]);
      if (first) document.getElementById(first === 'consent' ? 'ap-consent' : `ap-${first === 'full_name' ? 'name' : first}`)?.focus();
      return;
    }
    setSending(true);
    try {
      const cv = file;
      // Many people at once: Google runs at most ~30 at the same moment and answers the others "busy" (503 / an HTML
      // error page / a dropped call). Try again up to 5 times, waiting longer each time (about 30 s in all, with a
      // random part so people do not all come back at the same second). Safe: a repeat of a submission that was in
      // fact saved is recognised by its phone and not stored twice.
      for (let attempt = 0; ; attempt++) {
        try {
          await dataService.submitApplication(code, { ...form, cv });
          break;
        } catch (err) {
          const retryable = err instanceof ApiError && (err.status === 0 || err.status === 503);
          if (!retryable || attempt >= 5) throw err;
          setRetrying(true);
          await new Promise((r) => setTimeout(r, 2000 * (attempt + 1) + Math.random() * 2000));
        }
      }
      setDone(true);
      formRef.current?.scrollIntoView({ block: 'start' });
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields as Errors);
      setSendError(err instanceof Error ? err.message : 'Chưa gửi được hồ sơ. Vui lòng thử lại.');
    } finally {
      setSending(false);
      setRetrying(false);
    }
  };

  const input = 'w-full px-3.5 py-2.5 text-[15px] text-slate-900 border rounded-2xl bg-[#EEF2F9] placeholder:text-[#6B7593] focus:outline-none focus:ring-4 focus:ring-[#1C2E8C]/15 focus:border-[#1C2E8C] focus:bg-white transition-colors';
  const border = (k: keyof Errors) => (errors[k] ? 'border-red-400' : 'border-[#DDE4F2]');
  const label = 'block text-[13px] font-semibold text-[#0E1A4F] mb-1';
  const err = (k: keyof Errors) => (errors[k] ? <p className="mt-1.5 text-xs text-red-600">{errors[k]}</p> : null);
  const allLocations = regions.flatMap((r) => r.locations);
  const year = new Date().getFullYear();

  // ---------------------------------------------------------------- the form card
  const card = (
    <section
      ref={formRef}
      id="ung-tuyen"
      aria-labelledby="ap-form-title"
      className="scroll-mt-20 rounded-3xl border border-white bg-white/90 backdrop-blur-xl text-slate-900 shadow-[0_24px_60px_rgba(28,46,140,0.14)]"
    >
      {/* The form shows at once; the link is checked in the background and only a bad link replaces it. */}
      {linkState === 'bad' ? (
        <div className="px-6 py-16 text-center">
          <p className="text-base font-bold text-slate-900">Link ứng tuyển không còn hiệu lực</p>
          <p className="mt-2 text-sm text-slate-600">{linkError}</p>
        </div>
      ) : done ? (
        <div className="px-6 sm:px-10 py-14 text-center" role="status">
          <div className="mx-auto w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center">
            <CircleCheck className="w-8 h-8 text-emerald-600" />
          </div>
          <h2 id="ap-form-title" className="mt-5 text-2xl font-extrabold tracking-tight text-[#0E1A4F]">Đã gửi hồ sơ thành công</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-slate-600 max-w-sm mx-auto">
            Cảm ơn <strong className="text-slate-900">{form.full_name.trim()}</strong> đã quan tâm đến THE SUPRA. Chuyên viên tuyển dụng sẽ gọi cho bạn qua số{' '}
            <strong className="text-slate-900 whitespace-nowrap">{form.phone.trim()}</strong> khi có vị trí phù hợp.
          </p>
          <p className="mt-6 text-xs text-slate-500">THE SUPRA không thu bất kỳ khoản phí tuyển dụng nào.</p>
        </div>
      ) : (
        <>
          <div className="px-6 sm:px-6 pt-5 pb-3 border-b border-slate-100">
            <h2 id="ap-form-title" className="text-xl font-extrabold tracking-tight text-[#0E1A4F]">Thông tin ứng tuyển</h2>
            <p className="mt-1 text-sm text-slate-500">Các mục có dấu <span className="text-red-600">*</span> là bắt buộc.</p>
          </div>
          <form onSubmit={submit} noValidate className="px-6 py-4 space-y-3">
            <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="ap-position" className={label}>Vị trí ứng tuyển <span className="text-red-600">*</span></label>
                <input
                  id="ap-position"
                  list="ap-positions"
                  autoComplete="off"
                  value={form.position}
                  onChange={(e) => {
                    // Gõ đúng tên nhưng khác hoa/thường thì đổi về đúng tên trong danh sách.
                    const typed = e.target.value;
                    set('position', positions.find((p) => p.toLowerCase() === typed.trim().toLowerCase()) ?? typed);
                  }}
                  placeholder="Gõ để tìm vị trí..."
                  className={`${input} ${border('position')}`}
                  aria-invalid={Boolean(errors.position)}
                />
                <datalist id="ap-positions">
                  {positions.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
                {err('position')}
              </div>
              <div>
                <label htmlFor="ap-name" className={label}>Họ và tên <span className="text-red-600">*</span></label>
                <input id="ap-name" autoComplete="name" value={form.full_name} onChange={(e) => set('full_name', e.target.value)} placeholder="Nguyễn Văn A" className={`${input} ${border('full_name')}`} maxLength={100} aria-invalid={Boolean(errors.full_name)} />
                {err('full_name')}
              </div>
              <div>
                <label htmlFor="ap-phone" className={label}>Số điện thoại <span className="text-red-600">*</span></label>
                <input id="ap-phone" type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="0912 345 678" className={`${input} ${border('phone')}`} maxLength={20} aria-invalid={Boolean(errors.phone)} />
                {err('phone')}
              </div>
              <div>
                <label htmlFor="ap-email" className={label}>Email</label>
                <input id="ap-email" type="email" autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="ten@gmail.com" className={`${input} ${border('email')}`} maxLength={120} aria-invalid={Boolean(errors.email)} />
                {err('email')}
              </div>
              <div>
                <label htmlFor="ap-area" className={label}>Khu vực mong muốn làm việc</label>
                <input id="ap-area" list="ap-areas" value={form.area} onChange={(e) => set('area', e.target.value)} placeholder="VD: Bình Dương" className={`${input} ${border('area')}`} maxLength={100} />
                <datalist id="ap-areas">
                  {allLocations.map((l) => (
                    <option key={l} value={l} />
                  ))}
                </datalist>
                {err('area')}
              </div>
            </div>

            <div>
              <span className={label}>CV <span className="font-normal text-slate-500">(không bắt buộc · PDF, DOC, DOCX, JPG, PNG · tối đa 5 MB)</span></span>
              {file ? (
                <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl border border-[#1C2E8C]/40 bg-blue-50/60">
                  <FileText className="w-5 h-5 text-[#1C2E8C] shrink-0" />
                  <span className="flex-1 min-w-0 truncate text-sm font-medium text-slate-800">{file.name}</span>
                  <span className="text-xs text-slate-500 shrink-0">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
                  <button type="button" onClick={() => setFile(null)} aria-label="Bỏ file CV" className="p-1 text-slate-500 hover:text-slate-900 rounded">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    pickFile(e.dataTransfer.files?.[0]);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-2xl border-[1.5px] border-dashed text-left text-sm transition-colors ${
                    dragOver ? 'border-[#1C2E8C] bg-[#E4EAF6]' : errors.cv ? 'border-red-300 bg-red-50/40' : 'border-[#C5CFE6] bg-[#EEF2F9] hover:border-[#1C2E8C] hover:bg-[#E4EAF6]'
                  }`}
                >
                  <Upload className="w-5 h-5 text-[#1C2E8C] shrink-0" />
                  <span className="text-slate-600"><span className="font-semibold text-[#1C2E8C]">Nhấn để chọn file CV</span> hoặc kéo thả vào đây</span>
                </button>
              )}
              <input ref={fileRef} type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" className="hidden" onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
              {err('cv')}
            </div>

            <div>
              <label htmlFor="ap-note" className={label}>Giới thiệu ngắn / Ghi chú</label>
              <textarea id="ap-note" rows={2} value={form.note} onChange={(e) => set('note', e.target.value)} placeholder="Kinh nghiệm, vị trí hoặc ca làm bạn quan tâm..." className={`${input} ${border('note')} resize-none`} maxLength={1000} />
              {err('note')}
            </div>

            {/* Honeypot: hidden from people, bots fill it in. */}
            <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
              <label>
                Website <input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set('website', e.target.value)} />
              </label>
            </div>

            <div>
              <label className="flex items-start gap-3 text-sm leading-relaxed text-slate-700 cursor-pointer">
                <input id="ap-consent" type="checkbox" checked={form.consent} onChange={(e) => set('consent', e.target.checked)} className="mt-0.5 w-[18px] h-[18px] rounded border-slate-300 accent-[#1C2E8C] shrink-0" />
                <span>Tôi đồng ý để THE SUPRA lưu trữ và sử dụng thông tin này cho mục đích tuyển dụng. <span className="text-red-600">*</span></span>
              </label>
              {err('consent')}
            </div>

            {sendError && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">{sendError}</p>}

            <button
              type="submit"
              disabled={sending || !form.consent}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gradient-to-r from-[#1C2E8C] via-[#2F4DB5] to-[#4F6FD0] hover:brightness-110 text-white text-base font-semibold shadow-[0_10px_24px_rgba(28,46,140,0.28)] transition-all disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-4 focus-visible:ring-[#1C2E8C]/30"
            >
              {sending ? <LoaderCircle className="w-4 h-4 animate-spin" /> : null}
              {sending ? (retrying ? 'Đang đông người gửi, đang thử lại...' : 'Đang gửi hồ sơ...') : 'Gửi hồ sơ ứng tuyển'}
              {!sending && <ArrowRight className="w-4 h-4" />}
            </button>
            <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5" /> Thông tin chỉ dùng cho tuyển dụng, không chia sẻ ra bên ngoài.
            </p>
          </form>
        </>
      )}
    </section>
  );

  // ---------------------------------------------------------------- page
  return (
    <div className="min-h-screen bg-[#F6F8FC] text-[#0F1A3D] antialiased">
      {/* Màn đầu: cùng nền, vòng tròn và ảnh tòa nhà như trang đăng nhập */}
      <div className="relative overflow-hidden min-h-screen bg-[linear-gradient(160deg,#D9E4F6_0%,#E9EFF9_42%,#F6F8FC_100%)]">
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 w-full h-full" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice">
          <circle cx="1180" cy="40" r="260" fill="#E4EAF6" opacity=".8" />
          <circle cx="1040" cy="460" r="420" fill="none" stroke="#FFFFFF" strokeOpacity=".7" strokeWidth="1.5" />
          <circle cx="1120" cy="420" r="520" fill="none" stroke="#FFFFFF" strokeOpacity=".5" strokeWidth="1.5" />
          <circle cx="980" cy="760" r="300" fill="#FFFFFF" opacity=".35" />
        </svg>
        <img
          src={buildingUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute left-0 bottom-0 hidden lg:block w-[min(62vw,900px)] h-[40vh] max-h-[420px] object-cover object-left-top"
          style={{ WebkitMaskImage: BUILDING_MASK, maskImage: BUILDING_MASK, WebkitMaskComposite: 'source-in', maskComposite: 'intersect' }}
        />

        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#F4F6FB]" />

        <header className="relative z-10 flex items-center gap-3 px-5 pt-5 md:px-16 md:pt-8">
          <img src={markUrl} alt="" className="h-11 w-auto drop-shadow-[0_1px_2px_rgba(28,46,140,0.35)]" />
          <span className="text-base md:text-[17px] font-extrabold tracking-[0.04em] text-[#1C2E8C]">THE SUPRA</span>
        </header>

        <div className="relative z-10 mx-auto flex w-full max-w-[1180px] flex-col items-center gap-10 px-5 pt-8 pb-24 md:px-16 lg:flex-row lg:items-start lg:justify-between lg:gap-12">
          <div className="w-full max-w-[520px] text-center lg:pt-14 lg:text-left">
            <span className="inline-flex items-center gap-2.5 rounded-full border border-white bg-white/70 px-4 py-2 text-xs font-semibold tracking-[0.04em] text-[#1C2E8C]">
              <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-br from-[#1C2E8C] to-[#7F96D6]" />
              THE SUPRA – TUYỂN DỤNG
            </span>
            <h1 className="mt-6 text-4xl md:text-[56px] font-extrabold leading-[1.1] tracking-[-0.025em] text-[#0E1A4F]">
              Gia nhập <span className="bg-gradient-to-r from-[#1C2E8C] via-[#3D5FCB] to-[#8BA2DC] bg-clip-text text-transparent">đội ngũ</span>
            </h1>
            <p className="mt-3.5 text-base md:text-lg leading-relaxed text-[#2A3563]">
              Để lại thông tin trong khoảng 2 phút, bộ phận tuyển dụng sẽ liên hệ với bạn.
            </p>
            <div className="mx-auto mt-6 h-[3px] w-[110px] rounded-full bg-gradient-to-r from-[#1C2E8C] to-[#8BA2DC] lg:mx-0" />
            <ul className="mt-6 flex flex-wrap justify-center gap-2 lg:justify-start">
              {[
                { icon: FileText, t: 'CV không bắt buộc' },
                { icon: Wallet, t: 'Không thu phí' },
                { icon: ShieldCheck, t: 'Bảo mật thông tin' },
              ].map(({ icon: Icon, t }) => (
                <li key={t} className="inline-flex items-center gap-1.5 rounded-full border border-white bg-white/70 px-3 py-1.5 text-[13px] font-semibold text-[#0E1A4F]">
                  <Icon className="w-3.5 h-3.5 text-[#1C2E8C]" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="w-full max-w-[470px] shrink-0">{card}</div>
        </div>
      </div>

      {/* How it works */}
      <section aria-labelledby="steps-title" className="relative overflow-hidden py-16 lg:py-24 bg-[linear-gradient(180deg,#F4F6FB_0%,#E6ECF8_55%,#F4F6FB_100%)]">
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 top-24 h-[460px] w-[460px] rounded-full bg-[#DCE4F5]/70" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-56 bottom-[-220px] h-[520px] w-[520px] rounded-full border border-white" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6">
          <p className="text-sm font-semibold text-[#1C2E8C]">Quy trình</p>
          <h2 id="steps-title" className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0E1A4F]">4 bước để bắt đầu công việc</h2>
          <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_380px] items-center">
          <ol className="grid gap-6 sm:grid-cols-2">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="relative rounded-3xl border border-white bg-white/90 p-6 shadow-[0_18px_40px_rgba(28,46,140,0.10)]">
                <div className="flex items-center justify-between">
                  <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#1C2E8C] to-[#4F6FD0] text-white shadow-[0_6px_14px_rgba(28,46,140,0.28)] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="text-4xl font-extrabold text-[#D3DCF0] tabular-nums select-none" aria-hidden="true">0{i + 1}</span>
                </div>
                <h3 className="mt-5 text-base font-bold text-slate-900">
                  <span className="sr-only">Bước {i + 1}: </span>
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p>
              </li>
            ))}
          </ol>
          <img src={workerUrl} alt="Nhân viên kho đang kiểm tra hàng hóa" loading="lazy" className="hidden lg:block w-full h-full max-h-[420px] object-cover rounded-3xl border-4 border-white shadow-[0_24px_60px_rgba(28,46,140,0.18)]" />
          </div>
        </div>
      </section>

      {/* Where we recruit (from the company's drop-lists) */}
      {regions.length > 0 && (
        <section aria-labelledby="areas-title" className="py-16 lg:py-24 bg-[#F4F6FB]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <p className="text-sm font-semibold text-[#1C2E8C]">Địa điểm làm việc</p>
            <h2 id="areas-title" className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0E1A4F]">Khu vực đang tuyển dụng</h2>
            <p className="mt-3 text-slate-600 max-w-2xl">Chọn nơi thuận tiện nhất với bạn ở ô "Khu vực mong muốn làm việc".</p>
            <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {regions.map((r) => (
                <div key={r.region} className="rounded-3xl bg-white border border-[#DDE4F2] p-6 shadow-[0_10px_30px_rgba(28,46,140,0.07)]">
                  <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                    <MapPin className="w-4 h-4 text-[#1C2E8C]" /> {r.region}
                  </h3>
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {r.locations.map((l) => (
                      <li key={l} className="px-2.5 py-1 rounded-md bg-slate-100 text-[13px] text-slate-700">{l}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAQ */}
      <section aria-labelledby="faq-title" className="py-16 lg:py-24 bg-[linear-gradient(180deg,#F4F6FB_0%,#E9EFF9_100%)]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <p className="text-sm font-semibold text-[#1C2E8C] text-center">Câu hỏi thường gặp</p>
          <h2 id="faq-title" className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0E1A4F] text-center">Bạn cần biết trước khi ứng tuyển</h2>
          <div className="mt-10 space-y-3">
            {FAQ.map(({ q, a }) => (
              <details key={q} className="group rounded-2xl border border-white bg-white/90 px-5 py-4 shadow-[0_8px_24px_rgba(28,46,140,0.07)]">
                <summary className="flex items-center justify-between gap-4 cursor-pointer list-none text-base font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">
                  {q}
                  <ChevronDown className="w-5 h-5 text-slate-500 shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-slate-600">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final call to action */}
      {linkState !== 'bad' && !done && (
        <section className="relative overflow-hidden text-white" style={{ backgroundColor: '#1C2E8C', backgroundImage: `url(${patternUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-14 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Sẵn sàng bắt đầu cùng THE SUPRA?</h2>
              <p className="mt-2 text-blue-100/85">Chỉ mất khoảng 2 phút. Không cần CV.</p>
            </div>
            <button type="button" onClick={goToForm} className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-white text-[#1C2E8C] font-bold hover:bg-[#EEF2F9] transition-colors">
              Ứng tuyển ngay <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      <footer className="bg-[#F4F6FB] border-t border-[#DDE4F2]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-sm text-slate-500">
          <img src={logoUrl} alt="THE SUPRA" className="h-9 w-auto self-start" />
          <p className="max-w-xl sm:text-right">
            © {year} THE SUPRA. THE SUPRA không thu phí tuyển dụng dưới bất kỳ hình thức nào. Hãy cảnh giác với các lời mời nộp tiền để được nhận việc.
          </p>
        </div>
      </footer>
    </div>
  );
};
