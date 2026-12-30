import React from 'react';
import { MapPin, Wallet } from 'lucide-react';
import { jdLines, type JdContent } from '../../../shared/jdPage.ts';
import markUrl from '../assets/supra-mark.png';
import coverUrl from '../assets/apply-hero.jpg';
import photoUrl from '../assets/apply-worker.jpg';
import patternUrl from '../assets/apply-pattern.jpg';

const SECTIONS = [['descr', 'Mô tả công việc'], ['req', 'Yêu cầu']] as const;

/** Dòng dạng "Nhãn: nội dung" (nhãn ngắn) thì tách ra để nội dung nổi hơn nhãn. */
function splitLabel(line: string): [string, string] {
  const m = /^([^:]{2,32}):\s+(.+)$/.exec(line);
  return m ? [m[1], m[2]] : ['', line];
}

/**
 * Trang tuyển dụng của một JD: ảnh bìa, nội dung JD và chỗ đặt form. Dùng cho cả trang ứng viên và phần xem trước của TA,
 * nên bố cục theo độ rộng của khung chứa (@container), không theo màn hình.
 * Khung rộng: form nằm cột phải, gối lên ảnh bìa; dải Quyền lợi trải hết chiều ngang. Khung hẹp: xếp dọc, form ở cuối.
 */
export const JdLanding: React.FC<{ page: JdContent; form: React.ReactNode; onApply?: () => void; preview?: boolean }> = ({ page, form, onApply, preview }) => {
  const Title = preview ? 'p' : 'h1';
  const Head = preview ? 'p' : 'h2';
  const headCls = 'text-[28px] font-extrabold leading-tight tracking-tight @3xl:text-4xl';
  const title = page.title || 'Tiêu đề trang';
  const titleSize = title.length > 60 ? 'text-3xl @3xl:text-4xl @5xl:text-5xl' : 'text-4xl @3xl:text-5xl @5xl:text-7xl';
  const benefits = jdLines(page.ben);
  return (
    <div className="@container bg-white text-ink">
      <header className="relative overflow-hidden bg-brand-dark">
        <div className="relative mx-auto max-w-[1240px] px-5 pt-5 @3xl:px-10 @3xl:pt-8">
          <div className="relative z-10 flex items-center gap-3">
            <img src={markUrl} alt="" className="h-10 w-auto brightness-0 invert" />
            <span className="text-base font-extrabold tracking-[0.04em] text-white">THE SUPRA</span>
          </div>
          <div className="relative z-10 pb-9 pt-12 @3xl:flex @3xl:min-h-[460px] @3xl:w-[56%] @3xl:flex-col @3xl:justify-center @3xl:pb-20 @3xl:pt-10">
            <Title className={`text-balance break-words font-extrabold leading-[1.12] tracking-tight text-white ${titleSize}`}>{title}</Title>
            {(page.place || page.pay) && (
              <ul className="mt-6 flex flex-col gap-2.5 text-base font-medium text-white @3xl:text-lg">
                {page.place && <li className="flex items-start gap-2.5"><MapPin className="mt-1 h-5 w-5 shrink-0 text-polo" aria-hidden /><span className="min-w-0 break-words">{page.place}</span></li>}
                {page.pay && <li className="flex items-start gap-2.5"><Wallet className="mt-1 h-5 w-5 shrink-0 text-polo" aria-hidden /><span className="min-w-0 break-words">{page.pay}</span></li>}
              </ul>
            )}
            {onApply && <button type="button" onClick={onApply} className="mt-8 inline-flex min-h-13 items-center justify-center self-start rounded-xl bg-white px-8 text-base font-bold text-brand transition-colors hover:bg-tint focus:outline-none focus-visible:ring-4 focus-visible:ring-polo">Ứng tuyển ngay</button>}
          </div>
        </div>
        <img src={page.cover || coverUrl} alt="" className="h-56 w-full object-cover [clip-path:polygon(0_18%,100%_0,100%_100%,0_100%)] @3xl:absolute @3xl:inset-y-0 @3xl:right-0 @3xl:h-full @3xl:w-[46%] @3xl:[clip-path:polygon(24%_0,100%_0,100%_100%,0_100%)]" />
      </header>

      <div className="grid @3xl:grid-cols-[minmax(2.5rem,1fr)_minmax(0,720px)_minmax(0,440px)_minmax(2.5rem,1fr)]">
        <main className="min-w-0 space-y-12 px-5 py-11 @3xl:col-start-2 @3xl:row-start-1 @3xl:space-y-16 @3xl:px-0 @3xl:py-16 @3xl:pr-14">
          {SECTIONS.map(([key, name]) => {
            const lines = jdLines(page[key]);
            return lines.length ? (
              <section key={key}>
                <Head className={`${headCls} text-brand`}>{name}</Head>
                <ul className="mt-5 divide-y divide-line border-t border-line text-base leading-relaxed @3xl:text-[17px]">
                  {lines.map((l, i) => (
                    <li key={i} className="flex gap-4 py-3.5">
                      <span aria-hidden="true" className="mt-[0.4em] h-[0.9em] w-1.5 shrink-0 -skew-x-[16deg] bg-steel" />
                      <span className="min-w-0 break-words">{l}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null;
          })}
        </main>

        <section className="relative overflow-hidden bg-brand-dark text-white @3xl:col-span-full @3xl:row-start-2">
          {benefits.length > 0 && <img src={patternUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-15 mix-blend-screen" />}
          <img src={page.photo || photoUrl} alt="Nơi làm việc tại THE SUPRA" loading="lazy" className={`${page.photo ? '' : 'object-[74%_50%]'} ${benefits.length
            ? 'relative h-60 w-full object-cover [clip-path:polygon(0_0,100%_0,100%_82%,0_100%)] @3xl:absolute @3xl:inset-y-0 @3xl:left-0 @3xl:h-full @3xl:w-[42%] @3xl:[clip-path:polygon(0_0,100%_0,78%_100%,0_100%)]'
            : 'relative h-60 w-full object-cover @3xl:h-[420px]'}`} />
          {benefits.length > 0 && (
            <div className="relative mx-auto max-w-[1240px] px-5 pb-12 pt-8 @3xl:flex @3xl:min-h-[480px] @3xl:flex-col @3xl:justify-center @3xl:px-10 @3xl:py-16 @3xl:pl-[46%]">
              <Head className={headCls}>Quyền lợi</Head>
              <ul className="mt-6 grid gap-x-10 @5xl:grid-cols-2">
                {benefits.map((l, i) => {
                  const [name, text] = splitLabel(l);
                  return (
                    <li key={i} className="min-w-0 break-words border-t border-white/20 py-3.5 text-[17px] font-semibold leading-snug">
                      {name && <span className="mb-0.5 block text-sm font-medium text-polo">{name}<span className="sr-only">: </span></span>}
                      <span className="block first-letter:uppercase">{text}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>

        {/* Chỉ ghim form khi màn hình đủ cao để thấy cả nút gửi. */}
        <div className="relative z-10 min-w-0 bg-ice px-5 py-10 @3xl:col-start-3 @3xl:row-start-1 @3xl:-mt-20 @3xl:bg-transparent @3xl:px-0 @3xl:pb-16 @3xl:pt-0">
          <div className="[@media(min-height:860px)]:@3xl:sticky [@media(min-height:860px)]:@3xl:top-6">{form}</div>
        </div>
      </div>
    </div>
  );
};
