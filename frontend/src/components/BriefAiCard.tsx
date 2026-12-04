// Task 31: cài đặt AI viết brief (Gemini) – bật/tắt, số lượt mỗi TA mỗi ngày, model, đoạn mẫu. Đặt dưới trang Drop-list
// (cạnh ngưỡng hồ sơ kẹt). Lưu app_settings.brief_ai (chỉ Admin ghi). Khóa Gemini nằm ở Supabase secrets, không nhập ở đây.
import React, { useEffect, useState } from 'react';
import {
  briefAiService, briefAiSettingsError, DEFAULT_BRIEF_AI, type BriefAiSettings, type BriefAiUsage,
} from '../services/briefAiService.ts';

export const BriefAiCard: React.FC = () => {
  const [s, setS] = useState<BriefAiSettings | null>(null);
  const [usage, setUsage] = useState<BriefAiUsage | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    briefAiService.getSettings().then(setS, () => setS({ ...DEFAULT_BRIEF_AI }));
    briefAiService.status().then(setUsage);
  }, []);
  if (!s) return null;

  const err = briefAiSettingsError(s);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await briefAiService.setSettings(s);
      setMsg({ ok: true, text: 'Đã lưu cài đặt AI viết brief.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Không lưu được cài đặt AI.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm p-4 mt-4">
      <h3 className="text-sm font-bold text-slate-900">AI viết brief ứng viên (Gemini)</h3>
      <p className="text-xs text-slate-600 mt-1">
        TA chọn CV, app che họ tên, số điện thoại, email, địa chỉ, CCCD trước khi gửi; Gemini viết 2 dòng kinh nghiệm theo đoạn mẫu dưới đây.
        Gói miễn phí: Google được dùng dữ liệu gửi lên, nên chỉ gửi phần đã che.
      </p>
      <p className={`text-xs mt-1 font-medium ${usage?.configured ? 'text-emerald-700' : 'text-amber-700'}`}>
        {usage?.configured ? 'Đã cài khóa Gemini.' : 'Chưa cài khóa Gemini (secret GEMINI_API_KEY trên Supabase): nút AI đang ẩn với mọi người.'}
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-4">
        <label className="flex items-center gap-2 text-xs text-slate-700 font-semibold">
          <input type="checkbox" checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} />
          Bật AI viết brief
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-700">
          <span className="font-semibold">Số lượt mỗi TA mỗi ngày</span>
          <input type="number" min={1} max={200} value={s.daily_limit || ''} data-no-i18n
            onChange={(e) => setS({ ...s, daily_limit: e.target.value === '' ? 0 : Math.trunc(Number(e.target.value)) })}
            className="w-20 px-2 py-1.5 text-xs border border-slate-300 rounded" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-700">
          <span className="font-semibold">Model</span>
          <input value={s.model} data-no-i18n onChange={(e) => setS({ ...s, model: e.target.value })}
            className="w-56 px-2 py-1.5 text-xs border border-slate-300 rounded font-mono" />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-xs text-slate-700 mt-3">
        <span className="font-semibold">Đoạn mẫu (Gemini học cách viết, không lấy thông tin trong mẫu)</span>
        <textarea rows={6} value={s.template} data-no-i18n onChange={(e) => setS({ ...s, template: e.target.value })}
          className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded" />
      </label>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" disabled={busy || Boolean(err)} onClick={save}
          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#10205E] rounded hover:bg-[#1B2F7A] disabled:opacity-50">
          Lưu
        </button>
        <button type="button" disabled={busy} onClick={() => setS({ ...DEFAULT_BRIEF_AI })}
          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200">
          Về mặc định
        </button>
        {err && <span className="text-xs text-red-700">{err}</span>}
      </div>
      {msg && <p className={`mt-2 text-xs ${msg.ok ? 'text-emerald-700' : 'text-red-700'}`}>{msg.text}</p>}
    </div>
  );
};
