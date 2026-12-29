// Tên người giới thiệu trong màn xem hồ sơ (Sub_Source = Referrals).
import React, { useEffect, useState } from 'react';
import { referrerService } from '../services/referrerService.ts';

export const ReferrerCard: React.FC<{ recordId: number }> = ({ recordId }) => {
  const [text, setText] = useState('Đang tải...');
  const [found, setFound] = useState(false);
  useEffect(() => {
    let alive = true;
    referrerService.get(recordId).then(
      (n) => { if (alive) { setFound(!!n); setText(n || 'Chưa nhập người giới thiệu'); } },
      (e: Error) => { if (alive) { setFound(false); setText(e.message); } },
    );
    return () => { alive = false; };
  }, [recordId]);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs">
      <span className="font-semibold text-slate-700">Người giới thiệu</span>
      <span className="text-slate-800" data-no-i18n={found || undefined}>{text}</span>
    </div>
  );
};
