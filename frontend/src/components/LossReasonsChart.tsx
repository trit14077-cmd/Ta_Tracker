// Task 20: biểu đồ "Vì sao mất ứng viên" ở tab Báo cáo. Thanh ngang, mỗi lý do một thanh (nhiều nhất trước,
// "(Chưa ghi lý do)" cuối, màu xám), màu theo 3 nhóm, mỗi thanh chia 3 đoạn vòng 1 / vòng 2 / nhận việc.
// Bấm một lý do => danh sách hồ sơ thuộc lý do đó (xem ghi chú). Dùng chung bộ lọc của Báo cáo.
import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { reportService, type LossReasonRecord, type ReportFilters } from '../services/reportService.ts';
import { buildLossSummary, type LossGroup, type LossReasonRow } from './lossReasonsCalc.ts';
import type { ReasonRound } from '../../../shared/reasonRules.ts';

const GROUP_COLOR: Record<LossGroup, string> = {
  company: '#00447C',
  candidate: '#D98A3D',
  contact: '#5E9C8F',
  other: '#64707F',
};
const STAGE_OPACITY: Record<ReasonRound, number> = { r1: 1, r2: 0.68, ob: 0.4 };
const STAGE_LABEL: Record<ReasonRound, string> = { r1: 'Vòng 1', r2: 'Vòng 2', ob: 'Nhận việc' };
const STAGES: ReasonRound[] = ['r1', 'r2', 'ob'];

const nf = new Intl.NumberFormat('vi-VN');
const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);
const fmtDate = (d: string) => (d ? d.split('-').reverse().join('/') : '');

interface Props {
  from: string;
  to: string;
  filters: ReportFilters;
  reloadKey: number;
  cardClass: string;
}

export const LossReasonsChart: React.FC<Props> = ({ from, to, filters, reloadKey, cardClass }) => {
  const [rows, setRows] = useState<LossReasonRow[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [detail, setDetail] = useState<LossReasonRecord[] | null>(null);
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    if (!from || !to) return;
    let alive = true;
    reportService
      .getLossReasons(from, to, filters)
      .then((r) => { if (alive) { setRows(r); setError(''); } })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được lý do mất ứng viên.'); });
    return () => { alive = false; };
  }, [from, to, filters, reloadKey]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setDetail(null);
    setDetailError('');
    reportService
      .getLossReasonRows(from, to, filters, open)
      .then((r) => { if (alive) setDetail(r); })
      .catch((e) => { if (alive) setDetailError(e instanceof Error ? e.message : 'Không tải được danh sách hồ sơ.'); });
    return () => { alive = false; };
  }, [open, from, to, filters]);

  const summary = useMemo(() => buildLossSummary(rows ?? []), [rows]);
  const max = summary.bars.reduce((m, b) => Math.max(m, b.total), 0) || 1;

  return (
    <div className={`${cardClass} p-5`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-1">
        <h3 className="font-bold text-[15px]">Vì sao mất ứng viên</h3>
        <span className="text-xs text-slate-500">Ứng viên bị loại hoặc không đi tiếp trong kỳ, theo ngày của từng bước. KIV và Pending không tính.</span>
      </div>

      {error && <div className="text-sm text-red-600 py-2">{error}</div>}
      {!error && rows === null && <div className="text-sm text-slate-500 py-6 text-center">Đang tải…</div>}
      {!error && rows !== null && summary.total === 0 && (
        <div className="text-sm text-slate-500 py-6 text-center">Không có ứng viên nào bị mất trong kỳ này.</div>
      )}

      {!error && summary.total > 0 && (
        <>
          {/* tỷ lệ theo nhóm */}
          <div className="flex flex-wrap gap-2 my-3">
            <div className="rounded-xl border border-slate-200 px-3 py-2 min-w-[110px]">
              <div className="text-[11px] text-slate-500">Tổng mất</div>
              <div className="text-lg font-extrabold text-slate-900">{nf.format(summary.total)}</div>
            </div>
            {summary.groups.map((g) => (
              <div key={g.group} className="rounded-xl border border-slate-200 px-3 py-2 min-w-[130px]">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <i className="w-2 h-2 rounded-full inline-block" style={{ background: GROUP_COLOR[g.group] }} />
                  {g.label}
                </div>
                <div className="text-lg font-extrabold text-slate-900">
                  {pct(g.share)} <span className="text-xs font-semibold text-slate-500">{nf.format(g.n)}</span>
                </div>
              </div>
            ))}
          </div>

          {/* chú thích đoạn theo bước */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-slate-600 mb-2">
            {STAGES.map((s) => (
              <span key={s} className="flex items-center gap-1.5">
                <i className="w-3 h-2 rounded-sm inline-block bg-slate-600" style={{ opacity: STAGE_OPACITY[s] }} />
                {STAGE_LABEL[s]}
              </span>
            ))}
            <span className="text-slate-500">Bấm vào một lý do để xem hồ sơ.</span>
          </div>

          <div className="space-y-1.5">
            {summary.bars.map((b) => (
              <button
                key={b.reason}
                type="button"
                onClick={() => setOpen(b.reason)}
                className="w-full grid grid-cols-[minmax(120px,220px)_1fr_48px] items-center gap-3 text-left rounded-lg px-1.5 py-1 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <span className="text-[12.5px] text-slate-800 truncate" title={b.reason}>{b.reason}</span>
                <span className="h-4 rounded bg-slate-100 overflow-hidden flex" style={{ width: `${Math.max(2, (b.total / max) * 100)}%` }}>
                  {STAGES.filter((s) => b.byStage[s] > 0).map((s) => (
                    <span
                      key={s}
                      title={`${STAGE_LABEL[s]}: ${nf.format(b.byStage[s])}`}
                      className="h-full"
                      style={{ width: `${(b.byStage[s] / b.total) * 100}%`, background: GROUP_COLOR[b.group], opacity: STAGE_OPACITY[s] }}
                    />
                  ))}
                </span>
                <b className="text-[12.5px] text-slate-900 text-right">{nf.format(b.total)}</b>
              </button>
            ))}
          </div>
        </>
      )}

      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setOpen(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={open}
            className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-5 py-3 border-b border-slate-200">
              <h4 className="font-bold text-[15px] flex-1 truncate">{open}</h4>
              {detail && <span className="text-xs text-slate-500">{nf.format(detail.length)} hồ sơ{detail.length >= 300 ? ' (tối đa 300)' : ''}</span>}
              <button type="button" onClick={() => setOpen(null)} className="p-1.5 rounded-lg hover:bg-slate-100" aria-label="Đóng">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-auto p-3">
              {detailError && <div className="text-sm text-red-600 p-2">{detailError}</div>}
              {!detailError && detail === null && <div className="text-sm text-slate-500 p-4 text-center">Đang tải…</div>}
              {detail && detail.length === 0 && <div className="text-sm text-slate-500 p-4 text-center">Không có hồ sơ nào.</div>}
              {detail && detail.length > 0 && (
                <table className="w-full text-[12.5px]">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-200">
                      <th className="py-1.5 px-2 font-semibold">Mã</th>
                      <th className="py-1.5 px-2 font-semibold">Họ tên</th>
                      <th className="py-1.5 px-2 font-semibold">PIC</th>
                      <th className="py-1.5 px-2 font-semibold">Kho</th>
                      <th className="py-1.5 px-2 font-semibold">Bước</th>
                      <th className="py-1.5 px-2 font-semibold">Ngày</th>
                      <th className="py-1.5 px-2 font-semibold">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.map((r) => (
                      <tr key={`${r.id}-${r.stage}`} className="border-b border-slate-100 align-top">
                        <td className="py-1.5 px-2 whitespace-nowrap font-medium">{r.code}</td>
                        <td className="py-1.5 px-2">{r.name}</td>
                        <td className="py-1.5 px-2 whitespace-nowrap">{r.pic}</td>
                        <td className="py-1.5 px-2">{r.site}</td>
                        <td className="py-1.5 px-2 whitespace-nowrap">{STAGE_LABEL[r.stage]} · {r.status}</td>
                        <td className="py-1.5 px-2 whitespace-nowrap">{fmtDate(r.date)}</td>
                        <td className="py-1.5 px-2 text-slate-600">{r.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
