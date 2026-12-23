// Thông tin CTV giới thiệu, hiện ngay trong hồ sơ ứng viên nguồn Freelancer (map từ tab CTV).
import React, { useEffect, useState } from 'react';
import { Handshake } from 'lucide-react';
import { ctvService } from '../services/ctvService.ts';
import { maskAccount, type Ctv } from '../../../shared/ctv.ts';

export const CandidateCtvCard: React.FC<{ recordId: number }> = ({ recordId }) => {
  const [state, setState] = useState<{ loading: boolean; ctv: Ctv | null; linked: boolean; error: string }>({ loading: true, ctv: null, linked: false, error: '' });
  useEffect(() => {
    let live = true;
    Promise.all([ctvService.linkOf(recordId), ctvService.list()])
      .then(([id, list]) => { if (live) setState({ loading: false, linked: id != null, ctv: list.find((c) => c.id === id) ?? null, error: '' }); })
      .catch((e: Error) => { if (live) setState({ loading: false, linked: false, ctv: null, error: e.message }); });
    return () => { live = false; };
  }, [recordId]);

  const c = state.ctv;
  const items: [string, string][] = c ? [['SĐT', c.phone], ['TA phụ trách', c.pic], ['Vùng', c.region], ['Ngân hàng', c.bank_name], ['Số tài khoản', maskAccount(c.bank_account)], ['Mã số thuế', c.tax_code]] : [];
  return (
    <section className="mb-4 border border-slate-200 rounded-lg p-3 text-xs">
      <h4 className="flex items-center gap-1.5 font-semibold text-slate-800"><Handshake className="w-4 h-4 text-slate-500" /> CTV giới thiệu{c && <span className="font-bold" data-no-i18n>: {c.name}</span>}</h4>
      {state.loading ? <p className="mt-1 text-slate-500">Đang tải...</p>
        : state.error ? <p className="mt-1 text-red-700">{state.error}</p>
          : !c ? <p className="mt-1 text-amber-700">{state.linked ? 'Hồ sơ gán cho CTV của TA khác.' : 'Chưa gán CTV. Gán ở tab CTV, mục Ứng viên của CTV.'}</p>
            : (
              <dl className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5">
                {items.map(([k, v]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="text-slate-800" data-no-i18n>{v || '-'}</dd></div>)}
              </dl>
            )}
    </section>
  );
};
