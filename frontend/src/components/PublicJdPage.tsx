import React, { useEffect, useState } from 'react';
import { ApiError } from '../services/candidateService.ts';
import { applicationsService } from '../services/applicationsService.ts';
import type { JdContent } from '../../../shared/jdPage.ts';
import { PublicApplyForm } from './PublicApplyForm.tsx';

/** Trang ứng viên mở từ link ?apply=<mã TA>&jd=<mã trang>: đọc JD rồi nộp ngay. Tin đã đóng thì vẫn nộp được qua form chung. */
export const PublicJdPage: React.FC<{ code: string; jd: string }> = ({ code, jd }) => {
  const [page, setPage] = useState<JdContent | null>(null);
  const [state, setState] = useState<'loading' | 'closed' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let on = true;
    setState('loading');
    applicationsService.jdPage(code, jd).then(
      (p) => { if (on) { setPage(p); document.title = `${p.title} | THE SUPRA`; } },
      (e) => { if (on) setState(e instanceof ApiError && e.status === 404 ? 'closed' : 'error'); },
    );
    return () => { on = false; };
  }, [code, jd, attempt]);

  if (page) return <PublicApplyForm code={code} jd={page} />;
  if (state === 'closed') return (
    <>
      <p role="status" className="bg-amber-50 px-5 py-3 text-center text-sm font-semibold text-amber-900">Tin tuyển dụng này đã đóng. Bạn vẫn có thể để lại thông tin cho vị trí khác bên dưới.</p>
      <PublicApplyForm code={code} />
    </>
  );
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ice px-5 text-center text-ink" role="status">
      {state === 'loading' ? <p className="text-sm text-muted">Đang mở tin tuyển dụng...</p> : (
        <>
          <p className="text-base font-bold">Chưa mở được tin tuyển dụng</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="min-h-11 rounded-xl bg-brand px-6 text-sm font-bold text-white hover:bg-brand-hover">Thử lại</button>
        </>
      )}
    </div>
  );
};
