// Trang hub của một DC: nhân sự, ra / vào, thuyên chuyển, thăng tiến, FFM, yêu cầu tuyển (gửi được), phỏng vấn.
import React, { useCallback, useEffect, useState } from 'react';
import {
  DC_HUB_TABS, DC_STATUS_LABELS, hubStats, staffOfHub, statusOf,
  type DcHubTab, type DcHubViewData, type DcStatus,
} from '../../../shared/dcHub.ts';
import { hubViewService } from '../services/hubViewService.ts';
import { LangSwitch } from '../i18n.tsx';
import { HubFfm } from './HubFfm.tsx';
import { HubOverview } from './HubOverview.tsx';
import { HubInOut, HubPromotions, HubTransfers } from './HubMoves.tsx';
import { HubInterviews, HubRequests } from './HubRecruit.tsx';
import { Boxes, card, Table, td, todayVn, viDate } from './HubTable.tsx';
import { BTN, FIELD, FilterField, Loading, subTab } from './ui.tsx';

type Tab = 'overview' | DcHubTab;
/** Các tab cần máy chủ đã áp 0082. */
const NEEDS_0082: Tab[] = ['ffm', 'requests', 'interviews'];

export const HubPage: React.FC = () => {
  const [state, setState] = useState<'loading' | 'login' | 'ready'>('loading');
  const [data, setData] = useState<DcHubViewData | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');
  const [status, setStatus] = useState<'' | DcStatus>('active');

  const load = useCallback(async () => {
    try {
      setData(await hubViewService.load());
      setState('ready');
    } catch (e) {
      // Không xem được thì thoát phiên để đăng nhập tài khoản khác.
      await hubViewService.logout();
      setError((e as Error).message);
      setState('login');
    }
  }, []);
  useEffect(() => {
    void hubViewService.hasSession().then((yes) => (yes ? load() : setState('login')));
  }, [load]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await hubViewService.login(username, password);
      setPassword('');
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const logout = async () => {
    await hubViewService.logout();
    setData(null);
    setState('login');
  };

  if (state === 'loading') return <div className="app-ui"><Loading /></div>;
  if (state === 'login' || !data) {
    return (
      <div className="app-ui app-main flex min-h-dvh items-center justify-center bg-ice p-4">
        <form onSubmit={(e) => void login(e)} className={`${card} w-full max-w-sm p-6 space-y-4`}>
          <div className="flex items-center justify-between gap-3">
            <div className="text-lg font-bold text-brand">DC Hub | THE SUPRA</div>
            <LangSwitch />
          </div>
          <FilterField label="Tên đăng nhập" className="w-full"><input className={FIELD} value={username} autoComplete="username" onChange={(e) => setUsername(e.target.value)} /></FilterField>
          <FilterField label="Mật khẩu" className="w-full"><input className={FIELD} type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} /></FilterField>
          {error && <div role="alert" className="text-xs text-red-700">{error}</div>}
          <button type="submit" className={BTN.primary} disabled={busy || !username || !password}>Đăng nhập</button>
        </form>
      </div>
    );
  }

  const hubId = data.hub.id;
  const hidden = data.hub.hidden_tabs ?? [];
  const can = (t: DcHubTab) => !hidden.includes(t);
  const tabs: (readonly [Tab, string])[] = [['overview', 'Tổng quan'], ...DC_HUB_TABS.filter(([key]) => can(key))];
  // Admin có thể vừa tắt mục đang mở.
  const open = tabs.some(([key]) => key === tab) ? tab : 'overview';
  const stats = hubStats(data.staff, hubId, todayVn());
  const staff = staffOfHub(data.staff, hubId).filter((s) => !status || statusOf(s) === status);
  const boxes: [string, number][] = [
    ['Đang làm', stats.active], ['Vào tuần này', stats.inWeek], ['Rời tuần này', stats.outWeek],
    ['Vào tháng này', stats.inMonth], ['Rời tháng này', stats.outMonth],
  ];
  return (
    <div className="app-ui min-h-dvh bg-ice text-ink">
      <header className="on-dark sticky top-0 z-[35] flex min-h-14 items-center justify-between gap-3 bg-brand px-4 py-2 text-white md:px-6">
        <div className="font-bold" data-no-i18n>{data.hub.name}</div>
        <div className="flex items-center gap-2">
          <LangSwitch className="bg-white text-slate-700" />
          <button type="button" className={BTN.outlineSm} onClick={() => void logout()}>Đăng xuất</button>
        </div>
      </header>
      <main className="app-main mx-auto max-w-6xl space-y-4 p-4 md:p-6">
        {can('staff') && <Boxes items={boxes} />}
        <div className="flex flex-wrap gap-1 border-b border-slate-200">
          {tabs.map(([key, label]) => (
            <button key={key} type="button" className={subTab(open === key)} onClick={() => setTab(key)}>{label}</button>
          ))}
        </div>
        {open === 'overview' && <HubOverview data={data} can={can} />}
        {open === 'staff' && (
          <>
            <FilterField label="Trạng thái" className="w-56">
              <select className={FIELD} value={status} onChange={(e) => setStatus(e.target.value as '' | DcStatus)}>
                <option value="">Mọi trạng thái</option>
                {(Object.keys(DC_STATUS_LABELS) as DcStatus[]).map((k) => <option key={k} value={k}>{DC_STATUS_LABELS[k]}</option>)}
              </select>
            </FilterField>
            <Table head={['Mã NV', 'Họ tên', 'Vị trí', 'Rank', 'Từ ngày', 'Ngày kết thúc', 'Trạng thái']} empty="Chưa có nhân viên nào khớp bộ lọc.">
              {staff.map((s) => (
                <tr key={s.id}>
                  <td className={td} data-no-i18n>{s.emp_code}</td>
                  <td className={`${td} font-semibold`} data-no-i18n>{s.full_name}</td>
                  <td className={td} data-no-i18n>{s.position}</td>
                  <td className={td} data-no-i18n>{s.rank || '—'}</td>
                  <td className={td}>{viDate(s.start_date)}</td>
                  <td className={td}>{viDate(s.end_date)}</td>
                  <td className={td}>{DC_STATUS_LABELS[statusOf(s)]}</td>
                </tr>
              ))}
            </Table>
          </>
        )}
        {open === 'inout' && <HubInOut data={data} />}
        {open === 'transfers' && <HubTransfers data={data} />}
        {open === 'promotions' && <HubPromotions data={data} />}
        {NEEDS_0082.includes(open) && !data.requests && <div className={`${card} p-4 text-xs text-slate-600`}>Máy chủ chưa cập nhật mục này.</div>}
        {open === 'ffm' && data.ffm && <HubFfm data={data} />}
        {open === 'requests' && data.requests && <HubRequests data={data} reload={load} />}
        {open === 'interviews' && data.requests && <HubInterviews data={data} />}
      </main>
    </div>
  );
};
