import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Loader2, X } from 'lucide-react';
import type { CandidateRecord } from '../services/candidateService.ts';
import { copyText } from '../../../shared/aiPrompts.ts';
import { briefNeedsReview, briefPrompt, composeBrief, groupThousands, yearOfBirth } from '../../../shared/candidateBrief.ts';
import { briefAiService, interviewSentence, type BriefAiUsage } from '../services/briefAiService.ts';
import { BriefCvPanel } from './BriefCvPanel.tsx';

const input = 'w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-slate-400 focus:outline-none';
const label = 'text-xs text-slate-500 block mb-1';
const heading = 'text-sm font-semibold text-slate-800 mb-2';
const btn = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40';
const primary = 'inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md text-white bg-[#1A2540] hover:bg-[#26355a] disabled:opacity-40';

/**
 * Task #13 + 31: brief ứng viên gửi Hiring Manager, một cột từ trên xuống: CV → nhận xét → thông tin → viết → brief.
 * - Có khóa Gemini, Admin bật, còn lượt: chọn CV đã che thông tin cá nhân → Gemini viết 2 dòng kinh nghiệm theo đoạn mẫu;
 *   app ghép lương, câu phỏng vấn cố định, năm sinh, địa chỉ, quê.
 * - Không dùng được Gemini (chưa cài, tắt, hết lượt, CV ảnh scan): tự chuyển sang gõ kinh nghiệm bằng tay (task 13),
 *   có nút copy lời nhắc cho AI ngoài.
 * Ô brief sửa trực tiếp được; khi thông tin đổi sau khi đã sửa tay thì hỏi trước khi ghi đè.
 */
export const CandidateBriefModal: React.FC<{ candidate: CandidateRecord; onClose: () => void }> = ({ candidate, onClose }) => {
  const c = candidate as unknown as Record<string, string>;
  const needsReview = briefNeedsReview(c.rank);
  const [usage, setUsage] = useState<BriefAiUsage | null>(null);
  const [aiWritten, setAiWritten] = useState(false);
  const [cvFailed, setCvFailed] = useState(false);
  const [cvText, setCvText] = useState<string | null>(null);
  const aiReady = Boolean(usage?.configured && usage.enabled);
  const outOfUses = aiReady && (usage?.remaining ?? 0) <= 0 && !aiWritten;
  const showCv = aiReady && !outOfUses;
  const manual = !showCv || cvFailed;
  const [experience, setExperience] = useState('');
  const [assessment, setAssessment] = useState('');
  const [interview, setInterview] = useState('');
  const [written, setWritten] = useState('');
  const [marital, setMarital] = useState('');
  const [hometown, setHometown] = useState('');
  const [address, setAddress] = useState(String(c.address || ''));
  const [birthYear, setBirthYear] = useState(yearOfBirth(String(c.birth || '')));
  const [currentSalary, setCurrentSalary] = useState(groupThousands(String(c.current_salary || '')));
  const [salaryExpectation, setSalaryExpectation] = useState(groupThousands(String(c.salary_expectation || '')));
  const [edited, setEdited] = useState<{ text: string; base: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  useEffect(() => {
    let live = true;
    briefAiService.status().then((u) => {
      if (live) setUsage(u);
    });
    return () => {
      live = false;
    };
  }, []);

  const prompt = useMemo(() => briefPrompt({ position: String(c.position || ''), experience, assessment, interview }), [c.position, experience, assessment, interview]);
  const brief = useMemo(() => {
    const facts = { birthYear, marital, address, hometown, currentSalary, salaryExpectation };
    return manual
      ? composeBrief(written, facts, { experience, assessment, interview })
      : composeBrief(written, facts, { experience: '', assessment: '', interview: '' }, { interviewLine: interviewSentence(String(c.position || '')) });
  }, [manual, c.position, written, birthYear, marital, address, hometown, currentSalary, salaryExpectation, experience, assessment, interview]);
  const shown = edited ? edited.text : brief;
  const stale = Boolean(edited && edited.base !== brief);
  const hasInput = Boolean(experience.trim() || assessment.trim() || interview.trim());

  const write = async () => {
    if (!cvText) return;
    setBusy(true);
    setError('');
    try {
      const r = await briefAiService.write(Number(candidate.id), cvText, assessment);
      setUsage(r.usage);
      setWritten(r.text);
      setAiWritten(true);
    } catch (e) {
      const u = (e as { usage?: BriefAiUsage }).usage;
      if (u) setUsage(u);
      setError(e instanceof Error ? e.message : 'Gemini chưa viết được, thử lại sau.');
    } finally {
      setBusy(false);
    }
  };

  const copy = async (what: 'prompt' | 'brief', text: string) => {
    if (await copyText(text)) {
      setCopied(what);
      window.setTimeout(() => setCopied(''), 1500);
    }
  };
  const CopyIcon = ({ what }: { what: string }) => (copied === what ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />);

  return (
    <div className="fixed inset-0 z-[70] bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h3 className="font-bold text-slate-800">Brief ứng viên gửi Hiring Manager - {c.full_name}</h3>
          <button type="button" onClick={onClose} aria-label="Đóng" className="p-1 text-slate-500 hover:text-slate-800"><X className="w-5 h-5" /></button>
        </div>

        <div className="px-6 py-5 space-y-6">
          <p className={`flex items-center gap-2 text-xs ${needsReview ? 'text-amber-700' : 'text-slate-500'}`}>
            {needsReview ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
            {needsReview ? 'Rank 5 trở lên: gửi anh review trước khi gửi Hiring Manager.' : 'Rank 6: không cần gửi anh review, gửi thẳng Hiring Manager.'}
          </p>

          {showCv && (
            <section>
              <div className={heading}>CV ứng viên</div>
              <BriefCvPanel
                recordId={Number(candidate.id)}
                cvFileName={String(c.cv_file || '')}
                known={{ fullName: c.full_name, phone: c.phone, email: c.email, idCard: c.id_card, birth: c.birth, address, hometown }}
                onReady={setCvText}
                onReadFail={setCvFailed}
              />
            </section>
          )}
          {outOfUses && <p className="text-xs text-red-700">Hôm nay đã hết lượt Gemini. Gõ kinh nghiệm bằng tay bên dưới.</p>}

          <section>
            <div className={heading}>Nhận xét sau phỏng vấn</div>
            <textarea className={input} rows={3} value={assessment} onChange={(e) => setAssessment(e.target.value)} placeholder="Data mới ở mức đối soát Excel; hơi thiếu tự tin với phần chưa làm" />
          </section>

          {manual && (
            <section className="space-y-3">
              <label className="block"><span className={heading}>Kinh nghiệm</span>
                <textarea className={input} rows={3} value={experience} onChange={(e) => setExperience(e.target.value)} placeholder="Công ty, vai trò, thời gian, nhiệm vụ, số liệu chính" /></label>
              <label className="block"><span className={heading}>Trao đổi khi phỏng vấn</span>
                <textarea className={input} rows={2} value={interview} onChange={(e) => setInterview(e.target.value)} placeholder="Tính chất, khối lượng công việc, thái độ sẵn sàng, cam kết" /></label>
            </section>
          )}

          <section>
            <div className="flex items-baseline gap-2 mb-2">
              <span className="text-sm font-semibold text-slate-800">Thông tin ứng viên</span>
              <span className="text-xs text-slate-400">Không gửi sang AI</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <label className="block"><span className={label}>Năm sinh</span><input className={input} value={birthYear} onChange={(e) => setBirthYear(e.target.value)} /></label>
              <label className="block"><span className={label}>Hôn nhân</span><input className={input} value={marital} onChange={(e) => setMarital(e.target.value)} placeholder="Độc thân" /></label>
              <label className="block"><span className={label}>Lương hiện tại</span><input className={input} inputMode="numeric" value={currentSalary} onChange={(e) => setCurrentSalary(groupThousands(e.target.value))} /></label>
              <label className="block"><span className={label}>Lương kỳ vọng</span><input className={input} inputMode="numeric" value={salaryExpectation} onChange={(e) => setSalaryExpectation(groupThousands(e.target.value))} /></label>
              <label className="block col-span-2"><span className={label}>Địa chỉ hiện tại</span><input className={input} value={address} onChange={(e) => setAddress(e.target.value)} /></label>
              <label className="block col-span-2"><span className={label}>Quê quán</span><input className={input} value={hometown} onChange={(e) => setHometown(e.target.value)} /></label>
            </div>
          </section>

          {manual ? (
            <section className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" disabled={!hasInput} onClick={() => copy('prompt', prompt)} className={btn}>
                  <CopyIcon what="prompt" /> Copy lời nhắc cho AI
                </button>
                <span className="text-xs text-slate-400">Không bắt buộc. Lời nhắc không có họ tên, năm sinh, địa chỉ hay lương.</span>
              </div>
              <textarea className={input} rows={3} value={written} onChange={(e) => setWritten(e.target.value)} placeholder="Dán đoạn AI đã viết (để trống thì dùng nguyên các ý bên trên)" />
            </section>
          ) : (
            <section className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={!cvText || busy || (usage?.remaining ?? 0) <= 0} onClick={write} className={primary}>
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} Viết brief bằng Gemini
              </button>
              {usage && <span className={`text-xs ${usage.remaining > 0 ? 'text-slate-500' : 'text-red-700'}`}>{`Còn ${usage.remaining} lượt hôm nay`}</span>}
              {!cvText && !busy && <span className="text-xs text-slate-400">Chọn CV và tick xác nhận trước.</span>}
              {error && <p className="w-full text-xs text-red-700">{error}</p>}
            </section>
          )}

          <section>
            <div className={heading}>Brief</div>
            {stale && (
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-amber-700">
                Thông tin vừa đổi nhưng brief đang giữ phần bạn sửa tay.
                <button type="button" onClick={() => setEdited(null)} className="font-medium underline underline-offset-2 hover:text-amber-900">
                  Cập nhật lại (bỏ phần sửa tay)
                </button>
              </div>
            )}
            <textarea className={`${input} leading-relaxed`} rows={Math.max(5, shown.split('\n').length + 1)} value={shown}
              onChange={(e) => setEdited({ text: e.target.value, base: edited ? edited.base : brief })} placeholder="Chưa có nội dung." />
            <div className="mt-3 flex justify-end">
              <button type="button" disabled={!shown.trim()} onClick={() => copy('brief', shown)} className={primary}>
                <CopyIcon what="brief" /> Copy brief
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
