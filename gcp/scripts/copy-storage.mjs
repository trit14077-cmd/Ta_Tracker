#!/usr/bin/env node
// Tải toàn bộ file trong Supabase Storage (bucket interview-flow, ctv-docs) về thư mục tạm,
// kèm file .mime cho từng file (đúng cấu trúc functions/storage.ts đang đọc), rồi đối chiếu số file + dung lượng.
// Chỉ ĐỌC từ Supabase, không sửa/xóa gì ở production.
//
// Cách chạy (khóa lấy từ biến môi trường, KHÔNG dán vào chat, KHÔNG ghi vào file):
//   SB_URL=https://<project>.supabase.co SB_SERVICE_KEY=<service_role> node scripts/copy-storage.mjs <thư-mục-tạm>
// Chạy lại nhiều lần được: file đã có đúng dung lượng thì bỏ qua.
// Chỉ in số liệu thống kê, không in tên file (tên file có thể chứa tên người).
import { mkdir, writeFile, stat } from 'node:fs/promises'
import path from 'node:path'

const BUCKETS = ['interview-flow', 'ctv-docs']
const MAX_BYTES = 10 * 1024 * 1024 // storage.ts giới hạn 10 MiB mỗi file
const url = (process.env.SB_URL || '').replace(/\/+$/, '')
const key = process.env.SB_SERVICE_KEY || ''
const out = process.argv[2]
if (!url || !key || !out) {
  console.error('Thiếu SB_URL, SB_SERVICE_KEY hoặc thư mục tạm. Xem hướng dẫn đầu file.')
  process.exit(2)
}
const H = { Authorization: `Bearer ${key}`, apikey: key }
const enc = (p) => p.split('/').map(encodeURIComponent).join('/')

// Liệt kê đệ quy (API chỉ trả 1 cấp; mục không có id là thư mục).
async function listAll(bucket, prefix = '') {
  const files = []
  for (let offset = 0; ; offset += 100) {
    const r = await fetch(`${url}/storage/v1/object/list/${bucket}`, {
      method: 'POST',
      headers: { ...H, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix, limit: 100, offset, sortBy: { column: 'name', order: 'asc' } }),
    })
    if (!r.ok) throw new Error(`Liệt kê ${bucket} lỗi HTTP ${r.status}`)
    const rows = await r.json()
    for (const o of rows) {
      const full = prefix ? `${prefix}/${o.name}` : o.name
      if (o.id === null || o.id === undefined) files.push(...(await listAll(bucket, full)))
      else files.push({ name: full, size: Number(o.metadata?.size ?? 0), mime: o.metadata?.mimetype || 'application/octet-stream' })
    }
    if (rows.length < 100) break
  }
  return files
}

// Giống safePath() trong storage.ts: chặn đường dẫn lạ trước khi ghi ra đĩa.
const safe = (n) => n && !n.includes('\\') && !n.startsWith('/') && !n.includes('\0') && n.split('/').every((s) => s && s !== '.' && s !== '..')

let totalFiles = 0, totalBytes = 0, copied = 0, skipped = 0
const problems = []
for (const bucket of BUCKETS) {
  const list = await listAll(bucket)
  console.log(`[${bucket}] trên Supabase: ${list.length} file, ${list.reduce((s, f) => s + f.size, 0)} byte`)
  for (const f of list) {
    totalFiles++; totalBytes += f.size
    if (!safe(f.name)) { problems.push(`${bucket}: tên file không an toàn`); continue }
    if (f.size > MAX_BYTES) { problems.push(`${bucket}: file vượt 10 MiB (VM sẽ từ chối tải lên mới, file cũ vẫn đọc được)`) }
    const dest = path.join(out, bucket, ...f.name.split('/'))
    const have = await stat(dest).then((s) => s.size).catch(() => -1)
    if (have === f.size && f.size > 0) { skipped++; continue }
    const r = await fetch(`${url}/storage/v1/object/${bucket}/${enc(f.name)}`, { headers: H })
    if (!r.ok) { problems.push(`${bucket}: tải lỗi HTTP ${r.status}`); continue }
    const buf = Buffer.from(await r.arrayBuffer())
    if (buf.length !== f.size) { problems.push(`${bucket}: lệch dung lượng (${buf.length} ≠ ${f.size})`); continue }
    await mkdir(path.dirname(dest), { recursive: true })
    await writeFile(dest, buf)
    await writeFile(dest + '.mime', f.mime)
    copied++
  }
}
console.log(`Tổng: ${totalFiles} file, ${totalBytes} byte | mới tải ${copied}, đã có sẵn ${skipped}, lỗi ${problems.length}`)
for (const p of problems) console.log('  LỖI:', p)
process.exit(problems.length ? 1 : 0)
