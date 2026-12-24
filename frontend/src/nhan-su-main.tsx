import { createRoot } from 'react-dom/client';
import { PublicHrForm } from './components/PublicHrForm.tsx';
import './index.css';

// Form thông tin nhân sự ứng viên tự điền (0107), mở bằng link riêng ?k=<mã>, không đăng nhập. Gửi qua Edge `hr-form`.
const token = new URLSearchParams(window.location.search).get('k') ?? '';
createRoot(document.getElementById('root')!).render(<PublicHrForm token={token} />);
