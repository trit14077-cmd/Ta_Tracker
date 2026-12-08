#!/usr/bin/env node
// Tạo GOOGLE_OAUTH_REFRESH_TOKEN mới. Chạy TRÊN MÁY BẠN (cần Node 18+), không chạy trên VM.
// Cần OAuth client loại "Desktop app" (xem docs/HUONG_DAN_TAO_KHOA_GOOGLE.md).
// Client ID/Secret nhập bằng ô ẩn. Token in ra màn hình của bạn, KHÔNG dán vào chat.
import http from 'node:http';
import { createInterface } from 'node:readline';
import { exec } from 'node:child_process';

const SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/spreadsheets',
];

function ask(question, hidden) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = (s) => { if (s.includes(question)) process.stdout.write(s); };
    }
    rl.question(question, (a) => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(a.trim()); });
  });
}

const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || await ask('Dán Client ID rồi Enter: ', false);
const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || await ask('Dán Client Secret rồi Enter (chữ không hiện): ', true);
if (!clientId || !clientSecret) { console.error('Thiếu Client ID hoặc Secret.'); process.exit(1); }

const server = http.createServer();
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const redirect = `http://127.0.0.1:${server.address().port}`;
const state = Math.random().toString(36).slice(2);

const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
  client_id: clientId, redirect_uri: redirect, response_type: 'code',
  scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', state,
});

console.log('\nMở trang này (nếu trình duyệt không tự mở), đăng nhập ĐÚNG tài khoản Google sở hữu thư mục Drive + Sheet:\n');
console.log(url + '\n');
exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`);

const code = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Hết 5 phút chưa thấy đăng nhập.')), 5 * 60 * 1000);
  server.on('request', (req, res) => {
    const u = new URL(req.url, redirect);
    if (u.searchParams.get('state') !== state && u.searchParams.get('code')) { res.end('Sai state.'); return; }
    const c = u.searchParams.get('code'); const err = u.searchParams.get('error');
    if (!c && !err) { res.end(); return; }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(c ? '<h3>Xong. Quay lại cửa sổ lệnh, đóng tab này.</h3>' : `<h3>Lỗi: ${err}</h3>`);
    clearTimeout(timer);
    c ? resolve(c) : reject(new Error('Google trả lỗi: ' + err));
  });
}).finally(() => server.close());

const r = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirect, grant_type: 'authorization_code' }),
});
const j = await r.json().catch(() => ({}));
if (!r.ok || !j.refresh_token) {
  console.error('\nKHÔNG lấy được refresh token:', j.error || r.status, j.error_description || '');
  console.error('Gợi ý: thu hồi quyền cũ của app ở https://myaccount.google.com/permissions rồi chạy lại.');
  process.exit(1);
}
const got = (j.scope || '').split(' ').map((s) => s.replace('https://www.googleapis.com/auth/', ''));
console.log('\nQuyền đã cấp:', got.join(', '));
for (const need of ['drive', 'spreadsheets']) if (!got.includes(need)) console.log(`CẢNH BÁO: thiếu quyền ${need} (bạn đã bỏ tick trên trang đồng ý?).`);
console.log('\n===== GOOGLE_OAUTH_REFRESH_TOKEN (copy dòng dưới, KHÔNG dán vào chat, KHÔNG chụp màn hình) =====');
console.log(j.refresh_token);
console.log('=====\nXong. Dán nó vào ô hỏi của scripts/set-google-keys.sh trên VM.');
