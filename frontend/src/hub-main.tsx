import { createRoot } from 'react-dom/client';
import { HubPage } from './components/HubPage.tsx';
import { LangProvider } from './i18n.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <LangProvider>
    <HubPage />
  </LangProvider>,
);
