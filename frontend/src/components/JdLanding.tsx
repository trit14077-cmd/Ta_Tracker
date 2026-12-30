import React from 'react';
import { MapPin, Wallet } from 'lucide-react';
import { jdLines, type JdContent } from '../../../shared/jdPage.ts';
import markUrl from '../assets/supra-mark.png';
import coverUrl from '../assets/apply-hero.jpg';
import photoUrl from '../assets/apply-worker.jpg';

const SECTIONS = [['descr', 'Mô tả công việc'], ['req', 'Yêu cầu'], ['ben', 'Quyền lợi']] as const;

/**
 * Trang tuyển dụng của một JD: ảnh bìa, nội dung JD và chỗ đặt form. Dùng cho cả trang ứng viên và phần xem trước của TA,
 * nên bố cục theo độ rộng của khung chứa (@container), không theo màn hình.
 */
export const JdLanding: React.FC<{ page: JdContent; form: React.ReactNode; onApply?: () => void; preview?: boolean }> = ({ page, form, onApply, preview }) => {
  const Title = preview ? 'p' : 'h1';
  const Head = preview ? 'p' : 'h2';
  const applyBtn = 'inline-flex min-h-12 items-center justify-center rounded-xl px-6 text-[15px] font-bold transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-polo';
  return (
    <div className="@container bg-white text-ink">
      <header className="relative overflow-hidden bg-brand">
        <img src={page.cover || coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div aria-hidden="true" className="absolute inset-0 bg-brand-dark/75" />
        <div className="relative mx-auto max-w-[1120px] px-5 pb-10 pt-5 @3xl:px-10 @3xl:pb-16 @3xl:pt-8">
          <div className="flex items-center gap-3">
            <img src={markUrl} alt="" className="h-10 w-auto brightness-0 invert" />
            <span className="text-base font-extrabold tracking-[0.04em] text-white">THE SUPRA</span>
          </div>
          <Title className="mt-14 max-w-[720px] break-words text-3xl font-extrabold leading-tight tracking-tight text-white @3xl:mt-20 @3xl:text-5xl">{page.title || 'Tiêu đề trang'}</Title>
          {(page.place || page.pay) && (
            <ul className="mt-4 flex flex-col gap-2 text-base font-medium text-white @3xl:flex-row @3xl:gap-6">
              {page.place && <li className="flex items-start gap-2"><MapPin className="mt-1 h-4 w-4 shrink-0 text-polo" aria-hidden />{page.place}</li>}
              {page.pay && <li className="flex items-start gap-2"><Wallet className="mt-1 h-4 w-4 shrink-0 text-polo" aria-hidden />{page.pay}</li>}
            </ul>
          )}
          {onApply && <button type="button" onClick={onApply} className={`${applyBtn} mt-7 bg-white text-brand hover:bg-tint`}>Ứng tuyển ngay</button>}
        </div>
      </header>
      <div className="mx-auto grid max-w-[1120px] gap-10 px-5 py-9 @3xl:grid-cols-[minmax(0,1fr)_420px] @3xl:gap-14 @3xl:px-10 @3xl:py-14">
        <main className="min-w-0">
          {SECTIONS.map(([key, title]) => {
            const lines = jdLines(page[key]);
            return lines.length ? (
              <section key={key} className="mb-8">
                <Head className="text-xl font-extrabold tracking-tight text-brand">{title}</Head>
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed marker:text-steel">
                  {lines.map((l, i) => <li key={i} className="break-words">{l}</li>)}
                </ul>
              </section>
            ) : null;
          })}
          <img src={page.photo || photoUrl} alt="Nơi làm việc tại THE SUPRA" loading="lazy" className="max-h-80 w-full rounded-2xl object-cover" />
        </main>
        <div className="min-w-0">{form}</div>
      </div>
    </div>
  );
};
