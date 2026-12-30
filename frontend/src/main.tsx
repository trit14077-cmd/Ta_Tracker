import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { LangProvider } from './i18n.tsx';
import { hubSlugFromHost } from '../../shared/dcHub.ts';
import { OverlayHost } from './components/overlay.tsx';
import { installTableCopy } from './lib/tableCopy.ts';
import './index.css';

installTableCopy();
const root = createRoot(document.getElementById('root')!);
const show = (page: React.ReactNode) => root.render(<LangProvider>{page}<OverlayHost /></LangProvider>);

// Tên miền riêng của một DC (vd retailhungyen.…) mở thẳng trang hub thay cho app tuyển dụng.
if (hubSlugFromHost(window.location.hostname)) {
  document.title = 'DC Hub | THE SUPRA';
  void import('./components/HubPage.tsx').then(({ HubPage }) => show(<HubPage />));
} else {
  show(<App />);
}
