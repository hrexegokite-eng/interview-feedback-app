'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Av, Icon, LoadingState, Logo, api, fmt } from '@/components/ui';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@/lib/password-constants';
import FeedbackForms from './FeedbackForms';

const MODULE_NAMES = {
  'interview-feedback': 'Interview Feedback',
  'exit-form': 'Exit Form',
  hrops: 'HROps',
  'employee-directory': 'Employee Directory',
  'team-chat': 'Team Chat',
  recruitment: 'Recruitment',
};

function formatStorage(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return 'Unavailable';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1000 && unitIndex < units.length - 1) {
    value /= 1000;
    unitIndex += 1;
  }
  const digits = value < 10 && unitIndex > 0 ? 2 : value < 100 && unitIndex > 0 ? 1 : 0;
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value)} ${units[unitIndex]}`;
}

export default function SuperAdmin() {
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [data, setData] = useState(null);
  const [email, setEmail] = useState('');
  const [customEmail, setCustomEmail] = useState('');
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [tab, setTab] = useState('settings');
  const [expandedAdmin, setExpandedAdmin] = useState('');

  const load = useCallback(async () => {
    try {
      const currentUser = await api('/api/auth/me');
      if (currentUser.role !== 'superadmin') {
        router.replace('/portal');
        return;
      }
      setMe(currentUser);
      setData(await api('/api/super-admin'));
      setError('');
    } catch (loadError) {
      if (loadError.status === 401) router.replace('/login');
      else setError(loadError.message || 'Unable to load super admin settings.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (tab === 'storage') load();
  }, [tab, load]);

  async function addAdmin(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api('/api/super-admin', { method: 'POST', body: { email } });
      setEmail('');
      setMessage('Google sign-in enabled for this email.');
      await load();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  }

  async function createPasswordUser(event) {
    event.preventDefault();
    const existingAccount = data?.admins.find((account) => account.email === customEmail.trim().toLowerCase());
    if (existingAccount?.has_password
      && !window.confirm(`Reset the password for ${existingAccount.email}? They will need to change it at their next sign-in.`)) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api('/api/super-admin/users', {
        method: 'POST',
        body: { email: customEmail, password: temporaryPassword },
      });
      setCustomEmail('');
      setTemporaryPassword('');
      setMessage(`Password login set for ${customEmail}. Give the user the temporary password; they must change it at first sign-in.`);
      await load();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeAdmin(targetEmail) {
    if (!window.confirm(`Remove admin access for ${targetEmail}?`)) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api('/api/super-admin', { method: 'DELETE', body: { email: targetEmail } });
      setMessage(`Admin access removed for ${targetEmail}.`);
      await load();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  }

  async function setModule(key, enabled) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api('/api/super-admin', { method: 'PATCH', body: { key, enabled } });
      setMessage(`${MODULE_NAMES[key]} ${enabled ? 'enabled' : 'disabled'}.`);
      await load();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  }

  async function setAdminModule(admin, key, enabled) {
    const assigned = new Set(admin.modules || []);
    if (enabled) assigned.add(key);
    else assigned.delete(key);
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api('/api/super-admin', {
        method: 'PATCH',
        body: { email: admin.email, modules: [...assigned] },
      });
      setMessage(`Module access updated for ${admin.email}.`);
      await load();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  }

  async function setAdminManager(admin, managerEmail) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api('/api/super-admin', {
        method: 'PATCH',
        body: { email: admin.email, managerEmail: managerEmail || null },
      });
      setMessage(`Manager updated for ${admin.email}.`);
      await load();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
  }

  if (loading) {
    return <LoadingState label="Loading super admin panel" />;
  }

  const storage = data?.storage;
  const hasFixedCapacity = storage?.capacityType === 'fixed' && storage.limitBytes > 0;
  const storagePercent = hasFixedCapacity
    ? (storage.usedBytes / storage.limitBytes) * 100
    : null;
  const storageProgress = storagePercent === null ? 0 : Math.min(Math.max(storagePercent, 0), 100);
  const storageColor = storagePercent >= 90 ? 'var(--no)' : storagePercent >= 75 ? 'var(--hd)' : 'var(--acc)';
  const storageRemaining = hasFixedCapacity
    ? Math.max(storage.limitBytes - storage.usedBytes, 0)
    : null;

  return (
    <div className="page-shell">
      <div className="shell-panel workspace-panel">
        <div className="bar">
          <div className="brand" style={{ margin: 0, gap: 14 }}>
            <Logo h={44} />
            <span style={{ fontWeight: 600, fontSize: 15, borderLeft: '1px solid var(--line)', paddingLeft: 14 }}>Super Admin</span>
          </div>
          <div className="me">
            <Av name={me?.name || me?.email} small />
            <span>{me?.email}</span>
            <button className="btn ghost" onClick={() => router.push('/portal')}>Workspace</button>
            <button className="btn ghost" onClick={logout}>Sign out</button>
          </div>
        </div>

        <div className="super-admin-heading">
          <div>
            <h1 style={{ margin: 0, fontSize: 25 }}>Workspace administration</h1>
            <p className="sm mut" style={{ marginTop: 6 }}>Manage workspace access, SBU-specific feedback forms, and recent activity.</p>
            <p className="sm mut" style={{ marginTop: 4 }}>
              {data?.counts.candidates ?? 0} candidate records · {data?.counts.onboarding ?? 0} onboarded
            </p>
          </div>
          <button className="btn primary" onClick={() => router.push('/admin')}><Icon n="user" s={15} />Manage candidates</button>
        </div>

        {error && <p className="err" role="alert">{error}</p>}
        {message && <p className="sm" role="status" style={{ color: 'var(--ok)', marginBottom: 14 }}>{message}</p>}

        <div className="seg" role="tablist" aria-label="Super admin sections" style={{ marginBottom: 18 }}>
          <button role="tab" aria-selected={tab === 'settings'} onClick={() => setTab('settings')}>Workspace settings</button>
          <button role="tab" aria-selected={tab === 'forms'} onClick={() => setTab('forms')}>Feedback forms</button>
          <button role="tab" aria-selected={tab === 'storage'} onClick={() => setTab('storage')}>Database storage</button>
        </div>

        {tab === 'forms' && <FeedbackForms />}

        {tab === 'storage' && (
          <section className="card database-storage">
            <div>
              <h2>Database storage</h2>
              <p className="sm mut">
                Current database size and Neon {storage?.planName ? `${storage.planName} plan` : 'plan'} capacity.
              </p>
            </div>
            <div className="storage-metrics">
              <div className="storage-metric">
                <span className="sm mut">Used</span>
                <strong>{formatStorage(storage?.usedBytes)}</strong>
              </div>
              <div className="storage-metric">
                <span className="sm mut">Neon capacity</span>
                <strong>
                  {hasFixedCapacity
                    ? formatStorage(storage.limitBytes)
                    : storage?.capacityType === 'usage-based'
                      ? 'No hard cap'
                      : 'Unavailable'}
                </strong>
              </div>
              <div className="storage-metric">
                <span className="sm mut">{storagePercent !== null && storagePercent > 100 ? 'Over capacity' : 'Available'}</span>
                <strong>
                  {storagePercent === null
                    ? storage?.capacityType === 'usage-based' ? 'Usage-based' : '—'
                    : storagePercent > 100
                      ? formatStorage(storage.usedBytes - storage.limitBytes)
                      : formatStorage(storageRemaining)}
                </strong>
              </div>
            </div>
            {storagePercent !== null && (
              <>
                <div
                  className="storage-meter"
                  role="progressbar"
                  aria-label="Database storage used"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(storageProgress)}
                  aria-valuetext={`${formatStorage(storage.usedBytes)} of ${formatStorage(storage.limitBytes)} used`}
                >
                  <span style={{ width: `${storageProgress}%`, background: storageColor }} />
                </div>
                <p className="sm mut storage-caption">
                  {storagePercent.toFixed(1)}% of Neon project capacity used.
                </p>
              </>
            )}
            {storage?.capacityError ? (
              <p className="storage-warning" role="alert">{storage.capacityError}</p>
            ) : storage?.capacityType === 'usage-based' ? (
              <p className="sm mut storage-caption">
                Neon {storage.planName} storage is usage-based and has no fixed project capacity.
              </p>
            ) : !hasFixedCapacity ? (
              <p className="sm mut storage-caption">
                Add a read-access Neon API key and project ID to the server environment to load this project&apos;s plan capacity.
              </p>
            ) : null}
          </section>
        )}

        {tab === 'settings' && <>
        <div className="split">
          <section className="card">
            <h2>Admin access</h2>
            <p className="sm mut">Allow Google accounts or create email-and-password users. Allocate modules and set HROps reporting managers for ticket work allocation.</p>
            <div className="super-admin-account-forms">
              <form className="super-admin-account-form" onSubmit={addAdmin}>
                <h3>Allow Google sign-in</h3>
                <p className="sm mut">The user must have a Google account with this email.</p>
                <div className="super-admin-account-fields">
                  <input aria-label="Google account email address" type="email" required maxLength={254} placeholder="name@company.com" value={email} onChange={(event) => setEmail(event.target.value)} />
                  <button className="btn ghost" type="submit" disabled={busy}>Add email</button>
                </div>
              </form>
              <form className="super-admin-account-form" onSubmit={createPasswordUser}>
                <h3>Create password login</h3>
                <p className="sm mut">Set an email ID and temporary password. Users must change it at first sign-in; existing password logins will be reset.</p>
                <div className="super-admin-account-fields">
                  <input aria-label="Custom user email address" type="email" required maxLength={254} placeholder="user@company.com" value={customEmail} onChange={(event) => setCustomEmail(event.target.value)} />
                  <input aria-label="Temporary password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} maxLength={MAX_PASSWORD_LENGTH} placeholder={`Temporary password (${MIN_PASSWORD_LENGTH}+ characters)`} value={temporaryPassword} onChange={(event) => setTemporaryPassword(event.target.value)} />
                  <button className="btn primary" type="submit" disabled={busy}>Create user</button>
                </div>
              </form>
            </div>
            <div>
              {data?.admins.map((admin) => (
                <div key={admin.email}>
                  <div className="row">
                    <Av name={admin.email} small />
                    <div className="grow">
                      <b>{admin.email}</b>
                      <div className="sm mut">
                        {admin.role === 'superadmin' ? 'Super admin' : 'Admin'}
                        {admin.role !== 'superadmin' && ` · ${admin.has_password ? 'Email + password' : 'Google sign-in'}`}
                        {admin.must_change_password ? ' · Temporary password change required' : ''}
                        {admin.manager_email ? ` · Reports to ${admin.manager_email}` : ''}
                        {' · Added '}{fmt(admin.created_at)}
                      </div>
                    </div>
                    {admin.role === 'admin' && (
                      <button
                        className="btn ghost"
                        disabled={busy}
                        aria-expanded={expandedAdmin === admin.email}
                        onClick={() => setExpandedAdmin(expandedAdmin === admin.email ? '' : admin.email)}
                      >
                        {expandedAdmin === admin.email ? 'Hide details' : 'Manage access'}
                      </button>
                    )}
                    {admin.role !== 'superadmin' && (
                      <button className="btn ghost danger" disabled={busy} onClick={() => removeAdmin(admin.email)}>Remove</button>
                    )}
                  </div>
                  {admin.role === 'admin' && expandedAdmin === admin.email && (
                    <div style={{ margin: '0 0 12px 42px', padding: 12, border: '1px solid var(--line)', borderRadius: 10 }}>
                      <label className="row" style={{ cursor: 'default' }}>
                        <span className="grow">
                          <b>Reports to</b>
                          <span className="sm mut" style={{ display: 'block' }}>Managers can track tickets created or assigned within their reporting chain.</span>
                        </span>
                        <select
                          aria-label={`Select manager for ${admin.email}`}
                          value={admin.manager_email || ''}
                          disabled={busy}
                          onChange={(event) => setAdminManager(admin, event.target.value)}
                          style={{ width: 'auto', minWidth: 200, maxWidth: '100%' }}
                        >
                          <option value="">No manager</option>
                          {data?.admins
                            .filter((candidate) => candidate.email !== admin.email
                              && (candidate.role === 'superadmin' || candidate.modules?.includes('hrops')))
                            .map((candidate) => (
                              <option key={candidate.email} value={candidate.email}>{candidate.email}</option>
                            ))}
                        </select>
                      </label>
                      <p className="sm mut" style={{ margin: '0 0 8px' }}>Choose which active workspace modules this admin can use.</p>
                      {data?.modules.map((module) => (
                        <label key={module.key} className="row" style={{ cursor: 'pointer' }}>
                          <span className="grow">
                            <b>{MODULE_NAMES[module.key] || module.key}</b>
                            <span className="sm mut" style={{ display: 'block' }}>
                              {module.key === 'hrops' ? 'Includes FNF and Payslip Generator · ' : ''}
                              {module.enabled ? 'Workspace active' : 'Disabled workspace-wide'}
                            </span>
                          </span>
                          <input
                            type="checkbox"
                            checked={(admin.modules || []).includes(module.key)}
                            disabled={busy}
                            onChange={(event) => setAdminModule(admin, module.key, event.target.checked)}
                            aria-label={`${admin.modules?.includes(module.key) ? 'Remove' : 'Grant'} ${MODULE_NAMES[module.key] || module.key} access for ${admin.email}`}
                            style={{ width: 20, height: 20, accentColor: 'var(--acc)' }}
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <h2>Active workspace modules</h2>
            <p className="sm mut">Enabled modules appear on the workspace portal.</p>
            <div style={{ marginTop: 14 }}>
              {data?.modules.map((module) => (
                <label key={module.key} className="row" style={{ cursor: 'pointer' }}>
                  <span className="grow">
                    <b>{MODULE_NAMES[module.key] || module.key}</b>
                    <span className="sm mut" style={{ display: 'block' }}>{module.enabled ? 'Visible on the portal' : 'Hidden from the portal'}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={module.enabled}
                    disabled={busy}
                    onChange={(event) => setModule(module.key, event.target.checked)}
                    aria-label={`${module.enabled ? 'Disable' : 'Enable'} ${MODULE_NAMES[module.key] || module.key}`}
                    style={{ width: 20, height: 20, accentColor: 'var(--acc)' }}
                  />
                </label>
              ))}
            </div>
          </section>
        </div>

        <section className="card" style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <h2 style={{ marginBottom: 4 }}>Recent admin activity</h2>
              <p className="sm mut">Latest 100 recorded management and candidate actions.</p>
            </div>
            <button className="btn ghost" disabled={busy} onClick={load}>Refresh</button>
          </div>
          {data?.audit.length ? data.audit.map((entry) => (
            <div key={entry.id} className="row">
              <div className="grow">
                <b>{entry.action.replaceAll('.', ' ')}</b>
                <div className="sm mut">{entry.actor_email}{entry.target ? ` · ${entry.target}` : ''}{` · ${fmt(entry.created_at)}`}</div>
              </div>
            </div>
          )) : <p className="sm mut" style={{ marginTop: 14 }}>No admin actions recorded yet.</p>}
        </section>
        </>}
      </div>
    </div>
  );
}
