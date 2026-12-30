// Chuyển từ OLD/src/components/AuditLogView.tsx (M6-5). Giữ giao diện; dữ liệu qua RPC list_audit (0019).
import { useHeroKpis } from './PageHero.tsx';
import React, { useState, useEffect, useCallback } from 'react';
import { History, Search } from 'lucide-react';
import { FIELD_BY_KEY } from '../../../shared/fieldCatalog.ts';
import { auditService as dataService, type AuditLogItem } from '../services/auditService.ts';
import { FIELD_SM, CARD, H, Pagination, LoadingRows } from './ui.tsx';

export const AuditLogView: React.FC = () => {
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);

  const [candidateCode, setCandidateCode] = useState<string>('');
  const [actor, setActor] = useState<string>('');
  const [actionFilter, setActionFilter] = useState<string>('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await dataService.listAuditLogs({
        page,
        pageSize: 50,
        candidate_code: candidateCode.trim(),
        actor: actor.trim(),
        action: actionFilter,
      });
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } finally {
      setLoading(false);
    }
  }, [page, candidateCode, actor, actionFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  // Giao diện mới: tổng bản ghi lên đầu trang.
  useHeroKpis([{ label: 'Tổng bản ghi', value: total }]);

  return (
    <div className="space-y-4">
      <div className={`${CARD} p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className={`${H.card} flex items-center gap-2`}>
              <History className="w-5 h-5 text-blue-600" />
              <span>Nhật ký Hệ thống (Append-only Audit Log)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Lưu vết bất biến mọi thao tác tạo mới, chỉnh sửa trường, lưu trữ và nhập Excel (Ai, Lúc nào, Trường nào, Giá trị cũ → Giá trị mới).
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono-tabular">
            Tổng bản ghi: <strong>{total}</strong>
          </span>
        </div>

        <div data-tour="audit-filters" className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={candidateCode}
              onChange={(e) => {
                setCandidateCode(e.target.value);
                setPage(1);
              }}
              placeholder="Lọc theo Mã ứng viên..."
              className={`${FIELD_SM} w-full !h-9 pl-8 pr-3`}
            />
          </div>

          <input
            type="text"
            value={actor}
            onChange={(e) => {
              setActor(e.target.value);
              setPage(1);
            }}
            placeholder="Lọc theo tài khoản thực hiện..."
            className={`${FIELD_SM} w-full`}
          />

          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className={`${FIELD_SM} w-full`}
          >
            <option value="">Tất cả loại thao tác</option>
            <option value="CREATE">CREATE (Tạo mới)</option>
            <option value="UPDATE">UPDATE (Cập nhật trường)</option>
            <option value="STAGE_MOVE">STAGE_MOVE (Chuyển vòng Kanban)</option>
            <option value="DELETE">DELETE (Xóa hẳn hồ sơ)</option>
            <option value="ARCHIVE">ARCHIVE (Lưu trữ / Khôi phục)</option>
            <option value="IMPORT">IMPORT (Nhập Excel)</option>
            <option value="IMPORT_ROLLBACK">IMPORT_ROLLBACK (Hoàn tác lô nhập)</option>
            <option value="DROPDOWN">DROPDOWN (Danh mục)</option>
            <option value="USER">USER (Tài khoản)</option>
            <option value="REHIRE">REHIRE (Không tuyển lại)</option>
          </select>
        </div>
      </div>

      <div data-tour="audit-table" className={`${CARD} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="tbl w-full">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
                <th className="py-2.5 px-3 w-44">Thời gian (UTC)</th>
                <th className="py-2.5 px-3 w-36">Người thực hiện</th>
                <th className="py-2.5 px-3 w-28">Hành động</th>
                <th className="py-2.5 px-3 w-36">Mã ứng viên</th>
                <th className="py-2.5 px-3 w-44">Trường thông tin</th>
                <th className="py-2.5 px-3">Giá trị cũ</th>
                <th className="py-2.5 px-3">Giá trị mới</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <LoadingRows cols={7} rows={8} />
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Chưa có bản ghi nhật ký nào.
                  </td>
                </tr>
              ) : (
                items.map((log) => {
                  const fieldDef = FIELD_BY_KEY[log.field_key];
                  return (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono-tabular text-slate-500">
                        {log.created_at.replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900">
                        {log.actor_username}{' '}
                        <span className="text-slate-500">({log.actor_role})</span>
                      </td>
                      <td className="py-2 px-3 font-mono-tabular font-semibold text-blue-700">
                        {log.action}
                      </td>
                      <td className="py-2 px-3 font-mono-tabular font-semibold text-slate-900">
                        {log.candidate_code || '—'}
                      </td>
                      <td className="py-2 px-3 text-slate-700">
                        {fieldDef ? `${fieldDef.label} (${log.field_key})` : log.field_key || '—'}
                      </td>
                      <td className="py-2 px-3 text-rose-700 font-mono-tabular">
                        {log.old_value || <span className="text-slate-300">—</span>}
                      </td>
                      <td className="py-2 px-3 text-emerald-800 font-mono-tabular">
                        {log.new_value || <span className="text-slate-300">—</span>}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination className="border-t border-line" page={page} totalPages={totalPages} onPage={setPage} total={total} pageSize={50} loading={loading} />
      </div>
    </div>
  );
};
