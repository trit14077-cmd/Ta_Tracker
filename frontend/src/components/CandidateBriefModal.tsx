import React, { useMemo, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import type { CandidateRecord } from '../services/candidateService.ts';
import { copyText } from '../../../shared/aiPrompts.ts';
import { briefNeedsReview, briefPrompt, composeBrief, yearOfBirth } from '../../../shared/candidateBrief.ts';

const input = 'w-full border border-slate-300 rounded px-2 py-1.5 text-sm';
const label = 'text-xs font-semibold text-slate-600 block mb-1';
const btn = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border';

/** Task #13: brief ứng viên gửi Hiring Manager. TA gõ ý đầu dòng → copy lời nhắc sang Claude → dán đoạn đã viết → copy brief. */
export const CandidateBriefModal: React.FC<{ candidate: CandidateRecord; onClose: () => void }> = ({ candidate, onClose }) => {
  const c = candidate as unknown as Record<string, string>;
  const needsReview = briefNeedsReview(c.rank);
  const [experience, setExperience] = useState('');
  const [assessment, setAssessment] = useState('');
  const [interview, setInterview] = useState('');
  const [written, setWritten] = useState('');
  const [marital, setMarital] = useState('');
  const [hometown, setHometown] = useState('');
  const [address, setAddress] = useState(String(c.address || ''));
  const [birthYear, setBirthYear] = useState(yearOfBirth(String(c.birth || '')));
  const [currentSalary, setCurrentSalary] = useState(String(c.current_salary || ''));
  const [salaryExpectation, setSalaryExpectation] = useState(String(c.salary_expectation || ''));
  const [copied, setCopied] = useState('');

  const prompt = useMemo(() => briefPrompt({ position: String(c.position || ''), experience, assessment, interview }), [c.position, experience, assessment, interview]);
  const brief = useMemo(
    () => composeBrief(written, { birthYear, marital, address, hometown, currentSalary, salaryExpectation }, { experience, assessment, interview }),
    [written, birthYear, marital, address, hometown, currentSalary, salaryExpectation, experience, assessment, interview],
  );
  const hasInput = Boolean(experience.trim() || assessment.trim() || interview.trim());

  const copy = async (what: 'prompt' | 'brief', text: string) => {
    if (await copyText(text)) {
      setCopied(what);
      window.setTimeout(() => setCopied(''), 1500);
    }
  };
  const CopyIcon = ({ what }: { what: string }) => (copied === what ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />);

  return (
    <div className="fixed inset-0 z-[70] bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-5xl max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
          <h3 className="font-bold text-slate-800">Brief ứng viên gửi Hiring Manager - {c.full_name}</h3>
          <button type="button" onClick={onClose} aria-label="Đóng" className="p-1 text-slate-500 hover:text-slate-800"><X className="w-5 h-5" /></button>
        </div>
        <div className={`mx-5 mt-3 px-3 py-2 rounded text-xs font-medium ${needsReview ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}>
          {needsReview ? 'Rank 5 trở lên: gửi anh review trước khi gửi Hiring Manager.' : 'Rank 6: không cần gửi anh review, gửi thẳng Hiring Manager.'}
        </div>
        <div className="grid md:grid-cols-2 gap-5 p-5">
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-500 uppercase">Bước 1 - Ý đầu dòng (mỗi ý một dòng)</div>
            <label className="block"><span className={label}>Kinh nghiệm</span>
              <textarea className={input} rows={4} value={experience} onChange={(e) => setExperience(e.target.value)} placeholder="Công ty, vai trò, thời gian, nhiệm vụ, số liệu chính" /></label>
            <label className="block"><span className={label}>Nhận xét (điểm mạnh, điểm còn thiếu)</span>
              <textarea className={input} rows={3} value={assessment} onChange={(e) => setAssessment(e.target.value)} /></label>
            <label className="block"><span className={label}>Trao đổi khi phỏng vấn</span>
              <textarea className={input} rows={3} value={interview} onChange={(e) => setInterview(e.target.value)} placeholder="Tính chất, khối lượng công việc, thái độ sẵn sàng, cam kết" /></label>
            <div className="text-xs font-bold text-slate-500 uppercase pt-1">Thông tin thêm (app tự thêm vào brief, không gửi sang Claude)</div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className={label}>Năm sinh</span><input className={input} value={birthYear} onChange={(e) => setBirthYear(e.target.value)} /></label>
              <label className="block"><span className={label}>Tình trạng hôn nhân</span><input className={input} value={marital} onChange={(e) => setMarital(e.target.value)} placeholder="Độc thân" /></label>
              <label className="block"><span className={label}>Lương hiện tại</span><input className={input} value={currentSalary} onChange={(e) => setCurrentSalary(e.target.value)} /></label>
              <label className="block"><span className={label}>Lương kỳ vọng</span><input className={input} value={salaryExpectation} onChange={(e) => setSalaryExpectation(e.target.value)} /></label>
            </div>
            <label className="block"><span className={label}>Địa chỉ hiện tại</span><input className={input} value={address} onChange={(e) => setAddress(e.target.value)} /></label>
            <label className="block"><span className={label}>Quê quán</span><input className={input} value={hometown} onChange={(e) => setHometown(e.target.value)} /></label>
          </div>
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-500 uppercase">Bước 2 - Nhờ Claude viết thành đoạn (không bắt buộc)</div>
            <button type="button" disabled={!hasInput} onClick={() => copy('prompt', prompt)}
              className={`${btn} border-blue-200 text-blue-700 bg-white hover:bg-blue-50 disabled:opacity-40`}>
              <CopyIcon what="prompt" /> Copy lời nhắc cho Claude
            </button>
            <p className="text-xs text-slate-500">Lời nhắc chỉ có ý đầu dòng ở bước 1, không có họ tên, năm sinh, địa chỉ hay lương. Dán vào Claude, kiểm tra kết quả rồi dán vào ô dưới.</p>
            <textarea className={input} rows={5} value={written} onChange={(e) => setWritten(e.target.value)} placeholder="Dán đoạn Claude đã viết (để trống thì dùng nguyên ý đầu dòng ở bước 1)" />
            <div className="text-xs font-bold text-slate-500 uppercase pt-1">Bước 3 - Brief hoàn chỉnh</div>
            <pre className="whitespace-pre-wrap text-sm bg-slate-50 border border-slate-200 rounded p-3 min-h-[8rem]">{brief || 'Chưa có nội dung.'}</pre>
            <button type="button" disabled={!brief} onClick={() => copy('brief', brief)}
              className={`${btn} border-emerald-200 text-emerald-700 bg-white hover:bg-emerald-50 disabled:opacity-40`}>
              <CopyIcon what="brief" /> Copy brief
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
