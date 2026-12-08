#!/usr/bin/env node
// Đẩy file từ thư mục đã chép từ ổ VM (cấu trúc <bucket>/<đường dẫn> + file .mime) lên Supabase Storage.
// Không ghi đè: file đã có trên Supabase thì bỏ qua. Khóa lấy từ biến môi trường, không in ra, không in tên file.
//   SB_URL=https://<project>.supabase.co SB_SERVICE_KEY=... node scripts/copy-storage-back.mjs <thư-mục>
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

const BUCKETS = ['interview-flow', 'ctv-docs']
const url = (process.env.SB_URL || '').replace(/\/+$/, '')
const key = process.env.SB_SERVICE_KEY || ''
const root = process.argv[2]
if (!url || !key || !root) { console.error('Thiếu SB_URL, SB_SERVICE_KEY hoặc thư mục nguồn.'); process.exit(2) }
const enc = (p) => p.split('/').map(encodeURIComponent).join('/')

async function walk(dir, rel = '') {
  const out = []
  for (const e of await readdir(path.join(dir, rel), { withFileTypes: true }).catch(() => [])) {
    const r = rel ? `${rel}/${e.name}` : e.name
    if (e.isDirectory()) out.push(...(await walk(dir, r)))
    else if (!e.name.endsWith('.mime') && !e.name.endsWith('.part')) out.push(r)
  }
  return out
}

let up = 0, exists = 0, noMime = 0
const problems = []
for (const bucket of BUCKETS) {
  const files = await walk(path.join(root, bucket))
  console.log(`[${bucket}] trên VM: ${files.length} file`)
  for (const f of files) {
    const full = path.join(root, bucket, ...f.split('/'))
    const mime = (await readFile(full + '.mime', 'utf8').catch(() => '')).trim() || (noMime++, 'application/octet-stream')
    const body = await readFile(full)
    const r = await fetch(`${url}/storage/v1/object/${bucket}/${enc(f)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, apikey: key, 'Content-Type': mime, 'x-upsert': 'false' },
      body,
    })
    if (r.ok) { up++; continue }
    const t = await r.text()
    if (r.status === 409 || /Duplicate|already exists/i.test(t)) { exists++; continue }
    problems.push(`${bucket}: tải lên lỗi HTTP ${r.status}`)
  }
}
console.log(`Đã tải lên ${up}, đã có sẵn ${exists}, thiếu .mime ${noMime}, lỗi ${problems.length}`)
for (const p of problems) console.log('  LỖI:', p)
process.exit(problems.length ? 1 : 0)
