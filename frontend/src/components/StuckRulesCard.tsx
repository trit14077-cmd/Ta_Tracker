// Task 28 (0065): ngưỡng hồ sơ kẹt – số ngày cho từng trạng thái chờ + số ngày coi là treo. Đặt dưới trang Drop-list
// (cạnh cấu hình form nhân viên). Lưu app_settings.stuck_rules (chỉ Admin ghi; server bỏ qua giá trị sai).
import React, { useEffect, useState } from 'react';
import {
  DEFAULT_STUCK_RULES,
  STUCK_STATES,
  STUCK_STATE_LABEL,
  stuckRulesError,
  stuckService,
  type StuckRules,
} from '../services/stuckService.ts';
import { FIELD_SM, BTN, CARD_PAD, H } from './ui.tsx';

export const StuckRulesCard: React.FC = () => {
  const [rules, setRules] = useState<StuckRules | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    stuckService.getRules().then(setRules, () => setRules({ ...DEFAULT_STUCK_RULES }));
  }, []);
  if (!rules) return null;

  const set = (k: keyof StuckRules, v: string) => setRules({ ...rules, [k]: v === '' ? 0 : Math.trunc(Number(v)) });
  const err = stuckRulesError(rules);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await stuckService.setRules(rules);
      setMsg({ ok: true, text: 'Đã lưu ngưỡng hồ sơ kẹt. Chuông và danh sách dùng ngưỡng mới ngay.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Không lưu được ngưỡng.' });
    } finally {
      setBusy(false);
    }
  };
  const field = (k: keyof StuckRules, label: string) => (
    <label key={k} className="flex flex-col gap-1 text-xs text-slate-700">
      <span className="font-semibold">{label}</span>
      <span className="flex items-center gap-1">
        <input
          type="number"
          min={1}
          max={365}
          value={rules[k] || ''}
          onChange={(e) => set(k, e.target.value)}
          className={`${FIELD_SM} w-20`}
          data-no-i18n
        />
        <span>ngày</span>
      </span>
    </label>
  );

  return (
    <div className={`${CARD_PAD} mt-4`}>
      <h3 className={H.card}>Ngưỡng hồ sơ kẹt</h3>
      <p className="text-xs text-slate-600 mt-1">
        Hồ sơ nằm ở một bước chờ quá số ngày dưới đây thì hiện cờ cam "Kẹt", vào chuông và trang chủ. Chờ quá số ngày "treo" thì
        không cảnh báo nữa, chỉ nằm trong danh sách hồ sơ treo để dọn. KIV không tính là kẹt.
      </p>
      <div className="mt-3 flex flex-wrap gap-4">
        {STUCK_STATES.map((s) => field(s, STUCK_STATE_LABEL[s]))}
        {field('stale_after', 'Coi là treo sau')}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          disabled={busy || Boolean(err)}
          onClick={save}
          className={BTN.primarySm}
        >
          Lưu
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setRules({ ...DEFAULT_STUCK_RULES })}
          className={BTN.outlineSm}
        >
          Về mặc định
        </button>
        {err && <span className="text-xs text-red-700">{err}</span>}
      </div>
      {msg && <p className={`mt-2 text-xs ${msg.ok ? 'text-emerald-700' : 'text-red-700'}`}>{msg.text}</p>}
    </div>
  );
};
