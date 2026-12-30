// Task 37 (phần 3): Thêm ứng viên nhanh trên điện thoại – chỉ các ô bắt buộc khi tạo mới, bổ sung sau trên máy tính.
// Cảnh báo trùng SĐT ngay khi gõ (RPC check_phone như form máy tính); lưu qua records-save (op create).
import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronRight, RefreshCw } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { ApiError, candidateService, type DropdownDataResponse, type DupRow } from '../services/candidateService.ts';
import { DatePickButton } from '../components/DatePickButton.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { useLang } from '../i18n.tsx';
import { localIso } from '../components/overviewCalc.ts';
import { activeValues, EMPTY_QUICK_ADD, quickAddErrors, quickAddPayload, siteOptions, type QuickAddValues } from './quickAddLogic.ts';
import { DupProfileModal } from '../components/DupProfiles.tsx';
import { AT_SITE_LABEL, OTHER_LABEL, positionsAtSite } from '../../../shared/sitePositions.ts';
import { TopBar } from './MobileShell.tsx';
import { applicationPrefill, type AppPrefillIn } from './noticesLogic.ts';

interface Props {
  user: UserProfile;
  onOpenAccount: () => void;
  onOpenCandidate: (id: number) => void;
  onCreated: (id: number) => void;
  /** Phần 4: nhận đơn ứng tuyển thành hồ sơ – điền sẵn, gửi kèm email/ghi chú, mã theo PIC của đơn. */
  fromApp?: AppPrefillIn & { pic: string };
  title?: string;
  sub?: string;
  onBack?: () => void;
  /** Bổ sung: Admin thêm hộ – chọn TA phụ trách ở đầu form, mã ứng viên tạo theo TA được chọn. */
  choosePic?: boolean;
}

const FIELD = 'h-12 w-full rounded-xl border bg-white px-3 text-[15px] focus:outline-none focus:ring-4 focus:ring-brand/15';

export const MobileQuickAdd: React.FC<Props> = ({ user, onOpenAccount, onOpenCandidate, onCreated, fromApp, title, sub, onBack, choosePic }) => {
  const { t } = useLang();
  const [picChoice, setPicChoice] = useState('');
  const pic = choosePic ? picChoice : fromApp?.pic || user.pic_code || '';
  const [cfg, setCfg] = useState<DropdownDataResponse | null>(null);
  const [loadError, setLoadError] = useState('');
  const [v, setV] = useState<QuickAddValues>(() => (fromApp ? { ...EMPTY_QUICK_ADD, full_name: fromApp.full_name, phone: fromApp.phone } : EMPTY_QUICK_ADD));
  const [tried, setTried] = useState(false);
  const [dups, setDups] = useState<DupRow[]>([]);
  const [viewDup, setViewDup] = useState<DupRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [rehire, setRehire] = useState(false);

  const load = async () => {
    setLoadError('');
    try {
      setCfg(await candidateService.getDropdowns());
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Không tải được danh mục Drop-list.');
    }
  };
  useEffect(() => {
    load();
  }, []);

  // Trùng SĐT: kiểm sau khi ngừng gõ 500ms
  useEffect(() => {
    const phone = v.phone.trim();
    if (phone.replace(/\D/g, '').length < 9) {
      setDups([]);
      return;
    }
    let live = true;
    const h = window.setTimeout(async () => {
      try {
        const r = await candidateService.checkPhoneDuplicate(phone);
        if (live) setDups(r.duplicates);
      } catch {
        if (live) setDups([]);
      }
    }, 500);
    return () => {
      live = false;
      window.clearTimeout(h);
    };
  }, [v.phone]);

  const sites = useMemo(() => (cfg ? siteOptions(cfg) : []), [cfg]);
  const positions = useMemo(() => (cfg ? activeValues(cfg, 'position') : []), [cfg]);
  const atSite = useMemo(() => positionsAtSite(v.site, positions), [v.site, positions]);
  const subSources = useMemo(() => (cfg ? activeValues(cfg, 'sub_source') : []), [cfg]);
  const genders = useMemo(() => (cfg ? activeValues(cfg, 'gender') : []), [cfg]);
  const pics = useMemo(() => (cfg && choosePic ? activeValues(cfg, 'pic') : []), [cfg, choosePic]);
  // Nhận đơn ứng tuyển: tải xong danh mục thì điền Vị trí / Site khớp tên; email + ghi chú gửi kèm khi lưu
  const fromAppPrefill = useMemo(() => (fromApp && cfg ? applicationPrefill(fromApp, sites, positions) : null), [fromApp, cfg, sites, positions]);
  useEffect(() => {
    if (fromAppPrefill) setV((x) => ({ ...x, ...fromAppPrefill.values }));
  }, [fromAppPrefill]);
  const errors = quickAddErrors(v);
  const shown = (k: keyof QuickAddValues) => (tried ? errors[k] : undefined);
  const set = (k: keyof QuickAddValues) => (val: string) => {
    setV((x) => ({ ...x, [k]: val }));
    setRehire(false);
  };

  const save = async (ack = false) => {
    setTried(true);
    if (Object.keys(errors).length > 0 || !pic) {
      setError(t('Còn ô chưa điền đúng, xem chữ đỏ bên dưới từng ô.'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      const code = await candidateService.nextCandidateCode(pic);
      const res = await candidateService.createCandidate({ ...fromAppPrefill?.extra, ...quickAddPayload(v, pic, code, sites) }, ack);
      setV(EMPTY_QUICK_ADD);
      setTried(false);
      setDups([]);
      setRehire(false);
      onCreated(res.candidate.id);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'REHIRE_WARNING') {
        setRehire(true);
        setError(e.message);
      } else if (e instanceof ApiError && e.code === 'VALIDATION_FAILED' && e.fields) {
        setError(Object.values(e.fields).join(' '));
      } else {
        setError(e instanceof Error ? e.message : t('Không tạo được hồ sơ.'));
      }
    } finally {
      setSaving(false);
    }
  };

  const top = <TopBar title={title || 'Thêm ứng viên'} sub={sub || (choosePic ? 'Admin thêm hộ · mã theo TA được chọn' : 'Chỉ các ô bắt buộc · bổ sung sau trên máy tính')} user={user} onOpenAccount={onOpenAccount} onBack={onBack} />;
  if (!pic && !choosePic) {
    return (
      <>
        {top}
        <div className="p-4"><div className="rounded-[14px] border border-line bg-white"><EmptyState kind="no_access" title="Tài khoản chưa gán mã PIC nên chưa thêm được hồ sơ." hint="Nhờ Admin gán mã PIC cho tài khoản." /></div></div>
      </>
    );
  }
  return (
    <>
      {top}
      {loadError ? (
        <div className="p-4">
          <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
            <span>{loadError}</span>
            <button type="button" onClick={load} className="flex h-11 shrink-0 items-center gap-1 px-2 font-semibold"><RefreshCw className="h-4 w-4" />Thử lại</button>
          </div>
        </div>
      ) : !cfg ? (
        <div className="flex flex-col gap-3 p-4" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-[72px] animate-pulse rounded-xl bg-white" />)}</div>
      ) : (
        <form className="flex flex-col gap-3.5 p-4" onSubmit={(e) => { e.preventDefault(); save(false); }} noValidate>
          {choosePic && (
            <Field label="TA phụ trách" required hint="Mã ứng viên theo TA này" error={tried && !pic ? t('Chọn TA phụ trách.') : undefined}>
              <select value={picChoice} onChange={(e) => setPicChoice(e.target.value)} className={`${FIELD} ${tried && !pic ? 'border-red-400' : 'border-line'}`}>
                <option value="">Chọn TA</option>
                {pics.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
          )}
          <Field label="Họ và tên" required error={shown('full_name')}>
            <input value={v.full_name} onChange={(e) => set('full_name')(e.target.value)} autoComplete="off" className={`${FIELD} ${shown('full_name') ? 'border-red-400' : 'border-line'}`} />
          </Field>

          <Field label="Số điện thoại" required error={shown('phone')}>
            <input type="tel" inputMode="tel" value={v.phone} onChange={(e) => set('phone')(e.target.value)} autoComplete="off" className={`${FIELD} ${shown('phone') ? 'border-red-400' : 'border-line'}`} />
          </Field>
          {viewDup && <DupProfileModal row={viewDup} dupKey={{ phone: v.phone }} user={user} onClose={() => setViewDup(null)} />}
          {dups.length > 0 && (
            <div role="alert" className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-[13px] text-orange-900">
              <p className="flex items-center gap-1.5 font-semibold"><AlertTriangle className="h-4 w-4 shrink-0" />SĐT này đã có hồ sơ</p>
              <ul className="mt-1">
                {dups.slice(0, 3).map((d) => (
                  <li key={d.id}>
                    <button type="button" onClick={() => (d.mine === false ? setViewDup(d) : onOpenCandidate(d.id))} className="flex min-h-11 w-full items-center gap-2 text-left">
                      <span className="min-w-0 flex-1 truncate" data-no-i18n><b>{d.candidate_code}</b> · {d.full_name} · {d.pic}{d.ta_off ? ' (TA đã nghỉ)' : ''}</span>
                      <span className="flex items-center font-semibold text-brand">Xem hồ sơ<ChevronRight className="h-4 w-4" /></span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Giới tính" required error={shown('gender')}>
              <select value={v.gender} onChange={(e) => set('gender')(e.target.value)} className={`${FIELD} ${shown('gender') ? 'border-red-400' : 'border-line'}`}>
                <option value="">Chọn</option>
                {genders.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </Field>
            <Field label="Ngày/Năm sinh" error={shown('birth')}>
              <div className="relative">
                <input inputMode="numeric" value={v.birth} onChange={(e) => set('birth')(e.target.value)} placeholder="VD 1999" className={`${FIELD} pr-9 ${shown('birth') ? 'border-red-400' : 'border-line'}`} />
                <DatePickButton value={v.birth} onPick={set('birth')} />
              </div>
            </Field>
          </div>

          <Field label="Vị trí" required error={shown('position')}>
            <select value={v.position} onChange={(e) => set('position')(e.target.value)} className={`${FIELD} ${shown('position') ? 'border-red-400' : 'border-line'}`}>
              <option value="">Chọn vị trí</option>
              {atSite.length > 0 ? (
                <>
                  <optgroup label={t(AT_SITE_LABEL)}>{atSite.map((p) => <option key={p} value={p}>{p}</option>)}</optgroup>
                  <optgroup label={t(OTHER_LABEL)}>{positions.filter((p) => !atSite.includes(p)).map((p) => <option key={p} value={p}>{p}</option>)}</optgroup>
                </>
              ) : positions.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>
          <Field label="Site" required error={shown('site')}>
            <select value={v.site} onChange={(e) => set('site')(e.target.value)} className={`${FIELD} ${shown('site') ? 'border-red-400' : 'border-line'}`}>
              <option value="">Chọn site</option>
              {sites.map((s) => <option key={s.site} value={s.site}>{s.site} · {s.location}</option>)}
            </select>
          </Field>
          <Field label="Nguồn" required error={shown('sub_source')}>
            <select value={v.sub_source} onChange={(e) => set('sub_source')(e.target.value)} className={`${FIELD} ${shown('sub_source') ? 'border-red-400' : 'border-line'}`}>
              <option value="">Chọn nguồn</option>
              {subSources.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Ngày hẹn R1" hint="Có ngày thì R1 = Pending">
            <input type="date" value={v.r1_date} min={localIso()} onChange={(e) => set('r1_date')(e.target.value)} className={`${FIELD} border-line`} />
          </Field>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {rehire ? (
            <button type="button" onClick={() => save(true)} disabled={saving} className="h-12 rounded-xl bg-[#C2410C] text-[15px] font-bold text-white disabled:opacity-60">
              {saving ? 'Đang lưu...' : 'Đã xem cảnh báo, vẫn lưu'}
            </button>
          ) : (
            <button type="submit" disabled={saving} className="h-12 rounded-xl bg-brand text-[15px] font-bold text-white disabled:opacity-60">
              {saving ? 'Đang lưu...' : 'Lưu hồ sơ'}
            </button>
          )}
        </form>
      )}
    </>
  );
};

const Field: React.FC<{ label: string; required?: boolean; hint?: string; error?: string; children: React.ReactNode }> = ({ label, required, hint, error, children }) => (
  <label className="block">
    <span className="mb-1.5 flex items-baseline gap-1 text-[13px] font-semibold">
      {label}
      {required && <span className="text-red-600" aria-hidden="true">*</span>}
      {hint && <span className="ml-auto text-xs font-normal text-slate-500">{hint}</span>}
    </span>
    {children}
    {error && <span className="mt-1 block text-xs text-red-700">{error}</span>}
  </label>
);
