// Task 31: "Viết từ CV (Gemini)" trong khung brief. Chọn CV → đọc chữ trên trình duyệt → che thông tin cá nhân →
// TA xem trước, che thêm, xác nhận → Gemini viết 2 dòng kinh nghiệm theo đoạn mẫu. Hiện số lượt còn lại trong ngày.
import React, { useRef, useState } from 'react';
import { FileText, Loader2, Sparkles, Upload } from 'lucide-react';
import {
  briefAiService, extractCvText, leftoverPersonal, maskSelection, maskSummary, redactCv,
  type BriefAiUsage, type KnownPersonal,
} from '../services/briefAiService.ts';

const btn = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border';

export const BriefUsageBadge: React.FC<{ usage: BriefAiUsage }> = ({ usage }) => (
  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${usage.remaining > 0 ? 'bg-violet-50 text-violet-700' : 'bg-red-50 text-red-700'}`}>
    {`Hôm nay còn ${usage.remaining}/${usage.limit} lượt`}
  </span>
);

export const BriefCvPanel: React.FC<{
  recordId: number;
  /** Tên file CV trong hồ sơ (rỗng = chưa có CV). */
  cvFileName: string;
  known: KnownPersonal;
  notes: string;
  usage: BriefAiUsage;
  onUsage: (u: BriefAiUsage) => void;
  onWritten: (text: string) => void;
}> = ({ recordId, cvFileName, known, notes, usage, onUsage, onWritten }) => {
  const [source, setSource] = useState('');
  const [preview, setPreview] = useState('');
  const [summary, setSummary] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState<'' | 'read' | 'write'>('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = async (blob: Blob, name: string) => {
    setBusy('read');
    setMsg(null);
    setConfirmed(false);
    try {
      const r = await extractCvText(blob, name);
      if (!r.ok) {
        setPreview('');
        setSource('');
        setMsg({ ok: false, text: r.message });
        return;
      }
      const red = redactCv(r.text, known);
      setPreview(red.text);
      setSummary(maskSummary(red.counts));
      setSource(name);
    } finally {
      setBusy('');
    }
  };
  const fromRecord = async () => {
    setBusy('read');
    try {
      await load(await briefAiService.cvBlob(recordId), cvFileName);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Không tải được file CV.' });
      setBusy('');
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

  const leftover = preview ? leftoverPersonal(preview) : 0;
  const canWrite = Boolean(preview) && confirmed && leftover === 0 && usage.remaining > 0 && !busy;

  const write = async () => {
    setBusy('write');
    setMsg(null);
    try {
      const r = await briefAiService.write(recordId, preview, notes);
      onUsage(r.usage);
      onWritten(r.text);
      setMsg({ ok: true, text: 'Gemini đã viết xong. Kiểm tra, sửa lại ở ô bên dưới nếu cần.' });
    } catch (e) {
      const u = (e as { usage?: BriefAiUsage }).usage;
      if (u) onUsage(u);
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Gemini chưa viết được, thử lại sau.' });
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {Boolean(cvFileName) && (
          <button type="button" disabled={Boolean(busy)} onClick={fromRecord}
            className={`${btn} border-slate-300 text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40`}>
            <FileText className="w-3.5 h-3.5" /> Dùng CV trong hồ sơ
          </button>
        )}
        <button type="button" disabled={Boolean(busy)} onClick={() => fileInput.current?.click()}
          className={`${btn} border-slate-300 text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40`}>
          <Upload className="w-3.5 h-3.5" /> {cvFileName ? 'Chọn file khác' : 'Chọn file CV'}
        </button>
        <input ref={fileInput} type="file" accept=".pdf,.docx" className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void load(f, f.name);
          }} />
        {busy === 'read' && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
        {source && <span className="text-xs text-slate-500">Đã đọc CV. Chỉ đọc trên máy bạn, chưa gửi đi đâu.</span>}
      </div>
      <p className="text-xs text-slate-500">PDF hoặc Word (.docx). CV ảnh scan không che được thông tin nên không gửi Gemini.</p>

      {preview && (
        <>
          <div className="text-xs font-bold text-slate-500 uppercase pt-1">Phần sẽ gửi Gemini (đã che thông tin cá nhân)</div>
          {summary && <p className="text-xs text-emerald-700">{`Đã che: ${summary}.`}</p>}
          <textarea ref={area} className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs font-mono" rows={9} value={preview}
            onChange={(e) => { setPreview(e.target.value); setConfirmed(false); }} data-no-i18n />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={maskSelected} className={`${btn} border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100`}>
              Che đoạn đang bôi đen
            </button>
            <span className="text-xs text-slate-500">Còn sót thông tin cá nhân thì bôi đen rồi bấm che, hoặc xóa thẳng trong ô.</span>
          </div>
          {leftover > 0 && <p className="text-xs text-red-700">{`Vẫn còn ${leftover} chỗ giống số điện thoại / email / CCCD / link. Che hết mới gửi được.`}</p>}
          <label className="flex items-start gap-2 text-xs text-slate-700">
            <input type="checkbox" className="mt-0.5" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            Tôi đã kiểm tra, phần trên không còn họ tên, số điện thoại, email, địa chỉ, CCCD của ứng viên.
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!canWrite} onClick={write}
              className={`${btn} border-violet-300 text-white bg-violet-600 hover:bg-violet-700 disabled:opacity-40`}>
              {busy === 'write' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />} Viết theo mẫu
            </button>
            <BriefUsageBadge usage={usage} />
          </div>
        </>
      )}
      {msg && <p className={`text-xs ${msg.ok ? 'text-emerald-700' : 'text-red-700'}`}>{msg.text}</p>}
    </div>
  );
};
