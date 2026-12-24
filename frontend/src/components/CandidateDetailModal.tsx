import React, { useState } from 'react';
import { missingEmpId, valueLabel, wdVisible } from '../../../shared/formRules.ts';
import { X, Edit3, FileText, Download, Mail, ClipboardList } from 'lucide-react';
import { FIELD_CATALOG, byFormOrder, PART_TITLES, SECTIONS, isFieldApplicable } from '../../../shared/fieldCatalog.ts';
import { StageBadge } from './StageBadge.tsx';
import { dupText } from '../../../shared/dup.ts';
import { formatVndDisplay, parseDisplayDateToIso } from '../../../shared/validation.ts';
import { probationEnd } from '../../../shared/cnbTemplate.ts';
import { candidateService, type CandidateRecord } from '../services/candidateService.ts';
import type { UserProfile } from '../services/authService.ts';
import { RehirePanel } from './RehirePanel.tsx';
import { RecordViewsPanel } from './RecordViewsPanel.tsx';
import { CommentsPanel } from './CommentsPanel.tsx';
import { StatusChip } from './StatusChip.tsx';
import { CvBuilderModal } from './CvBuilderModal.tsx';
import { EmailComposerModal } from './EmailComposerModal.tsx';
import { CandidateBriefModal } from './CandidateBriefModal.tsx';
import { CandidateCtvCard } from './CandidateCtvCard.tsx';
import { HrInfoBanner } from './HrInfoBanner.tsx';
import { CandidateOpsPanel } from './CandidateOpsPanel.tsx';
import { WdChecklistButton } from './WdChecklistButton.tsx';
import { TranslationPanel } from './TranslationPanel.tsx';
import { requiredDocuments, visibleDocumentKeys } from '../../../shared/documentRules.ts';
import { boardPosition, BOARD_COLS, type BoardCol } from '../../../shared/pipelineRules.ts';

/** Tên ô đích khi chuyển bước (khớp tên các thẻ trên thanh KPI). */
const MOVE_LABEL: Partial<Record<BoardCol, string>> = { r1: 'R1 (Screening)', lusu: 'Đạt R1 (chưa hẹn R2)', r2: 'LU (đã hẹn R2)', ob: 'OB (Onboard)' };

const STATUS_KEYS = new Set(['r1_status', 'r2_status', 'ob_status', 'emp_status']);

interface Props {
  candidate: CandidateRecord;
  user: UserProfile;
  canEdit: boolean;
  busy?: boolean;
  error?: string;
  onEdit: () => void;
  onClose: () => void;
  /** Chuyển hồ sơ tiến lên một ô (thay cho kéo thả, dùng được trên điện thoại). Ném lỗi nếu thất bại. */
  onMove?: (target: BoardCol) => Promise<void>;
  extra?: React.ReactNode;
}

export const CandidateDetailModal: React.FC<Props> = ({
  candidate,
  user,
  canEdit,
  busy,
  error,
  onEdit,
  onClose,
  onMove,
  extra,
}) => {
  const archived = Boolean(candidate.is_archived);
  const pos = boardPosition(candidate as unknown as Record<string, unknown>);
  const curIdx = BOARD_COLS.findIndex((c) => c.key === pos.col);
  const moveOptions = BOARD_COLS.filter((c, i) => i > curIdx && MOVE_LABEL[c.key]);
  const canMove = Boolean(onMove) && canEdit && !archived && !pos.failedAt && moveOptions.length > 0;
  const [moveTarget, setMoveTarget] = useState<BoardCol | ''>('');
  const [moving, setMoving] = useState(false);
  const [moveMsg, setMoveMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const doMove = async () => {
    if (!onMove || !moveTarget) return;
    setMoving(true);
    setMoveMsg(null);
    try {
      await onMove(moveTarget);
      setMoveMsg({ ok: true, text: `Đã chuyển sang ${MOVE_LABEL[moveTarget]}. Mở hồ sơ (Sửa) để nhập ngày, giờ nếu cần.` });
      setMoveTarget('');
    } catch (e) {
      setMoveMsg({ ok: false, text: e instanceof Error ? e.message : 'Không chuyển được.' });
    } finally {
      setMoving(false);
    }
  };
  const [showCv, setShowCv] = useState(false);
  const [showMail, setShowMail] = useState(false);
  const [showBrief, setShowBrief] = useState(false);
  const needDocs = requiredDocuments(String(candidate.position || ''), String(candidate.rank || ''));
  const probEnd = probationEnd(parseDisplayDateToIso(String(candidate.ob_date ?? '')).iso, candidate.probation_period);
  const missingDocs = needDocs.filter((k) => !String(candidate[k] || ''));
  const shownDocs = visibleDocumentKeys(String(candidate.position || ''));

  const show = (key: string, type: string): React.ReactNode => {
    const v = String(candidate[key] ?? '');
    if (!v) return <span className="text-slate-300">—</span>;
    if (STATUS_KEYS.has(key)) return <StatusChip value={v} />;
    if (key === 'cv_link') {
      return (
        <a href={v} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline break-all">
          {v}
        </a>
      );
    }
    if (key === 'offer_status') return valueLabel(key, v);
    const fdef = FIELD_CATALOG.find((x) => x.key === key);
    if (fdef?.type === 'document') {
      if (!v.includes('|')) return <span className="text-slate-600">Đã nộp (dữ liệu cũ)</span>;
      const name = v.split('|')[1] || v;
      return (
        <button
          type="button"
          className="text-blue-700 underline text-left break-all inline-flex items-center gap-1"
          onClick={() => candidateService.downloadDoc(candidate.id, key, name).catch(() => undefined)}
        >
          <Download className="w-3 h-3 shrink-0" />
          <span>{name}</span>
        </button>
      );
    }
    if (key === 'cv_file') {
      const name = v.split('|')[1] || v;
      return (
        <button
          type="button"
          className="text-blue-700 underline text-left inline-flex items-center gap-1"
          onClick={() => candidateService.downloadCv(candidate.id, name).catch(() => undefined)}
        >
          <Download className="w-3 h-3 shrink-0" />
          <span>{name}</span>
        </button>
      );
    }
    if (type === 'money') return <span className="font-mono-tabular font-medium">{formatVndDisplay(v)} ₫</span>;
    if (type === 'percentage') return <span className="font-mono-tabular font-medium">{v}%</span>;
    if (type === 'date') return <span className="font-mono-tabular font-medium">{v}</span>;
    return v;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-2">
              <span>{String(candidate.full_name || '—')}</span>
              <span className="font-mono-tabular text-slate-500 font-semibold">
                ({String(candidate.candidate_code || '')})
              </span>
              {archived && (
                <span className="text-xs font-semibold text-amber-700 bg-amber-100 rounded px-1.5 py-0.5">
                  Đã lưu trữ
                </span>
              )}
            </div>
            <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
              <span>Chi tiết hồ sơ ứng viên</span>
              <span data-tour="detail-stage" className="inline-flex"><StageBadge candidate={candidate as unknown as Record<string, unknown>} /></span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCv(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50"
            >
              <FileText className="w-3.5 h-3.5" /> Tạo CV
            </button>
            <button
              type="button"
              onClick={() => setShowMail(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50"
            >
              <Mail className="w-3.5 h-3.5" /> Soạn email
            </button>
            <button
              type="button"
              onClick={() => setShowBrief(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50"
            >
              <ClipboardList className="w-3.5 h-3.5" /> Brief gửi HM
            </button>
            {canEdit && (
              <button
                type="button"
                data-tour="detail-edit"
                onClick={onEdit}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#10205E] rounded-md hover:bg-[#1B2F7A] disabled:opacity-50"
              >
                <Edit3 className="w-3.5 h-3.5" /> Sửa
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-700 rounded"
              title="Đóng (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        {canMove && (
          <div data-tour="detail-move" className="px-5 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">Chuyển bước:</span>
            <select
              value={moveTarget}
              onChange={(e) => setMoveTarget(e.target.value as BoardCol | '')}
              disabled={moving}
              className="h-9 px-2 border border-slate-300 rounded-md bg-white text-slate-800 min-w-0 flex-1 sm:flex-none sm:w-60"
            >
              <option value="">-- Chọn ô đích --</option>
              {moveOptions.map((c) => <option key={c.key} value={c.key}>{MOVE_LABEL[c.key]}</option>)}
            </select>
            <button
              type="button"
              onClick={doMove}
              disabled={!moveTarget || moving}
              className="h-9 px-3 font-semibold text-white bg-emerald-600 rounded-md hover:bg-emerald-700 disabled:opacity-40"
            >
              {moving ? 'Đang chuyển...' : 'Chuyển'}
            </button>
            {moveMsg && <span className={`w-full ${moveMsg.ok ? 'text-emerald-700' : 'text-red-700'}`}>{moveMsg.text}</span>}
          </div>
        )}

        {!archived && (
          <HrInfoBanner
            candidate={candidate as unknown as React.ComponentProps<typeof HrInfoBanner>['candidate']}
            canEdit={canEdit}
          />
        )}

        {error && <div className="px-5 py-2 text-xs text-red-700 bg-red-50 border-b border-red-200">{error}</div>}
        {!canEdit && (
          <div className="px-5 py-2 text-xs text-slate-500 bg-slate-50 border-b border-slate-200">
            Chế độ chỉ xem. Bạn không phải là PIC phụ trách hồ sơ này ({String(candidate.pic || '—')}).
          </div>
        )}

        <div className="overflow-y-auto p-5 space-y-5">
          {candidate.sub_source === 'Freelancer' && <CandidateCtvCard recordId={candidate.id} />}
          {extra}
          {candidate.dup && (
            <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
              {dupText(candidate.dup)}
            </p>
          )}
          {/* Lịch sử mở hồ sơ (0071): mọi người mở đều được ghi; chỉ admin thấy khối này */}
          <RecordViewsPanel recordId={Number(candidate.id)} isAdmin={user.role === 'admin'} />
          {/* Task 21: trạng thái / nút đề xuất không tuyển lại */}
          <RehirePanel
            recordId={Number(candidate.id)}
            title={[candidate.candidate_code, candidate.full_name].filter(Boolean).join(' · ')}
            canPropose={user.role === 'admin' || canEdit}
            isAdmin={user.role === 'admin'}
          />
          {/* Workday ở đầu trang để thấy ngay đang vướng đâu. Hiện từ lúc R2 = Passed; TA chủ hồ sơ sửa, Admin sửa khi cần gấp */}
          {wdVisible(candidate) && (
            <WdChecklistButton
              candidateId={Number(candidate.id)}
              title={String(candidate.full_name || '')}
              subtitle={[candidate.emp_id || candidate.candidate_code, candidate.position, candidate.site].filter(Boolean).join(' · ')}
              canEdit={canEdit && !archived && user.role !== 'admin'}
            />
          )}
          {SECTIONS.map((section) => (
            <section key={section.id}>
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide mb-2 pb-1 border-b border-slate-200">
                {section.title}
              </h3>
              <div className="space-y-3">
                {section.parts.map((part) => {
                  const fields = FIELD_CATALOG.filter(
                    (f) =>
                      f.sectionId === part &&
                      isFieldApplicable(f, candidate as unknown as Record<string, unknown>) &&
                      (f.type !== 'document' || shownDocs.includes(f.key))
                  ).sort(byFormOrder);
                  return (
                    <div key={part}>
                      {section.parts.length > 1 && <h4 className="mb-1.5 text-xs font-semibold text-blue-900">{PART_TITLES[part]}</h4>}
                      {part === 9 && missingDocs.length > 0 && (
                        <p className="mb-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
                          Thiếu giấy tờ bắt buộc:{' '}
                          {missingDocs.map((k) => FIELD_CATALOG.find((f) => f.key === k)?.label).join(', ')}
                        </p>
                      )}
                      {part === 8 && missingEmpId(candidate) && (
                        <p className="mb-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                          Đã Joined nhưng chưa có Emp_ID.
                        </p>
                      )}
                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                        {fields.map((f) => (
                          <div key={f.key} className={f.multiline ? 'sm:col-span-2' : ''}>
                            <dt className="text-xs text-slate-500">
                              <span className="font-mono-tabular mr-1">#{f.index}</span>
                              {f.label}
                            </dt>
                            <dd
                              className={`text-xs font-medium break-words ${f.multiline ? 'whitespace-pre-wrap' : ''} ${
                                candidate.dup && (f.key === 'full_name' || f.key === 'phone')
                                  ? 'text-red-700 font-bold'
                                  : 'text-slate-900'
                              }`}
                            >
                              {show(f.key, f.type)}
                              {f.key === 'probation_period' && probEnd && (
                                <span className="ml-1 font-normal text-slate-500">(<span>Hết thử việc</span>: <span data-no-i18n>{probEnd}</span>)</span>
                              )}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          {/* M6-1: phỏng vấn, checklist tuyển, công việc của hồ sơ (như hệ cũ) */}
          <CandidateOpsPanel candidate={candidate} user={user} canEdit={canEdit && !archived} />
          {/* M7-2: bản tiếng Anh của ô chữ tự do (như hệ cũ) */}
          <TranslationPanel candidateId={Number(candidate.id)} canEdit={canEdit} refreshKey={Number(candidate.row_version)} />
          <CommentsPanel candidateId={Number(candidate.id)} user={user} />
        </div>
      </div>
      {showCv && <CvBuilderModal candidate={candidate} onClose={() => setShowCv(false)} />}
      {showMail && <EmailComposerModal candidate={candidate} onClose={() => setShowMail(false)} />}
      {showBrief && <CandidateBriefModal candidate={candidate} onClose={() => setShowBrief(false)} />}
    </div>
  );
};
