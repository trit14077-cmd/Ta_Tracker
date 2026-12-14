// Nhúng logo, ảnh đầu trang và icon của app vào template.html -> index.html (1 file, gửi đi mở được ngay).
const fs = require('fs');
const front = __dirname + '/../../frontend/';
const uri = (file, type) => `data:image/${type};base64,` + fs.readFileSync(front + 'src/assets/' + file).toString('base64');
const node = (name) => {
  let src = fs.readFileSync(front + 'node_modules/lucide-react/dist/esm/icons/' + name + '.js', 'utf8');
  const alias = src.match(/from '\.\/(.+?)\.js'/);
  if (!src.includes('__iconNode = ') && alias) return node(alias[1]);
  const list = eval(src.match(/__iconNode = (\[[\s\S]*?\]);/)[1]);
  return list.map(([tag, a]) => `<${tag} ${Object.entries(a).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
};
let html = fs.readFileSync(__dirname + '/template.html', 'utf8');
const names = ['layout-dashboard', 'users', 'list-todo', 'calendar-days', 'clipboard-check', 'target', 'briefcase-business', 'clipboard-list',
  'workflow', 'building-2', 'armchair', 'gift', 'handshake', 'chart-column', 'trending-up', 'file-spreadsheet', 'list-filter', 'shield-alert',
  'history', 'shield-check', 'book-open', 'life-buoy', 'arrow-left-right', 'award', 'arrow-up-down', 'chevron-down', 'menu', 'bell'];
const icons = Object.fromEntries(names.map((n) => [n, node(n)]));
const svg = (n) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icons[n]}</svg>`;
html = html.replace('__ICONS__', JSON.stringify(icons)).replace(/__IC_([a-z]+)__/g, (_, n) => svg(n))
  .replaceAll('__LOGO__', uri('the-supra-logo.png', 'png')).replaceAll('__HERO__', uri('supra-building.jpg', 'jpeg'));
html = html.replace('__LANG__', () => fs.readFileSync(__dirname + '/lang.js', 'utf8'));
fs.writeFileSync(__dirname + '/index.html', html);
