'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon, LoadingState, Logo, api } from '@/components/ui';
import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '@/lib/password-constants';
import './change-password.css';

export default function ChangePasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/auth/me')
      .then((user) => {
        if (!user.mustChangePassword) {
          router.replace('/portal');
          return;
        }
        setEmail(user.email);
        setLoading(false);
      })
      .catch((requestError) => {
        if (requestError.status === 401) router.replace('/login');
        else {
          setError(requestError.message || 'Could not verify your account.');
          setLoading(false);
        }
      });
  }, [router]);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await api('/api/auth/password/change', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      router.replace('/portal');
    } catch (requestError) {
      setError(requestError.message || 'Could not change your password.');
      setBusy(false);
    }
  }

  if (loading) return <LoadingState label="Preparing password change" />;

  return (
    <main className="password-change-shell">
      <section className="card password-change-card">
        <div className="password-change-brand"><Logo h={44} /><span>SECURE ACCOUNT SETUP</span></div>
        <div className="password-change-icon"><Icon n="lock" s={22} /></div>
        <p className="password-change-eyebrow">FIRST SIGN-IN</p>
        <h1>Choose a new password</h1>
        <p className="password-change-intro">
          The temporary password for <b>{email}</b> must be changed before you can access the workspace.
        </p>

        <form className="password-change-form" onSubmit={submit}>
          <label>
            Temporary password
            <input
              type="password"
              autoComplete="current-password"
              required
              maxLength={128}
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </label>
          <label>
            New password
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={MAX_PASSWORD_LENGTH}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              aria-describedby="password-requirement"
            />
          </label>
          <label>
            Confirm new password
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={MAX_PASSWORD_LENGTH}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </label>
          <p id="password-requirement" className="password-requirement">Use at least {MIN_PASSWORD_LENGTH} characters.</p>
          {error && <p className="err" role="alert">{error}</p>}
          <button className="btn primary full" type="submit" disabled={busy}>
            {busy ? 'Updating password…' : 'Update password and continue'}
          </button>
        </form>
      </section>
    </main>
  );
}
