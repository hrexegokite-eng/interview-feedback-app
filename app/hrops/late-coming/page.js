'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon, LoadingState, Logo, api } from '@/components/ui';
import '../hrops.css';
import './late-coming.css';

function dateLabel(value) {
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function ordinal(value) {
  const lastTwo = value % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${value}th`;
  if (value % 10 === 1) return `${value}st`;
  if (value % 10 === 2) return `${value}nd`;
  if (value % 10 === 3) return `${value}rd`;
  return `${value}th`;
}

export default function LateComingPage() {
  const router = useRouter();
  const [attendance, setAttendance] = useState([]);
  const [summary, setSummary] = useState([]);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [hrEmailConfigured, setHrEmailConfigured] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sendingId, setSendingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadAttendance() {
    const data = await api('/api/hrops/late-coming');
    setAttendance(data.attendance);
    setSummary(data.summary);
    setEmailConfigured(data.emailConfigured);
    setHrEmailConfigured(data.hrEmailConfigured);
    setSentCount(data.sentCount);
  }

  useEffect(() => {
    let active = true;
    api('/api/hrops/late-coming')
      .then((data) => {
        if (!active) return;
        setAttendance(data.attendance);
        setSummary(data.summary);
        setEmailConfigured(data.emailConfigured);
        setHrEmailConfigured(data.hrEmailConfigured);
        setSentCount(data.sentCount);
        setLoading(false);
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.status === 401) router.replace('/login');
        else if (requestError.status === 403) router.replace('/hrops');
        else {
          setError(requestError.message || 'Could not load late-coming records.');
          setLoading(false);
        }
      });
    return () => { active = false; };
  }, [router]);

  const totalLate = useMemo(() => summary.reduce((total, employee) => total + employee.count, 0), [summary]);
  const atRisk = useMemo(() => summary.filter((employee) => employee.count >= 3).length, [summary]);

  async function importWorkbook(event) {
    event.preventDefault();
    if (!file) {
      setError('Choose an .xlsx attendance workbook to import.');
      return;
    }
    const form = event.currentTarget;
    const body = new FormData();
    body.append('file', file);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api('/api/hrops/late-coming', { method: 'POST', body });
      await loadAttendance();
      setFile(null);
      form.reset();
      setNotice(`Imported ${result.imported} late attendance record${result.imported === 1 ? '' : 's'}. Existing dates were updated without creating duplicates.`);
    } catch (requestError) {
      setError(requestError.message || 'Could not import the attendance workbook.');
    } finally {
      setBusy(false);
    }
  }

  async function sendNotification(record) {
    const recipients = [
      `To: ${record.employeeEmail}`,
      record.managerEmail && `CC: ${record.managerEmail}`,
      hrEmailConfigured && 'HR is copied by BCC.',
    ].filter(Boolean).join('\n');
    if (!window.confirm(`Send the late-coming notification for ${record.name} on ${dateLabel(record.date)}?\n\n${recipients}`)) return;

    setSendingId(record.id);
    setError('');
    setNotice('');
    try {
      await api(`/api/hrops/late-coming/${record.id}/send`, { method: 'POST', body: {} });
      await loadAttendance();
      setNotice(`Notification sent to ${record.employeeEmail}.`);
    } catch (requestError) {
      setError(requestError.message || 'Could not send this notification. Check the sender mailbox before retrying.');
    } finally {
      setSendingId('');
    }
  }

  if (loading) return <LoadingState label="Loading late-coming records" />;

  return (
    <div className="page-shell hrops-page-shell">
      <div className="shell-panel workspace-panel">
        <div className="bar">
          <div className="brand" style={{ margin: 0, gap: 14 }}>
            <Logo h={44} />
            <span className="hrops-brand-title">HROps</span>
          </div>
          <div className="me">
            <button className="btn ghost" type="button" onClick={() => router.push('/hrops')}>
              <Icon n="home" s={15} />HROps
            </button>
            <button className="btn ghost" type="button" onClick={() => router.push('/portal')}>
              <Icon n="home" s={15} />Home
            </button>
          </div>
        </div>

        <header className="hrops-late-heading">
          <div>
            <div className="hrops-ticket-breadcrumb"><button type="button" onClick={() => router.push('/hrops')}>HROps</button><span>/</span><span>Attendance</span></div>
            <h1>Late coming</h1>
            <p>Import attendance, review repeat late arrivals, and send individual notifications.</p>
          </div>
        </header>

        {error && <p className="err" role="alert">{error}</p>}
        {notice && <p className="hrops-late-notice" role="status">{notice}</p>}

        <section className="hrops-late-stats" aria-label="Late attendance summary">
          <article className="card hrops-late-stat"><span>Total late records</span><strong>{totalLate}</strong></article>
          <article className="card hrops-late-stat"><span>Employees with 3+ late arrivals</span><strong>{atRisk}</strong></article>
          <article className="card hrops-late-stat"><span>Notifications sent</span><strong>{sentCount}</strong></article>
        </section>

        <section className="card hrops-late-import">
          <div>
            <h2>Import attendance workbook</h2>
            <p className="sm mut">Use the same workbook layout as the late-coming spreadsheet. Re-imports update matching employee/date rows and do not duplicate them.</p>
          </div>
          <form onSubmit={importWorkbook}>
            <label>
              <span>Excel workbook (.xlsx, max 10 MB)</span>
              <input type="file" accept=".xlsx" onChange={(event) => setFile(event.target.files?.[0] || null)} />
            </label>
            <button className="btn primary" type="submit" disabled={busy || !file}>
              <Icon n="upload" s={15} />{busy ? 'Importing…' : 'Import attendance'}
            </button>
          </form>
          <details>
            <summary>Required workbook layout</summary>
            <p>Include an <strong>Attendance</strong> sheet with date in column A, employee name in B, and status in E. Only rows with status “Late” are imported.</p>
            <p>Include an <strong>Employee_Master</strong> sheet with employee name in A, employee email in B, and manager email in D. The manager is copied on notifications when provided. An optional <strong>Email_Log</strong> sheet (date in A, employee name in B, status in C) imports previously sent records to help prevent duplicate emails.</p>
          </details>
        </section>

        {!emailConfigured && (
          <p className="hrops-late-config" role="status">
            Email delivery is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and EMAIL_FROM to send notifications.
          </p>
        )}
        {emailConfigured && !hrEmailConfigured && (
          <p className="hrops-late-config" role="status">
            HR BCC is not configured. Set LATE_COMING_HR_EMAIL if HR should receive a copy of each notification.
          </p>
        )}

        <section className="hrops-late-board">
          <div className="hrops-late-board-heading">
            <div>
              <h2>Late attendance records</h2>
              <p>Latest 1,000 records. Occurrence counts include all imported history.</p>
            </div>
          </div>
          {!attendance.length ? (
            <div className="hrops-late-empty">
              <span className="hrops-late-empty-icon"><Icon n="cal" s={22} /></span>
              <strong>No late attendance records yet</strong>
              <span>Import a workbook containing rows marked “Late” to get started.</span>
            </div>
          ) : (
            <div className="hrops-late-list">
              {attendance.map((record) => {
                const notificationStatus = record.notificationStatus;
                const canSend = !notificationStatus && record.employeeEmail && emailConfigured;
                return (
                  <article className="hrops-late-row" key={record.id}>
                    <div className="hrops-late-person">
                      <strong>{record.name}</strong>
                      <span>{record.employeeEmail || 'No employee email in Employee_Master'}</span>
                    </div>
                    <div className="hrops-late-date">
                      <span>{dateLabel(record.date)}</span>
                      <small>{ordinal(record.occurrence)} late arrival</small>
                    </div>
                    <div className={`hrops-late-status ${notificationStatus || 'ready'}`}>
                      {notificationStatus === 'sent' ? 'Sent' : notificationStatus === 'failed' ? 'Failed — check mailbox' : notificationStatus === 'sending' ? 'Sending' : 'Ready'}
                    </div>
                    <button
                      className="btn ghost"
                      type="button"
                      disabled={!canSend || sendingId === record.id}
                      onClick={() => sendNotification(record)}
                    >
                      <Icon n="send" s={14} />
                      {sendingId === record.id ? 'Sending…' : 'Send notification'}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {summary.length > 0 && (
          <section className="card hrops-late-summary">
            <h2>Repeat late arrivals</h2>
            <div>
              {summary.slice(0, 10).map((employee) => (
                <p key={employee.employee_key}>
                  <strong>{employee.name}</strong><span>{employee.count} late arrival{employee.count === 1 ? '' : 's'}</span>
                </p>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
