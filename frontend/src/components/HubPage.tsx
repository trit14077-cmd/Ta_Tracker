// Trang hub của một DC (chỉ xem): nhân sự đang làm / đã nghỉ và biến động vào, rời DC.
import React, { useCallback, useEffect, useState } from 'react';
import {
  DC_MOVE_LABELS, DC_STATUS_LABELS, hubStats, movementsOfHub, staffOfHub, statusOf,
  type DcHubViewData, type DcStatus,
} from '../../../shared/dcHub.ts';
import { hubViewService } from '../services/hubViewService.ts';
import { BTN, FIELD, FilterField, TH, subTab } from './ui.tsx';

const card = 'bg-white border border-slate-200 rounded-xl';
const td = 'px-3 py-2 border-t border-slate-100';
const todayVn = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const viDate = (d: string | null) => (d ? d.split('-').reverse().join('/') : '—');

const Table: React.FC<{ head: string[]; empty: string; children: React.ReactNode[] }> = ({ head, empty, children }) => (
  <div className={`${card} overflow-x-auto`}>
    <table className="w-full text-xs">
      <thead><tr>{head.map((h) => <th key={h} className={`${TH} px-3`}>{h}</th>)}</tr></thead>
      <tbody>{children.length ? children : <tr><td className={`${td} text-slate-500`} colSpan={head.length}>{empty}</td></tr>}</tbody>
    </table>
  </div>
);

export const HubPage: React.FC = () => {
  const [state, setState] = useState<'loading' | 'login' | 'ready'>('loading');
  const [data, setData] = useState<DcHubViewData | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'staff' | 'moves'>('staff');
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

  if (state === 'loading') return <div className="p-6 text-xs text-slate-500">Đang tải...</div>;
  if (state === 'login' || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
        <form onSubmit={(e) => void login(e)} className={`${card} w-full max-w-sm p-6 space-y-4`}>
          <div className="text-lg font-bold text-[#10205E]">DC Hub | THE SUPRA</div>
          <FilterField label="Tên đăng nhập" className="w-full"><input className={FIELD} value={username} autoComplete="username" onChange={(e) => setUsername(e.target.value)} /></FilterField>
          <FilterField label="Mật khẩu" className="w-full"><input className={FIELD} type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} /></FilterField>
          {error && <div role="alert" className="text-xs text-red-700">{error}</div>}
          <button type="submit" className={BTN.primary} disabled={busy || !username || !password}>Đăng nhập</button>
        </form>
      </div>
    );
  }

  const hubId = data.hub.id;
  const stats = hubStats(data.staff, hubId, todayVn());
  const hubName = (id: number) => data.hubs.find((h) => h.id === id)?.name ?? '';
  const staff = staffOfHub(data.staff, hubId).filter((s) => !status || statusOf(s) === status);
  const moves = movementsOfHub(data.staff, hubId);
  const boxes: [string, number][] = [
    ['Đang làm', stats.active], ['Vào tuần này', stats.inWeek], ['Rời tuần này', stats.outWeek],
    ['Vào tháng này', stats.inMonth], ['Rời tháng này', stats.outMonth],
  ];
  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-[#10205E] text-white px-4 py-3 flex items-center justify-between gap-3">
        <div className="font-bold" data-no-i18n>{data.hub.name}</div>
        <button type="button" className={BTN.outlineSm} onClick={() => void logout()}>Đăng xuất</button>
      </header>
      <main className="max-w-6xl mx-auto p-4 space-y-3">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {boxes.map(([label, n]) => (
            <div key={label} className={`${card} p-3`}>
              <div className="text-xs text-slate-500">{label}</div>
              <div className="text-2xl font-bold tabular-nums">{n}</div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-1 border-b border-slate-200">
          <button type="button" className={subTab(tab === 'staff')} onClick={() => setTab('staff')}>Nhân sự</button>
          <button type="button" className={subTab(tab === 'moves')} onClick={() => setTab('moves')}>Biến động nhân sự</button>
        </div>
        {tab === 'staff' ? (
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
        ) : (
          <Table head={['Ngày', 'Biến động', 'Mã NV', 'Họ tên', 'Chi tiết']} empty="Chưa có biến động nào.">
            {moves.map((m) => (
              <tr key={`${m.kind}-${m.staff.id}`}>
                <td className={td}>{viDate(m.date)}</td>
                <td className={td}>{DC_MOVE_LABELS[m.kind]}</td>
                <td className={td} data-no-i18n>{m.staff.emp_code}</td>
                <td className={`${td} font-semibold`} data-no-i18n>{m.staff.full_name}</td>
                <td className={td} data-no-i18n>
                  {m.kind === 'resign' ? m.staff.end_reason
                    : m.kind === 'transfer_in' && m.other ? hubName(m.other.hub_id)
                    : m.kind === 'transfer_out' ? hubName(m.staff.hub_id)
                    : m.kind === 'promotion' && m.other ? `${m.other.position} → ${m.staff.position}`
                    : m.staff.position}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </main>
    </div>
  );
};
