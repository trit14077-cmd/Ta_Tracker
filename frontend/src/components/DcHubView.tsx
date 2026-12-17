// Tab DC Hub (giai đoạn 1): khai báo hub từng DC, sổ nhân sự theo DC, ghi nghỉ việc / thuyên chuyển / thăng tiến. Chỉ admin.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DC_HUB_TABS, DC_MOVE_LABELS, dcHubUrl, DC_RESIGN_REASONS, DC_STATUS_LABELS, emptyHubInput, isHigherRank, movementsOfHub, parseStaffPaste, staffOfHub, statusOf,
  validateHub, type DcAccount, type DcHub, type DcHubInput, type DcHubTab, type DcMoveKind, type DcStaff, type DcStatus,
} from '../../../shared/dcHub.ts';
import { dcRequestCode } from '../../../shared/dcHubReport.ts';
import { dcHubService, type DcAdminRequest } from '../services/dcHubService.ts';
import { BTN, FIELD, FilterActions, FilterCard, FilterField, subTab } from './ui.tsx';

type Sub = 'hubs' | 'staff' | 'moves' | 'requests';
const card = 'bg-white rounded-xl border border-[#E6EAF1] shadow-sm';
const th = 'px-2 py-2 text-left text-xs font-semibold whitespace-nowrap';
const td = 'px-2 py-1.5 text-xs border-b border-slate-100 whitespace-nowrap';

const todayVn = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const viDate = (d: string) => d.split('-').reverse().join('/');

const Table: React.FC<{ head: string[]; empty: string; children: React.ReactNode[] }> = ({ head, empty, children }) => (
  <div className={`${card} overflow-auto max-h-[65vh]`}>
    <table className="min-w-full border-separate border-spacing-0">
      <thead className="sticky top-0 z-10">
        <tr>{head.map((h, i) => <th key={i} className={th}>{h}</th>)}</tr>
      </thead>
      <tbody>
        {children.length ? children : <tr><td className={`${td} text-slate-500`} colSpan={head.length}>{empty}</td></tr>}
      </tbody>
    </table>
  </div>
);

export const DcHubView: React.FC = () => {
  const [sub, setSub] = useState<Sub>('hubs');
  const [hubs, setHubs] = useState<DcHub[]>([]);
  const [staff, setStaff] = useState<DcStaff[]>([]);
  const [hubId, setHubId] = useState<number | null>(null);
  const [accounts, setAccounts] = useState<DcAccount[] | null>(null);
  const [requests, setRequests] = useState<DcAdminRequest[] | null>(null);
  const [sites, setSites] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const reload = useCallback(async () => {
    try {
      const [data, extra] = await Promise.all([dcHubService.load(), dcHubService.loadRequests()]);
      setRequests(extra.requests);
      setSites(extra.sites);
      setHubs(data.hubs);
      setStaff(data.staff);
      setAccounts(data.accounts);
      setHubId((cur) => cur ?? data.hubs[0]?.id ?? null);
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const run = async (action: () => Promise<unknown>, done: string): Promise<boolean> => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      await reload();
      setMessage({ ok: true, text: done });
      return true;
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const hub = hubs.find((h) => h.id === hubId) ?? null;
  const shared = { hubs, staff, busy, run };
  const pending = (requests ?? []).filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {([['hubs', 'Quản lý DC Hub'], ['staff', 'Nhân sự theo DC'], ['moves', 'Biến động nhân sự'], ['requests', 'Yêu cầu từ DC']] as [Sub, string][]).map(([k, label]) => (
          <button key={k} type="button" onClick={() => { setSub(k); setMessage(null); }} className={subTab(sub === k)}>
            {label}{k === 'requests' && pending > 0 && <span data-no-i18n> ({pending})</span>}
          </button>
        ))}
      </div>
      {message && (
        <div role="status" className={`rounded-lg border px-3 py-2 text-xs ${message.ok ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-red-50 border-red-300 text-red-700'}`}>
          {message.text}
        </div>
      )}
      {loading ? <div className="text-xs text-slate-500">Đang tải...</div>
        : sub === 'hubs' ? <HubsPanel {...shared} accounts={accounts} sites={sites} />
        : sub === 'requests' ? <RequestsPanel {...shared} requests={requests} />
        : !hub ? <div className="text-xs text-slate-600">Chưa có DC nào. Tạo DC ở mục Quản lý DC Hub trước.</div>
        : (
          <>
            <FilterCard>
              <FilterField label="DC" className="w-64">
                <select className={FIELD} value={hub.id} onChange={(e) => setHubId(Number(e.target.value))}>
                  {hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </select>
              </FilterField>
            </FilterCard>
            {sub === 'staff' ? <StaffPanel key={hub.id} hub={hub} {...shared} /> : <MovesPanel key={hub.id} hub={hub} {...shared} />}
          </>
        )}
    </div>
  );
};

interface PanelProps {
  hubs: DcHub[];
  staff: DcStaff[];
  busy: boolean;
  run: (action: () => Promise<unknown>, done: string) => Promise<boolean>;
}

function HubsPanel({ hubs, staff, busy, run, accounts, sites }: PanelProps & { accounts: DcAccount[] | null; sites: string[] }) {
  const [form, setForm] = useState<DcHubInput>(emptyHubInput);
  const [problem, setProblem] = useState('');
  const set = <K extends keyof DcHubInput>(k: K, v: DcHubInput[K]) => { setForm((f) => ({ ...f, [k]: v })); setProblem(''); };
  const save = async () => {
    const bad = validateHub(form, hubs);
    if (bad) { setProblem(bad); return; }
    if (await run(() => dcHubService.saveHub(form), 'Đã lưu cấu hình DC.')) setForm(emptyHubInput());
  };
  return (
    <div className="space-y-3">
      <Table head={['DC', 'Mã', 'Tên miền', 'Kho FFM gắn', 'Đang làm', 'Trạng thái', '']} empty="Chưa có DC nào. Điền khung bên dưới để tạo.">
        {hubs.map((h) => (
          <tr key={h.id}>
            <td className={`${td} font-semibold`}>{h.name}</td>
            <td className={td}>{h.code}</td>
            <td className={td} data-no-i18n><a className="underline text-[#10205E]" href={dcHubUrl(h.subdomain)} target="_blank" rel="noreferrer">{dcHubUrl(h.subdomain).slice(8)}</a></td>
            <td className={td}>{h.ffm_site || '—'}</td>
            <td className={`${td} tabular-nums`}>{staff.filter((s) => s.hub_id === h.id && !s.end_date).length}</td>
            <td className={td}>{h.enabled ? 'Đang bật' : 'Đang tắt'}</td>
            <td className={td}><button type="button" className={BTN.outlineSm} onClick={() => { setForm({ ...h }); setProblem(''); }}>Cấu hình</button></td>
          </tr>
        ))}
      </Table>
      <div className={`${card} p-4 space-y-4`}>
        <div className="text-sm font-bold">{form.id ? 'Cấu hình DC' : 'Thêm DC mới'}</div>
        <div className="flex flex-wrap items-end gap-x-3 gap-y-5">
          <FilterField label="Tên DC" className="w-64"><input className={FIELD} value={form.name} onChange={(e) => set('name', e.target.value)} /></FilterField>
          <FilterField label="Mã DC" className="w-28"><input className={FIELD} value={form.code} maxLength={8} onChange={(e) => set('code', e.target.value)} /></FilterField>
          <FilterField label="Tên miền con" className="w-56"><input className={FIELD} value={form.subdomain} onChange={(e) => set('subdomain', e.target.value)} /></FilterField>
          <FilterField label="Kho FFM gắn" className="w-56"><input className={FIELD} list="dc-ffm-sites" value={form.ffm_site} onChange={(e) => set('ffm_site', e.target.value)} /></FilterField>
          <datalist id="dc-ffm-sites">{sites.map((s) => <option key={s} value={s} />)}</datalist>
          <label className="inline-flex items-center gap-2 h-10 text-xs">
            <input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} /> Bật hub
          </label>
          <button type="button" className={BTN.primary} disabled={busy} onClick={() => void save()}>Lưu cấu hình</button>
          {form.id && <button type="button" className={BTN.outline} onClick={() => { setForm(emptyHubInput()); setProblem(''); }}>Hủy</button>}
        </div>
        {problem && <div className="text-xs text-red-700">{problem}</div>}
        {sites.length > 0 && form.ffm_site.trim() !== '' && !sites.some((s) => s.toLowerCase() === form.ffm_site.trim().toLowerCase()) && (
          <div className="text-xs text-amber-700">Tab FFM chưa có kho tên này, trang hub sẽ không có số FFM.</div>
        )}
        <div className="text-xs text-slate-500">DC chỉ xem được trang của mình khi hub đang bật và có tài khoản.</div>
      </div>
      {form.id && <TabsPanel key={`tabs-${form.id}`} hub={hubs.find((h) => h.id === form.id)} busy={busy} run={run} />}
      {form.id && <AccountsPanel key={form.id} hubId={form.id} accounts={accounts} busy={busy} run={run} />}
    </div>
  );
}

function TabsPanel({ hub, busy, run }: { hub: DcHub | undefined; busy: boolean; run: PanelProps['run'] }) {
  const [hidden, setHidden] = useState<DcHubTab[]>(hub?.hidden_tabs ?? []);
  if (!hub) return null;
  if (!hub.hidden_tabs) return <div className={`${card} p-4 text-xs text-slate-600`}>Máy chủ chưa áp migration 0088 (chọn mục DC được xem).</div>;
  const toggle = (t: DcHubTab) => setHidden((h) => (h.includes(t) ? h.filter((x) => x !== t) : [...h, t]));
  return (
    <div className={`${card} p-4 space-y-3`}>
      <div className="text-sm font-bold">DC được thấy mục nào</div>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {DC_HUB_TABS.map(([key, label]) => (
          <label key={key} className="inline-flex items-center gap-2 text-xs">
            <input type="checkbox" checked={!hidden.includes(key)} onChange={() => toggle(key)} /> <span>{label}</span>
          </label>
        ))}
      </div>
      <div className="text-xs text-slate-500">Bỏ tick là mục đó biến mất trên trang hub của DC. Trang Tổng quan cũng chỉ hiện phần được tick.</div>
      <button type="button" className={BTN.primary} disabled={busy} onClick={() => void run(() => dcHubService.setHubTabs(hub.id, hidden), 'Đã lưu mục DC được xem.')}>Lưu mục được xem</button>
    </div>
  );
}

function RequestsPanel({ hubs, busy, run, requests }: PanelProps & { requests: DcAdminRequest[] | null }) {
  if (!requests) return <div className={`${card} p-4 text-xs text-slate-600`}>Máy chủ chưa áp migration 0082 (yêu cầu từ DC).</div>;
  const STATUS: Record<DcAdminRequest['status'], string> = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối', withdrawn: 'Đã rút' };
  const hubOf = (id: number) => hubs.find((h) => h.id === id);
  const approve = (r: DcAdminRequest) => {
    if (window.confirm('Duyệt yêu cầu này? Một dòng mới sẽ được thêm vào tab Yêu cầu tuyển dụng.')) {
      void run(() => dcHubService.decideRequest(r.id, true, ''), 'Đã duyệt. Gắn ứng viên ở tab Yêu cầu tuyển dụng.');
    }
  };
  const reject = (r: DcAdminRequest) => {
    const reason = window.prompt('Lý do từ chối (DC sẽ thấy):')?.trim();
    if (reason) void run(() => dcHubService.decideRequest(r.id, false, reason), 'Đã từ chối yêu cầu.');
  };
  // Chờ duyệt xếp trước, còn lại giữ thứ tự mới nhất trước.
  const list = [...requests].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'));
  return (
    <Table head={['Mã yêu cầu', 'DC', 'Vị trí', 'Rank', 'Số người', 'Cần trước', 'Ghi chú', 'Trạng thái', '']} empty="Chưa có yêu cầu nào từ DC.">
      {list.map((r) => (
        <tr key={r.id}>
          <td className={`${td} font-semibold`} data-no-i18n>{dcRequestCode(hubOf(r.hub_id)?.code ?? '', r.id)}</td>
          <td className={td} data-no-i18n>{hubOf(r.hub_id)?.name ?? ''}</td>
          <td className={td} data-no-i18n>{r.position}</td>
          <td className={td} data-no-i18n>{r.rank || '—'}</td>
          <td className={`${td} tabular-nums`}>{r.hc}</td>
          <td className={td}>{r.need_by ? viDate(r.need_by) : '—'}</td>
          <td className={`${td} whitespace-normal max-w-xs`} data-no-i18n>{r.note || '—'}</td>
          <td className={td}>{STATUS[r.status]}</td>
          <td className={`${td} space-x-2`}>
            {r.status === 'pending' && (
              <>
                <button type="button" className={BTN.outlineSm} disabled={busy} onClick={() => approve(r)}>Duyệt</button>
                <button type="button" className={BTN.outlineSm} disabled={busy} onClick={() => reject(r)}>Từ chối</button>
              </>
            )}
          </td>
        </tr>
      ))}
    </Table>
  );
}

function AccountsPanel({ hubId, accounts, busy, run }: { hubId: number; accounts: DcAccount[] | null; busy: boolean; run: PanelProps['run'] }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  if (!accounts) return <div className={`${card} p-4 text-xs text-slate-600`}>Máy chủ chưa áp migration 0081 (tài khoản DC).</div>;
  const mine = accounts.filter((a) => a.hub_id === hubId);
  const create = async () => {
    if (await run(() => dcHubService.createAccount(hubId, username, password), 'Đã tạo tài khoản DC.')) { setUsername(''); setPassword(''); }
  };
  const reset = (a: DcAccount) => {
    const next = window.prompt('Mật khẩu mới (ít nhất 8 ký tự):');
    if (next) void run(() => dcHubService.resetAccountPassword(a.user_id, next), 'Đã đặt lại mật khẩu.');
  };
  return (
    <div className={`${card} p-4 space-y-4`}>
      <div className="text-sm font-bold">Tài khoản xem của DC</div>
      <Table head={['Tên đăng nhập', 'Trạng thái', '']} empty="DC này chưa có tài khoản.">
        {mine.map((a) => (
          <tr key={a.user_id}>
            <td className={`${td} font-semibold`} data-no-i18n>{a.username}</td>
            <td className={td}>{a.active ? 'Đang bật' : 'Đã khóa'}</td>
            <td className={`${td} space-x-2`}>
              <button type="button" className={BTN.outlineSm} disabled={busy} onClick={() => reset(a)}>Đặt lại mật khẩu</button>
              <button type="button" className={BTN.outlineSm} disabled={busy}
                onClick={() => void run(() => dcHubService.setAccountActive(a.user_id, !a.active), 'Đã cập nhật tài khoản.')}>
                {a.active ? 'Khóa' : 'Mở khóa'}
              </button>
            </td>
          </tr>
        ))}
      </Table>
      <div className="flex flex-wrap items-end gap-x-3 gap-y-5">
        <FilterField label="Tên đăng nhập" className="w-56"><input className={FIELD} value={username} autoComplete="off" onChange={(e) => setUsername(e.target.value)} /></FilterField>
        <FilterField label="Mật khẩu" className="w-56"><input className={FIELD} type="password" value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} /></FilterField>
        <button type="button" className={BTN.primary} disabled={busy || !username || !password} onClick={() => void create()}>Tạo tài khoản</button>
      </div>
    </div>
  );
}

function StaffPanel({ hub, staff, busy, run }: PanelProps & { hub: DcHub }) {
  const [status, setStatus] = useState<DcStatus | ''>('');
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<'one' | 'paste' | null>(null);
  const [one, setOne] = useState({ code: '', name: '', position: '', rank: '', start: todayVn() });
  const [text, setText] = useState('');
  const parsed = useMemo(() => parseStaffPaste(text, todayVn()), [text]);
  const list = useMemo(() => staffOfHub(staff, hub.id), [staff, hub.id]);
  const positions = useMemo(() => [...new Set(staff.map((s) => s.position))].sort((a, b) => a.localeCompare(b, 'vi')), [staff]);
  const q = search.trim().toLowerCase();
  const shown = list.filter((s) => (!status || statusOf(s) === status) && (!q || `${s.emp_code} ${s.full_name}`.toLowerCase().includes(q)));
  const oneReady = one.code.trim() && one.name.trim() && one.position.trim() && one.start;

  return (
    <div className="space-y-3">
      <FilterCard>
        <FilterField label="Tìm kiếm" className="w-60"><input className={FIELD} value={search} placeholder="Tên hoặc mã NV" onChange={(e) => setSearch(e.target.value)} /></FilterField>
        <FilterField label="Trạng thái">
          <select className={FIELD} value={status} onChange={(e) => setStatus(e.target.value as DcStatus | '')}>
            <option value="">Mọi trạng thái</option>
            {(Object.keys(DC_STATUS_LABELS) as DcStatus[]).map((k) => <option key={k} value={k}>{DC_STATUS_LABELS[k]}</option>)}
          </select>
        </FilterField>
        <FilterActions>
          <button type="button" className={mode === 'one' ? BTN.outlineOn : BTN.outline} onClick={() => setMode(mode === 'one' ? null : 'one')}>Thêm nhân viên</button>
          <button type="button" className={mode === 'paste' ? BTN.outlineOn : BTN.primary} onClick={() => setMode(mode === 'paste' ? null : 'paste')}>Dán từ Sheets</button>
        </FilterActions>
      </FilterCard>

      {mode === 'one' && (
        <div className={`${card} p-4 flex flex-wrap items-end gap-x-3 gap-y-5`}>
          <FilterField label="Mã NV" className="w-32"><input className={FIELD} value={one.code} onChange={(e) => setOne({ ...one, code: e.target.value })} /></FilterField>
          <FilterField label="Họ tên" className="w-56"><input className={FIELD} value={one.name} onChange={(e) => setOne({ ...one, name: e.target.value })} /></FilterField>
          <FilterField label="Vị trí" className="w-64"><input className={FIELD} list="dc-positions" value={one.position} onChange={(e) => setOne({ ...one, position: e.target.value })} /></FilterField>
          <FilterField label="Rank" className="w-24"><input className={FIELD} value={one.rank} onChange={(e) => setOne({ ...one, rank: e.target.value })} /></FilterField>
          <FilterField label="Ngày vào"><input type="date" className={FIELD} max={todayVn()} value={one.start} onChange={(e) => setOne({ ...one, start: e.target.value })} /></FilterField>
          <button type="button" className={BTN.primary} disabled={busy || !oneReady}
            onClick={() => void run(() => dcHubService.addStaff(hub.id, [one]), 'Đã thêm nhân viên.').then((ok) => { if (ok) setOne({ ...one, code: '', name: '' }); })}>
            Thêm
          </button>
        </div>
      )}
      {mode === 'paste' && (
        <div className={`${card} p-4 space-y-2`}>
          <div className="text-xs text-slate-600">Dán các cột theo thứ tự: Mã NV, Họ tên, Vị trí, Rank, Ngày vào (ngày/tháng/năm).</div>
          <textarea className="w-full h-40 p-2 rounded-lg border border-[#D5DBE6] text-xs font-mono" value={text} onChange={(e) => setText(e.target.value)} aria-label="Danh sách dán" />
          {parsed.errors.slice(0, 10).map((e) => (
            <div key={e.line} className="text-xs text-red-700"><span>Dòng lỗi:</span> {e.line} · <span>{e.message}</span></div>
          ))}
          <div className="flex items-center gap-3 text-xs">
            <span><span>Số dòng hợp lệ:</span> {parsed.rows.length}</span>
            <span><span>Số dòng lỗi:</span> {parsed.errors.length}</span>
            <button type="button" className={`${BTN.primary} ml-auto`} disabled={busy || !parsed.rows.length || parsed.errors.length > 0}
              onClick={() => void run(() => dcHubService.addStaff(hub.id, parsed.rows), 'Đã nhập danh sách nhân sự.').then((ok) => { if (ok) { setText(''); setMode(null); } })}>
              Nhập
            </button>
          </div>
        </div>
      )}
      <datalist id="dc-positions">{positions.map((p) => <option key={p} value={p} />)}</datalist>

      <Table head={['Mã NV', 'Họ tên', 'Vị trí', 'Rank', 'Từ ngày', 'Trạng thái', 'Ngày kết thúc', 'Lý do']} empty="Chưa có nhân viên nào khớp bộ lọc.">
        {shown.map((s) => (
          <tr key={s.id}>
            <td className={td} data-no-i18n>{s.emp_code}</td>
            <td className={`${td} font-semibold`} data-no-i18n>{s.full_name}</td>
            <td className={td}>{s.position}</td>
            <td className={td}>{s.rank || '—'}</td>
            <td className={td}>{viDate(s.start_date)}</td>
            <td className={td}>{DC_STATUS_LABELS[statusOf(s)]}</td>
            <td className={td}>{s.end_date ? viDate(s.end_date) : '—'}</td>
            <td className={td}>{s.end_reason || '—'}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

const MoveForm: React.FC<{
  kind: DcMoveKind; title: string; submit: string; hub: DcHub; open: DcStaff[]; busy: boolean; run: PanelProps['run'];
  extra: (person: DcStaff | null) => React.ReactNode;
  payload: (person: DcStaff) => { reason?: string; to_hub?: number; position?: string; rank?: string } | null;
}> = ({ kind, title, submit, open, busy, run, extra, payload }) => {
  const [id, setId] = useState('');
  const [date, setDate] = useState(todayVn);
  const person = open.find((s) => String(s.id) === id) ?? null;
  const body = person ? payload(person) : null;
  return (
    <div className={`${card} p-4 space-y-4`}>
      <div className="text-sm font-bold">{title}</div>
      {/* Ba form cùng một lưới cột để thẳng hàng từ trên xuống */}
      <div className="grid gap-x-3 gap-y-5 items-end sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_20rem_11rem_12rem]">
        <FilterField label="Nhân viên" className="w-full">
          <select className={FIELD} value={person ? id : ''} onChange={(e) => setId(e.target.value)}>
            <option value="">— Chọn người —</option>
            {open.map((s) => <option key={s.id} value={s.id} data-no-i18n>{`${s.emp_code} · ${s.full_name} · ${s.position}`}</option>)}
          </select>
        </FilterField>
        {extra(person)}
        <FilterField label="Ngày hiệu lực" className="w-full">
          <input type="date" className={FIELD} max={todayVn()} min={person?.start_date} value={date} onChange={(e) => setDate(e.target.value)} />
        </FilterField>
        <button type="button" className={BTN.primary} disabled={busy || !person || !body || !date}
          onClick={() => { if (person && body) void run(() => dcHubService.move({ id: person.id, kind, date, ...body }), 'Đã ghi biến động.').then((ok) => { if (ok) setId(''); }); }}>
          {submit}
        </button>
      </div>
    </div>
  );
};

function MovesPanel({ hub, hubs, staff, busy, run }: PanelProps & { hub: DcHub }) {
  const open = useMemo(() => staff.filter((s) => s.hub_id === hub.id && !s.end_date).sort((a, b) => a.emp_code.localeCompare(b.emp_code)), [staff, hub.id]);
  const moves = useMemo(() => movementsOfHub(staff, hub.id), [staff, hub.id]);
  const others = hubs.filter((h) => h.id !== hub.id);
  const [toHub, setToHub] = useState('');
  const [position, setPosition] = useState('');
  const [rank, setRank] = useState('');
  const [reason, setReason] = useState<string>(DC_RESIGN_REASONS[0]);
  const hubName = (id: number) => hubs.find((h) => h.id === id)?.name ?? '';
  const positions = useMemo(() => [...new Set(staff.map((s) => s.position))].sort((a, b) => a.localeCompare(b, 'vi')), [staff]);
  const common = { hub, open, busy, run };

  return (
    <div className="space-y-3">
      <MoveForm {...common} kind="transfer" title="Ghi thuyên chuyển" submit="Ghi thuyên chuyển"
        payload={() => (toHub ? { to_hub: Number(toHub) } : null)}
        extra={() => (
          <FilterField label="Sang DC" className="w-full">
            <select className={FIELD} value={toHub} onChange={(e) => setToHub(e.target.value)}>
              <option value="">— Chọn DC —</option>
              {others.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </FilterField>
        )} />
      <MoveForm {...common} kind="promotion" title="Ghi thăng tiến" submit="Ghi thăng tiến"
        payload={(p) => (position.trim() && isHigherRank(p.rank, rank.trim()) ? { position: position.trim(), rank: rank.trim() } : null)}
        extra={(p) => (
          <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2">
            <FilterField label="Vị trí mới" className="w-full"><input className={FIELD} list="dc-new-positions" value={position} onChange={(e) => setPosition(e.target.value)} /></FilterField>
            <FilterField label="Rank mới" className="w-full"><input className={FIELD} value={rank} onChange={(e) => setRank(e.target.value)} /></FilterField>
            {p && !isHigherRank(p.rank, rank.trim()) && <div className="col-span-2 text-xs text-red-700">Rank mới thấp hơn rank hiện tại.</div>}
          </div>
        )} />
      <MoveForm {...common} kind="resign" title="Ghi nghỉ việc" submit="Ghi nghỉ việc"
        payload={() => ({ reason })}
        extra={() => (
          <FilterField label="Lý do" className="w-full">
            <select className={FIELD} value={reason} onChange={(e) => setReason(e.target.value)}>
              {DC_RESIGN_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </FilterField>
        )} />
      <datalist id="dc-new-positions">{positions.map((p) => <option key={p} value={p} />)}</datalist>

      <Table head={['Ngày', 'Loại', 'Mã NV', 'Họ tên', 'Vị trí', 'Ghi chú', '']} empty="Chưa có biến động nào.">
        {moves.map((m) => (
          <tr key={`${m.kind}-${m.staff.id}`}>
            <td className={td}>{viDate(m.date)}</td>
            <td className={td}>{DC_MOVE_LABELS[m.kind]}</td>
            <td className={td} data-no-i18n>{m.staff.emp_code}</td>
            <td className={`${td} font-semibold`} data-no-i18n>{m.staff.full_name}</td>
            <td className={td}>{m.kind === 'transfer_out' && m.other ? m.other.position : m.staff.position}</td>
            <td className={td}>
              {m.kind === 'resign' ? <span>{m.staff.end_reason}</span>
                : m.kind === 'transfer_in' && m.other ? <><span>Từ DC:</span> {hubName(m.other.hub_id)}</>
                : m.kind === 'transfer_out' ? <><span>Sang DC:</span> {hubName(m.staff.hub_id)}</>
                : m.kind === 'promotion' && m.other ? <><span>Vị trí cũ:</span> {m.other.position}</>
                : '—'}
            </td>
            <td className={td}>
              {m.canUndo && (
                <button type="button" className={BTN.outlineSm} disabled={busy}
                  onClick={() => { if (window.confirm('Hoàn tác thao tác này?')) void run(() => dcHubService.undo(m.staff.id), 'Đã hoàn tác.'); }}>
                  Hoàn tác
                </button>
              )}
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
