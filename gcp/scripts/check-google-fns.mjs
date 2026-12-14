#!/usr/bin/env node
// Thử 5 hàm cần khóa Google/Gemini qua API (VM hoặc bản gcp-test): drive-check, files, sheet-backup, brief-ai, hr-form.
// Mặc định CHỈ ĐỌC / chẩn đoán. Các bước có ghi phải bật bằng cờ riêng (xem dưới). Không in khóa, mật khẩu, tên file, nội dung hồ sơ.
//
// Biến môi trường (nhập vào terminal, KHÔNG dán vào chat):
//   API_BASE=https://gcp-test.ta-tracker.pages.dev   (hoặc https://recruitment.thesupra-masangroup.vn sau cutover)
//   ANON_KEY=<khóa anon công khai của bản đang thử>   TEST_USER=Admin   TEST_PASS=<mật khẩu>   (cần tài khoản Admin)
// Chạy:  node scripts/check-google-fns.mjs [cờ]
// Cờ (đều có GHI, chỉ bật khi hiểu rõ):
//   --drive-folders        files: tạo sẵn cây thư mục PIC trên Drive (op ensure_folders; chỉ tạo thư mục, không xóa gì)
//   --backup-write         sheet-backup: GHI ĐÈ tab "Hồ sơ" và "HR Info" trong GOOGLE_BACKUP_SHEET_ID (chỉ dùng với sheet thử!)
//   --hr-record=<id>       hr-form: đọc sheet trả lời của form cho hồ sơ <id> (chỉ đọc sheet, nhưng nên là hồ sơ DEMO)
//   --ai-record=<id>       brief-ai: gọi Gemini THẬT 1 lần cho hồ sơ <id> với nội dung CV giả (tốn 1 lượt/ngày của tài khoản thử)
import { usernameToEmail } from '../../supabase/functions/admin-users/logic.ts'

const B = (process.env.API_BASE || '').replace(/\/+$/, '')
const ANON = process.env.ANON_KEY || ''
const USER = process.env.TEST_USER || ''
const PASS = process.env.TEST_PASS || ''
if (!B || !ANON || !USER || !PASS) { console.error('Thiếu API_BASE, ANON_KEY, TEST_USER hoặc TEST_PASS (xem hướng dẫn đầu file).'); process.exit(2) }
const flag = (n) => process.argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`))
const val = (n) => { const a = flag(n); return a && a.includes('=') ? a.split('=')[1] : '' }

let pass = 0, fail = 0, skip = 0
const out = (kind, name, note = '') => { console.log(`${kind.padEnd(7)} ${name}${note ? ' – ' + note : ''}`); kind === 'ĐẠT' ? pass++ : kind === 'LỖI' ? fail++ : skip++ }
const call = async (path, { method = 'POST', token, body, headers = {} } = {}) => {
  const r = await fetch(B + path, {
    method,
    headers: { apikey: ANON, Authorization: `Bearer ${token ?? ANON}`, 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await r.text(); let j = null; try { j = JSON.parse(text) } catch { /* không phải JSON */ }
  return { s: r.status, j, isJson: j !== null }
}
const code = (r) => r.j?.error?.code || ''

// 0) Hàm sống + đăng nhập
const h = await call('/functions/v1/health', { method: 'GET' })
h.s === 200 ? out('ĐẠT', 'health', `${JSON.stringify(h.j).length > 0 ? 'có phản hồi' : ''}`) : out('LỖI', 'health', `HTTP ${h.s}`)
const lg = await call('/auth/v1/token?grant_type=password', { body: { email: usernameToEmail(USER), password: PASS } })
const tok = lg.j?.access_token
if (!tok) { out('LỖI', 'đăng nhập', `HTTP ${lg.s} – dừng`); process.exit(1) }
out('ĐẠT', 'đăng nhập')
const prof = await call(`/rest/v1/profiles?select=role&limit=1`, { method: 'GET', token: tok })
const isAdmin = prof.j?.[0]?.role === 'admin'
isAdmin ? out('ĐẠT', 'tài khoản là Admin') : out('LỖI', 'tài khoản KHÔNG phải Admin', 'drive-check/files/sheet-backup cần Admin')

// 1) brief-ai: status không gọi Gemini, cho biết đã có khóa chưa
{
  const r = await call('/functions/v1/brief-ai', { token: tok, body: { op: 'status' } })
  if (r.s !== 200) out('LỖI', 'brief-ai status', `HTTP ${r.s} ${code(r)}`)
  else if (!r.j.configured) out('LỖI', 'brief-ai', 'chưa có GEMINI_API_KEY trên VM (xem docker-compose / .env)')
  else out('ĐẠT', 'brief-ai status', `đã có khóa; enabled=${r.j.enabled}, còn ${r.j.remaining}/${r.j.limit} lượt hôm nay`)
  const rec = val('ai-record')
  if (!flag('ai-record')) out('BỎ QUA', 'brief-ai gọi Gemini thật', 'thêm --ai-record=<id hồ sơ DEMO>')
  else {
    const w = await call('/functions/v1/brief-ai', { token: tok, body: { op: 'write', record_id: Number(rec), cv: 'Ứng viên thử: 2 năm kinh nghiệm hỗ trợ khách hàng, thành thạo Excel.', notes: 'Kiểm tra kết nối Gemini.', confirmed: true } })
    w.s === 200 && w.j?.text ? out('ĐẠT', 'brief-ai gọi Gemini thật', `nhận ${String(w.j.text).length} ký tự`) : out('LỖI', 'brief-ai gọi Gemini thật', `HTTP ${w.s} ${code(w)}`)
  }
}

// 2) drive-check: chẩn đoán kết nối Drive (chỉ Admin)
{
  const r = await call('/functions/v1/drive-check', { token: tok, body: {} })
  if (r.s !== 200) out('LỖI', 'drive-check', `HTTP ${r.s} ${code(r)}`)
  else {
    for (const s of r.j.steps ?? []) out(s.ok ? 'ĐẠT' : 'LỖI', `drive-check bước "${s.step}"`, String(s.detail ?? '').slice(0, 120))
    if (!(r.j.steps ?? []).length) out(r.j.ok ? 'ĐẠT' : 'LỖI', 'drive-check')
  }
}

// 3) files: không có tham số thì phải báo lỗi dữ liệu (422) = hàm chạy và nhận diện đúng người dùng; --drive-folders mới đụng Drive
{
  const r = await call('/functions/v1/files', { token: tok, body: {} })
  ;[400, 422].includes(r.s) && r.isJson ? out('ĐẠT', 'files (hàm sống, kiểm tra tham số)', `HTTP ${r.s} ${code(r)}`) : out('LỖI', 'files', `HTTP ${r.s} ${code(r)}`)
  if (!flag('drive-folders')) out('BỎ QUA', 'files tạo thư mục Drive', 'thêm --drive-folders')
  else {
    const e = await call('/functions/v1/files', { token: tok, body: { op: 'ensure_folders' } })
    e.s === 200 ? out('ĐẠT', 'files ensure_folders', JSON.stringify(Object.keys(e.j ?? {}))) : out('LỖI', 'files ensure_folders', `HTTP ${e.s} ${code(e)} ${String(e.j?.error?.message ?? '').slice(0, 100)}`)
  }
}

// 4) sheet-backup: không token/không đăng nhập phải bị từ chối (hàm sống); --backup-write mới ghi sheet
{
  const r = await call('/functions/v1/sheet-backup', { body: {} })
  ;[401, 403].includes(r.s) ? out('ĐẠT', 'sheet-backup từ chối khi không xác thực', `HTTP ${r.s}`) : out('LỖI', 'sheet-backup phải từ chối khi không xác thực', `HTTP ${r.s} ${code(r)}`)
  if (!flag('backup-write')) out('BỎ QUA', 'sheet-backup ghi sheet', 'thêm --backup-write (GHI ĐÈ sheet sao lưu!)')
  else {
    const w = await call('/functions/v1/sheet-backup', { token: tok, body: {} })
    w.s === 200 ? out('ĐẠT', 'sheet-backup ghi sheet', `hồ sơ ${w.j?.records}, hr_info ${w.j?.hr_info}`) : out('LỖI', 'sheet-backup ghi sheet', `HTTP ${w.s} ${code(w)}`)
  }
}

// 5) hr-form: đọc sheet trả lời của Google Form
{
  if (!flag('hr-record')) out('BỎ QUA', 'hr-form đọc sheet trả lời', 'thêm --hr-record=<id hồ sơ DEMO>')
  else {
    const r = await call('/functions/v1/hr-form', { token: tok, body: { op: 'response', record_id: Number(val('hr-record')) } })
    r.s === 200 ? out('ĐẠT', 'hr-form response') : out('LỖI', 'hr-form response', `HTTP ${r.s} ${code(r)} ${String(r.j?.error?.message ?? '').slice(0, 100)}`)
  }
}

console.log(`\nTổng: ${pass} đạt, ${fail} lỗi, ${skip} bỏ qua`)
process.exit(fail ? 1 : 0)
