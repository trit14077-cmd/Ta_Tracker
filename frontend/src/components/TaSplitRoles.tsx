// Phân quyền chia target theo miền (0096). Chỉ admin; lưu vào ta_split_settings.data.splitters.
import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { EmptyRow } from './EmptyState.tsx';
import { BTN } from './ui.tsx';
import { taSplitService } from '../services/taSplitService.ts';
import { userAdminService } from '../services/userAdminService.ts';
import type { UserProfile } from '../services/authService.ts';

const REGIONS = ['Miền Bắc', 'Miền Trung', 'Miền Nam'];
type Person = { username: string; regions: string[] };
const norm = (s: string) => s.trim().toLowerCase();

export const TaSplitRoles: React.FC = () => {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let dead = false;
    Promise.all([taSplitService.loadSettings(), userAdminService.listUsers()]).then(([settings, list]) => {
      if (dead) return;
      const map = new Map<string, Person>();
      for (const s of settings.splitters) {
        const p = map.get(norm(s.username)) ?? { username: s.username.trim(), regions: [] };
        if (!p.regions.includes(s.region)) p.regions.push(s.region);
        map.set(norm(s.username), p);
      }
      setUsers(list);
      setPeople([...map.values()]);
    }, (e) => { if (!dead) setError(e instanceof Error ? e.message : String(e)); });
    return () => { dead = true; };
  }, []);

  const change = (next: Person[]) => { setPeople(next); setMsg(''); };
  const toggle = (i: number, region: string) => change((people ?? []).map((p, j) => (j !== i ? p : {
    ...p, regions: p.regions.includes(region) ? p.regions.filter((r) => r !== region) : [...p.regions, region],
  })));

  const save = async () => {
    if (!people) return;
    setBusy(true);
    setError('');
    setMsg('');
    try {
      // Đọc lại cấu hình ngay trước khi ghi, chỉ thay danh sách người được chia.
      const settings = await taSplitService.loadSettings();
      await taSplitService.saveSettings({ ...settings, splitters: people.flatMap((p) => p.regions.map((region) => ({ username: p.username, region }))) });
      setPeople(people.filter((p) => p.regions.length > 0));
      setMsg('Đã lưu phân quyền chia.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!people) return error ? <p className="text-xs text-red-700">{error}</p> : <p className="text-xs text-slate-500">Đang tải...</p>;

  const taken = new Set(people.map((p) => norm(p.username)));
  const addable = users.filter((u) => u.active && u.role !== 'admin' && !taken.has(norm(u.username)));
  const nameOf = (username: string) => users.find((u) => norm(u.username) === norm(username))?.full_name ?? '';

  return (
    <div className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm p-4 space-y-3 max-w-3xl">
      <div>
        <h3 className="text-sm font-semibold text-slate-800">Ai được chia target miền nào</h3>
        <p className="text-xs text-slate-500 mt-1">Tick miền để cho chia tay, bỏ tick để thu lại. Một người có thể chia nhiều miền. Admin luôn chia được mọi miền.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-slate-500 border-b border-[#E6EAF1]">
              <th className="text-left font-medium py-2">Người</th>
              {REGIONS.map((r) => <th key={r} className="font-medium py-2 px-2 whitespace-nowrap" data-no-i18n>{r}</th>)}
              <th className="w-9" />
            </tr>
          </thead>
          <tbody>
            {people.map((p, i) => (
              <tr key={p.username} className="border-b border-[#F0F3F8]">
                <td className="py-1.5" data-no-i18n>
                  <span className="text-slate-800">{nameOf(p.username) || p.username}</span>
                  <span className="ml-2 text-xs text-slate-400">{p.username}</span>
                </td>
                {REGIONS.map((r) => (
                  <td key={r} className="text-center">
                    <label className="inline-flex items-center justify-center w-10 h-10 cursor-pointer">
                      <input type="checkbox" className="w-4 h-4 accent-[#10205E]" aria-label={`${p.username} ${r}`} checked={p.regions.includes(r)} onChange={() => toggle(i, r)} />
                    </label>
                  </td>
                ))}
                <td>
                  <button type="button" aria-label="Xóa dòng" className="p-2" onClick={() => change(people.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4 text-slate-400 hover:text-red-600" /></button>
                </td>
              </tr>
            ))}
            {people.length === 0 && <EmptyRow colSpan={REGIONS.length + 2} title="Chưa giao cho ai" />}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Plus className="w-4 h-4 text-slate-400" />
        <select className="h-9 px-2.5 text-sm border border-[#D5DBE6] rounded-lg bg-white" value="" aria-label="Thêm người"
          onChange={(e) => { if (e.target.value) change([...people, { username: e.target.value, regions: [] }]); }}>
          <option value="">Thêm người...</option>
          {addable.map((u) => <option key={u.id} value={u.username} data-no-i18n>{u.full_name ? `${u.full_name} (${u.username})` : u.username}</option>)}
        </select>
        <button type="button" className={`${BTN.outline} ml-auto`} disabled={busy} onClick={() => void save()}>Lưu phân quyền</button>
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
      {msg && <p className="text-xs text-emerald-700">{msg}</p>}
    </div>
  );
};
