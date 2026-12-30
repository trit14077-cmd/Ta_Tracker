// Các file đã tải lên của một loại giấy tờ: mỗi loại có thể có nhiều file.
import React, { useCallback, useEffect, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { candidateService, type CandidateRecord, type DocFile } from '../services/candidateService.ts';
import { confirmDialog } from './overlay.tsx';
import { LINK_BTN, LINK_DANGER } from './ui.tsx';

/** Danh sách file giấy tờ của hồ sơ. undefined = chưa tải xong, không có quyền, hoặc máy chủ chưa hỗ trợ: khi đó chỉ biết file ở cột. */
export function useDocFiles(candidateId: number | undefined): [DocFile[] | undefined, () => void] {
  const [files, setFiles] = useState<DocFile[]>();
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    if (!candidateId) { setFiles(undefined); return; }
    candidateService.listDocs(candidateId).then((l) => { if (live) setFiles(l); }, () => { if (live) setFiles(undefined); });
    return () => { live = false; };
  }, [candidateId, turn]);
  return [files, useCallback(() => setTurn((n) => n + 1), [])];
}

/** stored = giá trị cột của hồ sơ ("<drive id>|<tên>"), dùng khi chưa có danh sách. */
export const StoredDocs: React.FC<{
  candidateId: number; kind: string; stored: string; files: DocFile[] | undefined;
  onError?: (message: string) => void;
  /** Có thì hiện nút Xóa. */
  onDeleted?: (record: CandidateRecord) => void;
}> = ({ candidateId, kind, stored, files, onError, onDeleted }) => {
  const [busy, setBusy] = useState(false);
  const mine = files?.filter((f) => f.kind === kind) ?? [];
  const list: DocFile[] = mine.length || !stored.includes('|') ? mine : [{ id: null, kind, file_name: stored.slice(stored.indexOf('|') + 1) }];
  const fail = (e: unknown, text: string) => onError?.(e instanceof Error ? e.message : text);
  const remove = async (f: DocFile) => {
    if (!(await confirmDialog(`Xóa file "${f.file_name}"?`))) return;
    setBusy(true);
    try {
      onDeleted?.(await candidateService.deleteDoc(candidateId, kind, f.id));
    } catch (e) {
      fail(e, 'Không xóa được file.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <ul className="space-y-1">
      {list.map((f) => (
        <li key={f.id ?? 'cot'} className="flex flex-wrap items-center gap-x-2 text-slate-800">
          <button type="button" title="Tải xuống" className={`${LINK_BTN} inline-flex items-center gap-1 text-left break-all`}
            onClick={() => (f.id ? candidateService.downloadAttachment(candidateId, f.id, f.file_name) : candidateService.downloadDoc(candidateId, kind, f.file_name)).catch((e) => fail(e, 'Không tải được file.'))}>
            <Download className="h-3 w-3 shrink-0" />
            <span data-no-i18n>{f.file_name}</span>
          </button>
          {onDeleted && (
            <button type="button" disabled={busy} className={`${LINK_DANGER} inline-flex items-center gap-1`} onClick={() => void remove(f)}>
              <Trash2 className="h-3 w-3" /> Xóa
            </button>
          )}
        </li>
      ))}
    </ul>
  );
};
