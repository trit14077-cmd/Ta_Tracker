// Đổi mật khẩu cá nhân (mở từ menu tài khoản).
import React, { useState } from 'react';
import { authService } from '../../services/authService.ts';
import { Modal } from '../overlay.tsx';
import { Banner, Button, FIELD, LABEL } from '../ui.tsx';

export const PasswordDialog: React.FC<{ username: string; onClose: () => void }> = ({ username, onClose }) => {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (next.length < 8) { setError('Mật khẩu mới phải có ít nhất 8 ký tự.'); return; }
    if (next !== again) { setError('Mật khẩu xác nhận không khớp.'); return; }
    setSaving(true);
    try {
      await authService.changePassword(username, current, next);
      setDone(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể đổi mật khẩu.');
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <Modal title="Đổi mật khẩu cá nhân" size="sm" onClose={onClose} footer={<Button variant="primary" onClick={onClose} autoFocus>Đóng</Button>}>
        <Banner tone="success">Đã đổi mật khẩu. Lần đăng nhập sau dùng mật khẩu mới.</Banner>
      </Modal>
    );
  }
  return (
    <Modal
      title="Đổi mật khẩu cá nhân" size="sm" onClose={onClose} dismissable={!saving}
      footer={<><Button onClick={onClose} disabled={saving}>Hủy</Button><Button type="submit" form="pw-form" variant="primary" loading={saving}>Cập nhật mật khẩu</Button></>}
    >
      <form id="pw-form" onSubmit={submit} className="space-y-3.5">
        {error && <Banner tone="error">{error}</Banner>}
        <div><label htmlFor="pw-cur" className={LABEL}>Mật khẩu hiện tại</label><input id="pw-cur" type="password" required autoFocus autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={FIELD} /></div>
        <div><label htmlFor="pw-new" className={LABEL}>Mật khẩu mới (ít nhất 8 ký tự)</label><input id="pw-new" type="password" required autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={FIELD} /></div>
        <div><label htmlFor="pw-again" className={LABEL}>Nhập lại mật khẩu mới</label><input id="pw-again" type="password" required autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className={FIELD} /></div>
      </form>
    </Modal>
  );
};
