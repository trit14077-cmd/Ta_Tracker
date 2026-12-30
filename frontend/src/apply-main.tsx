import { createRoot } from 'react-dom/client';
import { PublicApplyForm } from './components/PublicApplyForm.tsx';
import { PublicJdPage } from './components/PublicJdPage.tsx';
import { applicationsService } from './services/applicationsService.ts';
import './index.css';

// Trang tuyển dụng công khai (M7-3; = apply-main.tsx hệ cũ). Mã TA lấy từ ?apply=... ('' = link chung). Gửi qua Edge `apply`.
// Có thêm ?jd=<mã trang> thì mở trang tuyển dụng của JD đó (0134).
const code = applicationsService.launchApplyCode();
const jd = applicationsService.launchJdCode();
createRoot(document.getElementById('root')!).render(jd ? <PublicJdPage code={code} jd={jd} /> : <PublicApplyForm code={code} />);
