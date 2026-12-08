// E2E tối thiểu trên stack local: GoTrue → admin-users → records-save → PostgREST (RLS theo PIC) → RPC.
// Dùng: node scripts/e2e.mjs   (đọc .env; tạo user admin thử `e2e_admin` nếu chưa có; KHÔNG in khóa)
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n').filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const B = env.API_EXTERNAL_URL, ANON = env.ANON_KEY, SVC = env.SERVICE_ROLE_KEY;
const sh = (cmd) => execFileSync('docker', ['compose', 'exec', '-T', 'db', 'psql', '-U', 'postgres', '-tAc', cmd], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }).trim();
let okN = 0, badN = 0;
const check = (name, cond, extra = '') => { cond ? okN++ : badN++; console.log(`${cond ? 'ĐẠT   ' : 'LỖI   '} ${name}${extra ? ' – ' + extra : ''}`); };
const call = async (path, { method = 'GET', token, body, key = ANON } = {}) => {
  const r = await fetch(B + path, { method, headers: { apikey: key, Authorization: `Bearer ${token ?? key}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch { /* rỗng */ }
  return { s: r.status, j };
};
const login = async (email, password) => (await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })).j?.access_token;

// 0) admin thử
const AE = 'e2e_admin@ta.supra.internal', PW = 'E2e-Admin-Pass-1';
if (!sh(`select 1 from public.profiles where username='e2e_admin'`)) {
  sh(`delete from auth.users where email='${AE}'`);
  const c = await call('/auth/v1/admin/users', { method: 'POST', key: SVC, body: { email: AE, password: PW, email_confirm: true } });
  if (!c.j?.id) { console.log('GoTrue admin create lỗi', c.s, JSON.stringify(c.j).slice(0, 200)); process.exit(1); }
  sh(`insert into public.profiles(id,username,full_name,role) values ('${c.j.id}','e2e_admin','E2E Admin','admin')`);
}
const adm = await login(AE, PW);
check('đăng nhập admin', !!adm);

// 1) admin-users tạo 2 TA
const mk = async (u, pic) => (await call('/functions/v1/admin-users', { method: 'POST', token: adm, body: { op: 'create', username: u, full_name: u, role: 'pic', pic_code: pic, temp_password: 'Temp-Pass-123' } }));
for (const [u, p] of [['e2e_ta1', 'TA1-Phat'], ['e2e_ta2', 'TA2-Hien']]) {
  const r = await mk(u, p); check(`admin-users tạo ${u}`, r.s === 201 || r.s === 409, `HTTP ${r.s}`);
}
const t1 = await login('e2e_ta1@ta.supra.internal', 'Temp-Pass-123'), t2 = await login('e2e_ta2@ta.supra.internal', 'Temp-Pass-123');
check('TA đăng nhập bằng mật khẩu tạm', !!t1 && !!t2);

// 2) records-save tạo hồ sơ (TA1)
const rid = crypto.randomUUID();
const V = { candidate_code: 'E2E' + Date.now().toString().slice(-6), full_name: 'E2E Ứng viên', phone: '0900000001', pic: 'TA1-Phat', position: 'Nhân viên Kho', site: 'DC Hưng Yên', sub_source: 'Facebook Ads', gender: 'Nam', birth: '15/01/1995', region: 'Miền Bắc', location: 'Hưng Yên' };
const create = await call('/functions/v1/records-save', { method: 'POST', token: t1, body: { op: 'create', client_request_id: rid, values: V } });
check('records-save create', create.s === 200 || create.s === 201, `HTTP ${create.s} ${create.j?.error?.code ?? ''} ${JSON.stringify(create.j?.error?.fields ?? '').slice(0, 1500)}`);
const id = create.j?.record?.id ?? create.j?.id;
if (id) {
  // Lưu ý: client_request_id chỉ có trong API_SPEC, code chưa dùng → không kiểm idempotent (hành vi giống bản Supabase).
  // 3) RLS: TA1 thấy, TA2 không thấy, admin thấy
  const q = (t) => call(`/rest/v1/recruitment_records?select=id&id=eq.${id}`, { token: t });
  check('RLS: TA1 thấy hồ sơ của mình', (await q(t1)).j?.length === 1);
  check('RLS: TA2 KHÔNG thấy hồ sơ của TA1', (await q(t2)).j?.length === 0);
  check('RLS: admin thấy', (await q(adm)).j?.length === 1);
  // 4) patch + xung đột phiên bản
  const ver = create.j?.record?.row_version ?? 1;
  const p1 = await call('/functions/v1/records-save', { method: 'POST', token: t1, body: { op: 'patch', id, expected_version: ver, changes: { address: 'e2e-1' } } });
  check('records-save patch', p1.s === 200, `HTTP ${p1.s} ${p1.j?.error?.code ?? ''}`);
  const p2 = await call('/functions/v1/records-save', { method: 'POST', token: t1, body: { op: 'patch', id, expected_version: ver, changes: { address: 'e2e-2' } } });
  check('xung đột phiên bản → 409', p2.s === 409, `HTTP ${p2.s}`);
  const ar = await call('/functions/v1/records-save', { method: 'POST', token: t2, body: { op: 'archive', id, expected_version: ver + 1 } });
  check('TA2 không archive được hồ sơ của TA1', ar.s === 404 || ar.s === 403, `HTTP ${ar.s}`);
}
// 5) RPC báo cáo & lịch sử audit
const rep = await call('/rest/v1/rpc/report_totals', { method: 'POST', token: adm, body: {} });
check('rpc report_totals', rep.s === 200 && Array.isArray(rep.j));
check('audit_logs có ghi', Number(sh("select count(*) from public.audit_logs")) > 0);

// 6) Storage trên ổ VM
const SU = '/functions/v1/storage';
const raw = (path, { method = 'GET', token, type, body } = {}) => fetch(B + path, { method, headers: { apikey: ANON, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(type ? { 'content-type': type } : {}) }, body });
const fname = `e2e-${Date.now()}.txt`, bytes = 'xin chào e2e';
const up = (t, b, n, type = 'text/plain') => raw(`${SU}/object/${b}/${n}`, { method: 'PUT', token: t, type, body: bytes });
check('storage: admin tải lên interview-flow', (await up(adm, 'interview-flow', fname)).status === 200);
check('storage: tải trùng tên → 409', (await up(adm, 'interview-flow', fname)).status === 409);
check('storage: TA KHÔNG được tải lên interview-flow', (await up(t1, 'interview-flow', 'ta-' + fname)).status === 403);
check('storage: sai loại file → 415', (await up(adm, 'interview-flow', 'x.exe', 'application/x-msdownload')).status === 415);
check('storage: path traversal bị chặn', [400, 404].includes((await up(adm, 'interview-flow', '..%2F..%2Fetc%2Fx')).status));
check('storage: không đăng nhập → 401', (await raw(`${SU}/object/interview-flow/${fname}`, { method: 'PUT', type: 'text/plain', body: bytes })).status === 401);
const sign = (t, b, p) => call(`${SU}/sign`, { method: 'POST', token: t, body: { bucket: b, path: p, expires: 60, download: 'Tên file.txt' } });
const sg = await sign(t1, 'interview-flow', fname);
check('storage: TA xin link ký để đọc', sg.s === 200 && !!sg.j?.signedUrl);
const dl = await fetch(sg.j.signedUrl);
check('storage: tải về đúng nội dung + tên', (await dl.text()) === bytes && /filename\*=UTF-8''/.test(dl.headers.get('content-disposition') ?? ''));
check('storage: sửa token → 403', (await fetch(sg.j.signedUrl.slice(0, -3) + 'abc')).status === 403);
check('storage: dùng token cho file khác → 403', (await fetch(sg.j.signedUrl.replace(fname, 'khac.txt'))).status === 403);
const ctvPath = `1/e2e-${Date.now()}.txt`;
check('storage: ctv-docs admin tải lên', (await up(adm, 'ctv-docs', ctvPath)).status === 200);
check('storage: ctv-docs TA không có quyền ký link', (await sign(t2, 'ctv-docs', ctvPath)).s === 403);
check('storage: TA không xóa được', (await raw(`${SU}/object/interview-flow/${fname}`, { method: 'DELETE', token: t1 })).status === 403);
check('storage: admin xóa', (await raw(`${SU}/object/interview-flow/${fname}`, { method: 'DELETE', token: adm })).status === 200);
check('storage: sau xóa, link ký → 404', (await fetch(sg.j.signedUrl)).status === 404);
await raw(`${SU}/object/ctv-docs/${ctvPath}`, { method: 'DELETE', token: adm });

console.log(`\n${okN} đạt, ${badN} lỗi`);
process.exit(badN ? 1 : 0);
