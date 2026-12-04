// Lịch sử mở hồ sơ (migration 0071). Mọi người mở hồ sơ đều được ghi nhận (ghi im lặng, lỗi bỏ qua).
// Chỉ admin thấy khối lịch sử: tổng lượt và các lượt gần nhất.
import React, { useEffect, useState } from 'react';
import { candidateService } from '../services/candidateService.ts';

type Views = { total: number; last: { name: string; viewed_at: string }[] };

export const RecordViewsPanel: React.FC<{ recordId: number; isAdmin: boolean }> = ({ recordId, isAdmin }) => {
  const [views, setViews] = useState<Views | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void candidateService.logRecordView(recordId);
    if (!isAdmin) return;
    let alive = true;
    setViews(null);
    setFailed(false);
    candidateService
      .getRecordViews(recordId)
      .then((v) => { if (alive) setViews(v); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [recordId, isAdmin]);

  if (!isAdmin) return null;

  return (
    <div className="mx-5 mt-4 rounded-xl border border-[#E6EAF1] bg-white px-4 py-3">
      <div className="text-xs font-bold uppercase tracking-wide text-slate-700 mb-2">Lịch sử mở hồ sơ</div>
      {failed ? (
        <p className="text-xs text-red-700">Không tải được lịch sử mở hồ sơ.</p>
      ) : !views ? (
        <p className="text-xs text-slate-500">Đang tải...</p>
      ) : (
        <>
          <p className="text-xs text-slate-600 mb-1.5">
            Tổng số lượt mở: <b className="text-[#0F1A3D] tabular-nums" data-no-i18n>{views.total}</b>
          </p>
          {views.last.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có lượt mở nào được ghi.</p>
          ) : (
            <ul className="space-y-1">
              {views.last.map((v, i) => (
                <li key={i} className="text-xs text-slate-700" data-no-i18n>
                  {v.name} · {new Date(v.viewed_at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
};
