// Nhập từ CV: chọn folder / nhiều file CV → đọc chữ ngay trên trình duyệt, điền mục 1 → TA chọn Vị trí, Kho, Nguồn chung cho
// cả lô (dòng nào khác thì sửa riêng), xem lại rồi mới lưu. Không gửi CV cho AI. Lưu từng hồ sơ qua records-save như form.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, FileText, FolderOpen, Loader2, X } from 'lucide-react';
import { Banner, Button, FIELD_SM, ICON_BTN, LABEL, LINK_BTN, TH } from './ui.tsx';
import { Modal, confirmDialog } from './overlay.tsx';
import { SearchableSelect } from './SearchableSelect.tsx';
import { extractCvText } from '../services/briefAiService.ts';
import { ApiError, candidateService, type DropdownDataResponse } from '../services/candidateService.ts';
import type { UserProfile } from '../services/authService.ts';
import { CV_BATCH_MAX, CV_EXT, parseCv, pickCvFiles, repeatedPhones, type CvField } from '../../../shared/cvParse.ts';
import { validateAndComputeCandidate } from '../../../shared/validation.ts';
import { lookupPositionInfo, positionGroupLabel, sortPositions } from '../../../shared/positionMap.ts';
import { positionChoices } from '../../../shared/sitePositions.ts';
import { positionSearchText } from '../../../shared/positionCatalog.ts';
import { FIELD_CATALOG } from '../../../shared/fieldCatalog.ts';
import { valueLabel } from '../../../shared/formRules.ts';

const CV_FILE_MAX = 10 * 1024 * 1024;
const BATCH_KEYS = ['pic', 'position', 'site', 'sub_source'] as const;
type BatchKey = (typeof BATCH_KEYS)[number];
type RowKey = CvField | BatchKey;

interface Row {
  id: number;
  file: File;
  values: Record<RowKey, string>;
  /** Ô chọn riêng cho dòng này, không đổi theo lô. */
  own: BatchKey[];
  unsure: CvField[];
  reading: boolean;
  readNote: string;
  picked: boolean;
  /** Mô tả hồ sơ trùng SĐT đã có trong hệ thống. */
  dup: string;
  dupFailed: boolean;
  error: string;
  /** Có trong danh sách không nên tuyển lại: phải tick đã xem mới lưu được. */
  rehire: boolean;
  rehireAck: boolean;
  saving: boolean;
  recordId: number | null;
  code: string;
  cvDone: boolean;
}

const EMPTY: Record<RowKey, string> = {
  full_name: '', phone: '', email: '', gender: '', birth: '', education_level: '', address: '', pic: '', position: '', site: '', sub_source: '',
};
const labelOf = (key: string) => FIELD_CATALOG.find((f) => f.key === key)?.label ?? key;
const done = (r: Row) => r.recordId !== null && r.cvDone;

/** Kho kéo theo Địa điểm, Vùng; Vị trí + Kho kéo theo Phòng, Khối, Rank (giống form ứng viên). */
function placeOf(site: string, position: string, d: DropdownDataResponse): Record<string, string> {
  const location = Object.keys(d.locationToSites).find((l) => d.locationToSites[l].includes(site)) ?? '';
  const region = Object.keys(d.regionToLocations).find((r) => d.regionToLocations[r].includes(location)) ?? '';
  const info = lookupPositionInfo(site, position);
  return { location, region, dept: info?.dept || '', unit: info?.unit || '', rank: info?.ranks[0] || '' };
}

function openFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  if (/\.(pdf|png|jpe?g)$/i.test(file.name)) a.target = '_blank';
  else a.download = file.name;
  a.rel = 'noopener';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const CvBulkImport: React.FC<{
  user: UserProfile;
  dropdowns: DropdownDataResponse;
  onClose: () => void;
  /** Có hồ sơ mới: màn danh sách tải lại. */
  onCreated: () => void;
}> = ({ user, dropdowns, onClose, onCreated }) => {
  const [rows, setRows] = useState<Row[]>([]);
  const [batch, setBatch] = useState<Record<BatchKey, string>>({ pic: user.pic_code || '', position: '', site: '', sub_source: '' });
  // Chỉ Admin chọn PIC; TA thì hồ sơ luôn thuộc PIC của mình.
  const batchKeys = BATCH_KEYS.filter((k) => k !== 'pic' || user.role === 'admin');
  const [pickNote, setPickNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ tone: 'success' | 'warning'; text: string } | null>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const patch = useCallback((id: number, p: Partial<Row> | ((r: Row) => Partial<Row>)) => {
    if (alive.current) setRows((list) => list.map((r) => (r.id === id ? { ...r, ...(typeof p === 'function' ? p(r) : p) } : r)));
  }, []);

  const options = useMemo(() => {
    const active = (key: string) => (dropdowns.lists[key] || []).filter((i) => i.active).map((i) => i.value);
    return {
      position: sortPositions(active('position')), site: active('site'), sub_source: active('sub_source'),
      gender: active('gender'), education_level: active('education_level'), pic: active('pic'),
    };
  }, [dropdowns]);

  const payloadOf = useCallback((r: Row): Record<string, string> => ({
    ...Object.fromEntries(FIELD_CATALOG.map((f) => [f.key, ''])),
    ...r.values, ...placeOf(r.values.site, r.values.position, dropdowns),
  }), [dropdowns]);

  // Cùng bộ luật với form ứng viên. Nhớ kết quả theo dòng để gõ một ô không phải kiểm lại cả lô.
  const checked = useMemo(() => {
    const cache = new WeakMap<Row, ReturnType<typeof validateAndComputeCandidate>>();
    return (r: Row) => {
      let v = cache.get(r);
      if (!v) {
        v = validateAndComputeCandidate({ ...payloadOf(r), candidate_code: 'AUTO' }, dropdowns, { isCreate: true });
        cache.set(r, v);
      }
      return v;
    };
  }, [payloadOf, dropdowns]);

  const checkDup = async (id: number, phone: string) => {
    const res = phone.trim() ? await candidateService.checkPhoneDuplicate(phone).catch(() => null) : { duplicates: [], checkFailed: false };
    const found = res?.duplicates ?? [];
    patch(id, (r) => (r.values.phone !== phone ? {} : {
      dup: found.map((d) => d.candidate_code).filter(Boolean).join(', ') || (found.length ? '…' : ''),
      dupFailed: !res || Boolean(res.checkFailed),
      picked: found.length ? false : r.picked,
    }));
  };

  const addFiles = async (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    const { accepted, skipped, over } = pickCvFiles(files, CV_BATCH_MAX - rows.length);
    setResult(null);
    setPickNote([
      skipped ? `Bỏ qua ${skipped} file không phải CV (chỉ nhận PDF, Word, ảnh).` : '',
      over ? `Mỗi lô tối đa ${CV_BATCH_MAX} CV, còn ${over} file chưa đưa vào. Lưu lô này rồi nhập tiếp.` : '',
    ].filter(Boolean).join(' '));
    const added: Row[] = accepted.map((file) => ({
      id: ++seq.current, file, values: { ...EMPTY, ...batch }, own: [], unsure: [], reading: true, readNote: '', picked: true, dup: '', dupFailed: false,
      error: '', rehire: false, rehireAck: false, saving: false, recordId: null, code: '', cvDone: false,
    }));
    setRows((r) => [...r, ...added]);
    for (const row of added) {
      if (!alive.current) return;
      const t = await extractCvText(row.file, row.file.name);
      const p = parseCv(t.ok ? t.text : '', row.file.name);
      // Drop-list không có giá trị này thì để trống, không để chặn lưu.
      for (const k of ['gender', 'education_level'] as const) if (!options[k].includes(p.values[k])) p.values[k] = '';
      const readNote = row.file.size > CV_FILE_MAX ? 'File lớn hơn 10 MB, không đính kèm được. Hãy nén lại file.'
        : t.ok ? '' : t.reason === 'error' ? 'Không mở được file, hãy điền tay.' : 'CV ảnh, scan hoặc .doc cũ: không đọc được chữ, hãy điền tay.';
      patch(row.id, (r) => ({ values: { ...r.values, ...p.values }, unsure: p.unsure, reading: false, readNote }));
      if (p.values.phone) void checkDup(row.id, p.values.phone);
    }
  };

  const edit = (id: number, key: RowKey, value: string) => patch(id, (r) => ({
    values: { ...r.values, [key]: value },
    unsure: r.unsure.filter((k) => k !== key),
    own: (BATCH_KEYS as readonly string[]).includes(key) && !r.own.includes(key as BatchKey) ? [...r.own, key as BatchKey] : r.own,
    error: '',
    ...(key === 'phone' || key === 'email' ? { rehire: false, rehireAck: false } : {}),
    ...(key === 'phone' ? { dup: '', dupFailed: false } : {}),
  }));
  const editBatch = (key: BatchKey, value: string) => {
    setBatch((b) => ({ ...b, [key]: value }));
    setRows((list) => list.map((r) => (r.recordId !== null || r.own.includes(key) ? r : { ...r, values: { ...r.values, [key]: value }, error: '' })));
  };

  const repeated = useMemo(() => repeatedPhones(rows.map((r) => ({ id: r.id, phone: r.values.phone }))), [rows]);
  const reading = rows.filter((r) => r.reading).length;
  const saved = rows.filter((r) => r.recordId !== null).length;
  const canSave = (r: Row) => r.picked && !r.reading && !done(r) && r.file.size <= CV_FILE_MAX
    && (r.recordId !== null || (checked(r).valid && (!r.rehire || r.rehireAck)));
  const ready = rows.filter(canSave);
  const blocked = rows.filter((r) => r.picked && !r.reading && !done(r) && !canSave(r)).length;
  const pending = rows.filter((r) => !done(r)).length;

  const saveOne = async (r: Row): Promise<boolean> => {
    patch(r.id, { saving: true, error: '' });
    let id = r.recordId;
    try {
      if (id === null) {
        const v = checked(r).sanitized;
        const res = await candidateService.createCandidate({ ...payloadOf(r), phone: v.phone, birth: v.birth, candidate_code: '' }, r.rehireAck);
        id = Number(res.candidate.id);
        patch(r.id, { recordId: id, code: String(res.candidate.candidate_code || '') });
      }
    } catch (e) {
      const rehire = e instanceof ApiError && e.code === 'REHIRE_WARNING';
      const fields = e instanceof ApiError && e.fields ? Object.values(e.fields).join(' ') : '';
      patch(r.id, { saving: false, rehire, rehireAck: false, error: fields || (e instanceof Error ? e.message : 'Không tạo được hồ sơ.') });
      return false;
    }
    try {
      await candidateService.uploadCv(id, r.file);
      patch(r.id, { saving: false, cvDone: true });
      return true;
    } catch (e) {
      patch(r.id, { saving: false, error: `Đã tạo hồ sơ nhưng chưa tải được file CV: ${e instanceof Error ? e.message : 'lỗi không rõ'} Bấm Lưu để tải lại.` });
      return false;
    }
  };

  const saveAll = async () => {
    const list = ready;
    const risky = list.filter((r) => r.recordId === null && (r.dup || repeated.has(r.id))).length;
    const guess = list.filter((r) => r.recordId === null && r.unsure.some((k) => r.values[k])).length;
    const ask = [
      `Lưu ${list.length} hồ sơ?`,
      guess ? `Còn ${guess} dòng có ô màu vàng chưa kiểm lại.` : '',
      risky ? `Có ${risky} dòng trùng số điện thoại.` : '',
    ].filter(Boolean).join(' ');
    if (!(await confirmDialog(ask, { confirmLabel: 'Lưu' }))) return;
    setSaving(true);
    setResult(null);
    let ok = 0;
    // Lần lượt từng hồ sơ: mã ứng viên cấp theo thứ tự dòng.
    for (const r of list) {
      if (!alive.current) break;
      if (await saveOne(r)) ok++;
    }
    onCreated();
    if (!alive.current) return;
    setSaving(false);
    const bad = list.length - ok;
    setResult(bad
      ? { tone: 'warning', text: `Đã lưu ${ok} hồ sơ, ${bad} dòng chưa xong. Xem lý do ở cột Tình trạng.` }
      : { tone: 'success', text: `Đã lưu ${ok} hồ sơ kèm file CV.` });
  };

  const close = async () => {
    if (saving) return;
    if (pending && !(await confirmDialog(`Còn ${pending} CV chưa lưu. Đóng cửa sổ và bỏ các dòng này?`))) return;
    onClose();
  };

  const needsExtra = rows.some((r) => r.values.sub_source === 'Freelancer' || r.values.sub_source === 'Referrals');

  const select = (key: BatchKey, value: string, onChange: (v: string) => void, opts: { compact?: boolean; disabled?: boolean; error?: boolean } = {}, site = '') => {
    const pos = key === 'position' ? positionChoices(site, options[key]) : undefined;
    return <SearchableSelect
      value={value}
      options={pos?.options ?? options[key]}
      onChange={onChange}
      labelOf={(o) => valueLabel(key, o)}
      groupOf={pos ? pos.groupOf ?? positionGroupLabel : undefined}
      searchTextOf={key === 'position' ? positionSearchText : undefined}
      placeholder="Chọn..."
      {...opts}
    />;
  };

  const cell = (r: Row, key: CvField, errors: Record<string, string>, width: string, list?: string[]) => {
    const locked = r.reading || r.saving || saving || r.recordId !== null;
    const unsure = r.unsure.includes(key);
    const tone = locked ? '' : errors[key] ? '!border-red-400 !bg-red-50' : unsure ? '!border-amber-400 !bg-amber-50' : '';
    const common = {
      value: r.values[key], disabled: locked, 'aria-label': labelOf(key), 'aria-invalid': Boolean(errors[key]) || undefined,
      title: errors[key] || (unsure ? 'Hệ thống chưa chắc, hãy kiểm lại' : r.values[key] || undefined),
      className: `${FIELD_SM} ${width} ${tone}`,
    };
    return (
      <td className="px-1 py-1.5" data-no-i18n>
        {list ? (
          <select {...common} onChange={(e) => edit(r.id, key, e.target.value)}>
            <option value="">—</option>
            {list.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ) : (
          <input
            type="text" {...common}
            onChange={(e) => edit(r.id, key, e.target.value)}
            onBlur={key === 'phone' ? () => { if (!r.dup && !r.dupFailed) void checkDup(r.id, r.values.phone); } : undefined}
          />
        )}
      </td>
    );
  };

  const status = (r: Row, errors: Record<string, string>) => {
    if (r.reading) return <span className="inline-flex items-center gap-1 text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /><span>Đang đọc CV...</span></span>;
    if (r.saving) return <span className="inline-flex items-center gap-1 text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /><span>Đang lưu...</span></span>;
    if (done(r)) return <span className="font-semibold text-good"><span>Đã lưu</span> <span data-no-i18n>{r.code}</span></span>;
    const missing = r.recordId === null ? Object.keys(errors).map(labelOf) : [];
    return (
      <div className="space-y-0.5">
        {r.code && <div className="font-semibold text-ink" data-no-i18n>{r.code}</div>}
        {r.readNote && <div className="text-warn">{r.readNote}</div>}
        {r.dup && <div className="text-warn"><span>Trùng SĐT với hồ sơ:</span> <b data-no-i18n>{r.dup}</b></div>}
        {repeated.has(r.id) && <div className="text-warn">Trùng SĐT với dòng khác trong lô</div>}
        {r.dupFailed && <div className="text-warn">Chưa kiểm được trùng SĐT</div>}
        {missing.length > 0 && <div className="text-bad"><span>Cần điền hoặc sửa:</span> <span data-no-i18n>{missing.join(', ')}</span></div>}
        {r.error && <div className="text-bad" role="alert">{r.error}</div>}
        {r.rehire && (
          <label className="flex items-center gap-1.5 text-ink">
            <input type="checkbox" checked={r.rehireAck} onChange={(e) => patch(r.id, { rehireAck: e.target.checked })} /> <span>Đã xem cảnh báo, vẫn lưu</span>
          </label>
        )}
        {canSave(r) && !r.error && <div className="text-good">Sẵn sàng lưu</div>}
      </div>
    );
  };

  return (
    <Modal
      onClose={() => void close()}
      title="Nhập từ CV"
      subtitle="Hệ thống đọc CV trên máy bạn và điền thông tin cá nhân. Bạn chọn vị trí, kho, nguồn rồi kiểm lại trước khi lưu."
      size="full"
      align="top"
      dismissable={false}
      footer={rows.length > 0 && (
        <>
          <span className="mr-auto text-xs text-muted">
            {reading > 0 ? `Đang đọc CV, còn ${reading} file...` : `${rows.length} CV · ${saved} đã lưu · ${ready.length} sẵn sàng · ${blocked} còn thiếu thông tin`}
          </span>
          <Button onClick={() => void close()} disabled={saving}>Đóng</Button>
          <Button variant="primary" loading={saving} disabled={!ready.length || reading > 0} onClick={() => void saveAll()}>{`Lưu ${ready.length} hồ sơ`}</Button>
        </>
      )}
    >
      <input
        ref={folderInput} type="file" multiple className="hidden" aria-label="Chọn folder CV"
        {...({ webkitdirectory: '' } as Record<string, string>)}
        onChange={(e) => { void addFiles(e.target.files); e.target.value = ''; }}
      />
      <input
        ref={fileInput} type="file" multiple accept={CV_EXT.join(',')} className="hidden" aria-label="Chọn file CV"
        onChange={(e) => { void addFiles(e.target.files); e.target.value = ''; }}
      />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant={rows.length ? 'outline' : 'primary'} disabled={saving} onClick={() => folderInput.current?.click()}><FolderOpen className="h-4 w-4" aria-hidden /> <span>Chọn folder CV</span></Button>
          <Button disabled={saving} onClick={() => fileInput.current?.click()}><FileText className="h-4 w-4" aria-hidden /> <span>Chọn nhiều file</span></Button>
          <span className="text-xs text-muted">Đọc được PDF và Word (.docx). CV ảnh, scan và .doc cũ vẫn nhận nhưng phải điền tay.</span>
        </div>
        {pickNote && <Banner tone="warning" onClose={() => setPickNote('')}>{pickNote}</Banner>}
        {result && <Banner tone={result.tone} onClose={() => setResult(null)}>{result.text}</Banner>}

        <fieldset disabled={saving} className="rounded-xl border border-line bg-ice/60 p-3">
          <legend className="px-1 text-xs font-semibold text-ink-soft">Dùng chung cho cả lô</legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {batchKeys.map((k) => (
              <div key={k}>
                <span className={LABEL}>{labelOf(k)}</span>
                {select(k, batch[k], (v) => editBatch(k, v), { disabled: saving }, batch.site)}
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Dòng nào khác thì sửa ngay trên dòng đó.</p>
        </fieldset>
        {needsExtra && <Banner>Nguồn Freelancer hoặc Referrals: sau khi lưu, mở từng hồ sơ để chọn CTV hoặc điền tên người giới thiệu.</Banner>}

        {rows.length > 0 && (
          <>
            <p className="text-xs text-muted">Ô màu vàng: hệ thống chưa chắc, hãy kiểm lại. Ô màu đỏ: còn thiếu hoặc sai. Dòng trùng SĐT được bỏ tick sẵn.</p>
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className={`w-full text-xs ${user.role === 'admin' ? 'min-w-[1830px]' : 'min-w-[1660px]'}`}>
                <thead className="bg-ice">
                  <tr>
                    <th className={TH}>Lưu</th>
                    <th className={TH}>File CV</th>
                    <th className={TH}>Họ và tên</th>
                    <th className={TH}>Số điện thoại</th>
                    <th className={TH}>Giới tính</th>
                    <th className={TH}>Email</th>
                    <th className={TH}>Ngày/Năm sinh</th>
                    <th className={TH}>Bằng cấp</th>
                    <th className={TH}>Địa chỉ</th>
                    {user.role === 'admin' && <th className={TH}>PIC</th>}
                    <th className={TH}>Vị trí</th>
                    <th className={TH}>Kho</th>
                    <th className={TH}>Nguồn chi tiết</th>
                    <th className={TH}>Tình trạng</th>
                    <th className={TH}><span className="sr-only">Bỏ dòng</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const errors = r.reading || r.recordId !== null ? {} : checked(r).errors;
                    const locked = r.reading || r.saving || saving || r.recordId !== null;
                    return (
                      <tr key={r.id} className="border-t border-line align-top">
                        <td className="px-1.5 py-3 text-center">
                          <input type="checkbox" aria-label="Lưu dòng này" checked={r.picked} disabled={saving || done(r)} onChange={(e) => patch(r.id, { picked: e.target.checked })} />
                        </td>
                        <td className="max-w-[180px] px-1.5 py-2.5">
                          <button type="button" className={`${LINK_BTN} flex max-w-full items-center gap-1 text-left`} title={r.file.name} onClick={() => openFile(r.file)}>
                            <span className="truncate" data-no-i18n>{r.file.name}</span><ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
                          </button>
                        </td>
                        {cell(r, 'full_name', errors, 'w-40')}
                        {cell(r, 'phone', errors, 'w-28')}
                        {cell(r, 'gender', errors, 'w-20', options.gender)}
                        {cell(r, 'email', errors, 'w-44')}
                        {cell(r, 'birth', errors, 'w-24')}
                        {cell(r, 'education_level', errors, 'w-28', options.education_level)}
                        {cell(r, 'address', errors, 'w-48')}
                        {batchKeys.map((k) => (
                          <td key={k} className="w-40 min-w-40 px-1 py-1.5">
                            {select(k, r.values[k], (v) => edit(r.id, k, v), { compact: true, disabled: locked, error: Boolean(errors[k]) }, r.values.site)}
                          </td>
                        ))}
                        <td className="min-w-[210px] px-1.5 py-2">{status(r, errors)}</td>
                        <td className="px-1 py-1.5">
                          {!done(r) && r.recordId === null && (
                            <button type="button" className={ICON_BTN} aria-label="Bỏ dòng này" title="Bỏ dòng này" disabled={saving} onClick={() => setRows((l) => l.filter((x) => x.id !== r.id))}><X className="h-4 w-4" /></button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
