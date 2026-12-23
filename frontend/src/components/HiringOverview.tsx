// Chế độ "Tổng quát" của tab Hiring Operation: thẻ nhóm vị trí → các vị trí trong nhóm → từng site.
// Bấm một site thì mở JD chi tiết ở chế độ Tra cứu (HiringOperationView xử lý).
import React, { useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { groupByFamily, shortMoney, siteLabel, type HoRow } from '../../../shared/hiringOperation.ts';

const Title: React.FC<{ vi: string; en: string; className?: string }> = ({ vi, en, className = '' }) => (
  <span className={className} data-no-i18n>
    <span className="font-semibold text-slate-900">{vi}</span>
    {en && <span className="font-normal text-slate-500"> / {en}</span>}
  </span>
);

export const HiringOverview: React.FC<{ list: HoRow[]; onOpen: (r: HoRow) => void }> = ({ list, onOpen }) => {
  const [famId, setFamId] = useState<string | null>(null);
  const groups = useMemo(() => groupByFamily(list), [list]);
  const fam = groups.find((g) => g.id === famId) ?? null;

  if (!list.length) {
    return <div className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm p-6 text-center text-xs text-slate-600">Không có vị trí nào khớp bộ lọc.</div>;
  }

  if (!fam) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {groups.map((g) => (
          <button key={g.id} type="button" onClick={() => setFamId(g.id)}
            className="text-left bg-white border border-[#E6EAF1] rounded-xl shadow-sm p-4 hover:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-300">
            <span className="flex items-start justify-between gap-2">
              <Title vi={g.vi} en={g.en} className="text-sm" />
              <ChevronRight className="w-4 h-4 shrink-0 text-slate-400" />
            </span>
            <span className="mt-1 block text-xs text-slate-600">{`${g.positions.length} vị trí, ${g.sites} site`}</span>
            <span className="mt-2 block text-xs text-slate-500 line-clamp-2" data-no-i18n>{g.positions.map((p) => p.position).join(', ')}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setFamId(null)} className="inline-flex items-center gap-1.5 text-xs text-blue-700 hover:underline">
          <ArrowLeft className="w-4 h-4" /> Tất cả nhóm
        </button>
        <Title vi={fam.vi} en={fam.en} className="text-sm" />
      </div>
      {fam.positions.map((p) => (
        <section key={p.position} className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm overflow-hidden">
          <h3 className="px-4 py-2.5 text-[13px] flex flex-wrap items-baseline justify-between gap-2 bg-slate-50">
            <Title vi={p.position} en={p.en} />
            {p.ranks.length > 0 && <span className="text-xs text-slate-500">{`Rank ${p.ranks.join(', ')}`}</span>}
          </h3>
          <ul>
            {p.rows.map((r) => (
              <li key={r.id} className="border-t border-slate-100">
                <button type="button" onClick={() => onOpen(r)}
                  className="w-full px-4 py-2 text-left text-xs grid grid-cols-[1fr_auto] sm:grid-cols-[1.2fr_1fr_1fr_auto] gap-x-3 items-center hover:bg-slate-50" data-no-i18n>
                  <span className="font-medium text-slate-800">{siteLabel(r)}</span>
                  <span className="max-sm:hidden text-slate-500">{r.dept}</span>
                  <span className="max-sm:hidden text-slate-600 tabular-nums">{shortMoney(r.salary || r.peer_salary)}</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};
