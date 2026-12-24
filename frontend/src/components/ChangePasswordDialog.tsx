import { useState, type FormEvent } from 'react';
import { api } from '../services/api';
import { Button, ErrorMessage } from './ui';

export default function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change the password.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="modal modal-narrow" role="dialog" aria-modal="true" aria-labelledby="change-password-title">
      <div className="modal-heading"><div><p className="eyebrow">ACCOUNT SECURITY</p><h2 id="change-password-title">Change password</h2></div><button className="close-button" aria-label="Close" onClick={onClose}>×</button></div>
      {saved ? <><div className="alert alert-success" role="status">Your password has been updated.</div><div className="modal-actions"><Button onClick={onClose}>Done</Button></div></> : <form className="modal-form" onSubmit={submit}>
        <label>Current password<input type="password" autoComplete="current-password" minLength={1} maxLength={72} required value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} /></label>
        <label>New password<input type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={newPassword} onChange={event => setNewPassword(event.target.value)} /><small className="field-help">Use at least 8 characters.</small></label>
        <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} /></label>
        {error && <ErrorMessage message={error} />}
        <div className="modal-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={busy}>{busy ? 'Updating...' : 'Update password'}</Button></div>
      </form>}
    </section>
  </div>;
}
