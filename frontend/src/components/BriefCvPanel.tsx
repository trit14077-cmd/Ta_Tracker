// Task 31: phần chọn CV trong khung brief. Chọn CV → đọc chữ trên trình duyệt → che thông tin cá nhân →
// TA xem trước, che thêm, xác nhận. Khi đủ điều kiện gửi, báo phần đã che lên khung brief (onReady);
// nút "Viết brief bằng Gemini" và số lượt nằm ở khung brief.
import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, FileText, Loader2, Upload } from 'lucide-react';
import {
  briefAiService, extractCvText, leftoverPersonal, maskSelection, maskSummary, redactCv,
  type KnownPersonal,
} from '../services/briefAiService.ts';

const btn = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40';

export const BriefCvPanel: React.FC<{
  recordId: number;
  /** Tên file CV trong hồ sơ (rỗng = chưa có CV). */
  cvFileName: string;
  known: KnownPersonal;
  /** Phần CV đã che, đã xác nhận và không còn sót thông tin cá nhân; null = chưa gửi được. */
  onReady: (text: string | null) => void;
  /** true = CV vừa chọn không đọc được (ảnh scan, .doc cũ…), khung brief chuyển sang gõ tay. */
  onReadFail: (failed: boolean) => void;
}> = ({ recordId, cvFileName, known, onReady, onReadFail }) => {
  const [source, setSource] = useState('');
  const [preview, setPreview] = useState('');
  const [summary, setSummary] = useState('');
  const [open, setOpen] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const leftover = preview ? leftoverPersonal(preview) : 0;
  const ready = Boolean(preview) && confirmed && leftover === 0;
  useEffect(() => {
    onReady(ready ? preview : null);
  }, [ready, preview, onReady]);

  const load = async (blob: Blob, name: string) => {
    setBusy(true);
    setError('');
    setConfirmed(false);
    try {
      const r = await extractCvText(blob, name);
      if (!r.ok) {
        setPreview('');
        setSource('');
        setError(r.message);
        onReadFail(true);
        return;
      }
      const red = redactCv(r.text, known);
      setPreview(red.text);
      setSummary(maskSummary(red.counts));
      setSource(name);
      setOpen(true);
      onReadFail(false);
    } finally {
      setBusy(false);
    }
  };
  const fromRecord = async () => {
    setBusy(true);
    try {
      await load(await briefAiService.cvBlob(recordId), cvFileName);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được file CV.');
      setBusy(false);
    }
  };

  const maskSelected = () => {
    const el = area.current;
    if (!el) return;
    const next = maskSelection(preview, el.selectionStart, el.selectionEnd);
    if (next !== preview) {
      setPreview(next);
      setConfirmed(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {Boolean(cvFileName) && (
          <button type="button" disabled={busy} onClick={fromRecord} className={btn}>
            <FileText className="w-4 h-4" /> Dùng CV trong hồ sơ
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className={btn}>
          <Upload className="w-4 h-4" /> {source || cvFileName ? 'Chọn file khác' : 'Chọn file CV'}
        </button>
        <input ref={fileInput} type="file" accept=".pdf,.docx" className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void load(f, f.name);
          }} />
        {busy ? <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
          : source ? <span className="text-sm text-slate-600 truncate max-w-[16rem]" data-no-i18n>{source}</span>
            : <span className="text-xs text-slate-400">PDF hoặc .docx</span>}
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}

      {preview && (
        <div className="rounded-md border border-slate-200">
          <button type="button" onClick={() => setOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50">
            <span>{summary ? `Phần sẽ gửi Gemini. Đã che: ${summary}.` : 'Phần sẽ gửi Gemini'}</span>
            <span className="inline-flex items-center gap-1 text-slate-500">
              {open ? <>Thu gọn <ChevronUp className="w-3.5 h-3.5" /></> : <>Xem lại <ChevronDown className="w-3.5 h-3.5" /></>}
            </span>
          </button>
          {open && (
            <div className="border-t border-slate-200 px-3 py-2 space-y-2">
              <textarea ref={area} className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs text-slate-700 focus:border-slate-400 focus:outline-none" rows={8} value={preview}
                onChange={(e) => { setPreview(e.target.value); setConfirmed(false); }} data-no-i18n />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <button type="button" onClick={maskSelected} className="text-xs font-medium text-slate-700 underline underline-offset-2 hover:text-slate-900">
                  Che đoạn đang bôi đen
                </button>
                <span className="text-xs text-slate-400">Còn sót thông tin cá nhân thì bôi đen rồi bấm che, hoặc xóa thẳng trong ô.</span>
              </div>
            </div>
          )}
          <div className="border-t border-slate-200 px-3 py-2 space-y-1">
            {leftover > 0 && <p className="text-xs text-red-700">{`Vẫn còn ${leftover} chỗ giống số điện thoại / email / CCCD / link. Che hết mới gửi được.`}</p>}
            <label className="flex items-start gap-2 text-xs text-slate-700">
              <input type="checkbox" className="mt-0.5" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
              Tôi đã kiểm tra, phần trên không còn họ tên, số điện thoại, email, địa chỉ, CCCD của ứng viên.
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
