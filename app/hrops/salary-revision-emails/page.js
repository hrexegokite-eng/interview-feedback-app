'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon, LoadingState, Logo, api } from '@/components/ui';
import '../hrops.css';
import './salary-emails.css';

function todayKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatAmount(value, currency) {
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-AE', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function formatDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function SalaryRevisionEmailsPage() {
  const router = useRouter();
  const [employees, setEmployees] = useState([]);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [designation, setDesignation] = useState('');
  const [revisedSalary, setRevisedSalary] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [customBody, setCustomBody] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(todayKey);
  const [requestKey, setRequestKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [preview, setPreview] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    api('/api/hrops/salary-revision-emails')
      .then((data) => {
        if (!active) return;
        setEmployees(data.employees);
        setEmailConfigured(data.emailConfigured);
        setLoading(false);
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.status === 401) router.replace('/login');
        else if (requestError.status === 403) router.replace('/hrops');
        else {
          setError(requestError.message || 'Could not load salary email recipients.');
          setLoading(false);
        }
      });
    return () => { active = false; };
  }, [router]);

  const employee = useMemo(() => employees.find((item) => item.id === employeeId), [employees, employeeId]);
  const generatedBody = useMemo(() => {
    if (!employee || !designation || !revisedSalary || !effectiveDate) return '';
    return [
      `Dear ${employee.name},`,
      '',
      `Effective ${formatDate(effectiveDate)}, your revised designation will be ${designation} and your revised salary will be ${formatAmount(revisedSalary, currency)}.`,
      '',
      'Please contact the Human Resources team if you have any questions.',
      '',
      'Regards,',
      'Human Resources',
    ].join('\n');
  }, [currency, designation, effectiveDate, employee, revisedSalary]);
  const previewText = customBody.trim() || generatedBody;

  function updateField(setter, value) {
    setter(value);
    setPreview(false);
    setSent(false);
    setRequestKey('');
    setError('');
    setNotice('');
  }

  function createPreview(event) {
    event.preventDefault();
    if (!employee?.email) {
      setError('Choose an employee with an HRMS email address.');
      return;
    }
    if (!window.crypto?.randomUUID) {
      setError('This browser cannot create a secure send request. Update the browser and try again.');
      return;
    }
    setError('');
    setNotice('');
    setRequestKey(window.crypto.randomUUID());
    setPreview(true);
    setSent(false);
  }

  async function sendRevisionEmail() {
    if (!preview || !employee || sent) return;
    const recipientSummary = [
      `To: ${employee.email}`,
      cc.trim() && `CC: ${cc.trim()}`,
      bcc.trim() && `BCC: ${bcc.trim()}`,
    ].filter(Boolean).join('\n');
    if (!window.confirm(`Send this salary revision email?\n\n${recipientSummary}`)) return;

    setSending(true);
    setError('');
    setNotice('');
    try {
      await api('/api/hrops/salary-revision-emails', {
        method: 'POST',
        body: { employeeId, designation, revisedSalary, currency, effectiveDate, cc, bcc, customBody, requestKey },
      });
      setSent(true);
      setNotice(`Salary revision email sent to ${employee.email}.`);
    } catch (sendError) {
      setError(`${sendError.message || 'Could not send the salary revision email.'} Check the sender mailbox before trying again to avoid duplicate emails.`);
      setPreview(false);
      setRequestKey('');
    } finally {
      setSending(false);
    }
  }

  if (loading) return <LoadingState label="Loading salary revision emails" />;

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

        <header className="hrops-heading">
          <div>
            <h1>Salary revision emails</h1>
            <p className="sm mut">Preview each employee update before sending it.</p>
          </div>
        </header>

        {error && <p className="err" role="alert">{error}</p>}
        {notice && <p className="salary-email-notice" role="status">{notice}</p>}
        {!emailConfigured && (
          <p className="salary-email-config-warning" role="status">
            Email delivery is not configured. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and EMAIL_FROM to the server environment.
          </p>
        )}

        {employees.length === 0 ? (
          <section className="card salary-email-empty">
            <Icon n="user" s={24} />
            <strong>No HRMS recipients are available</strong>
            <p className="sm mut">Import the HRMS employee report first. Employees without an email address cannot receive these messages.</p>
          </section>
        ) : (
          <section className="card salary-email-card">
            <form className="salary-email-form" onSubmit={createPreview}>
              <label>
                <span>Employee</span>
                <select required value={employeeId} onChange={(event) => updateField(setEmployeeId, event.target.value)}>
                  <option value="">Choose employee</option>
                  {employees.map((item) => (
                    <option key={item.id} value={item.id}>{item.name} · {item.department}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Recipient email</span>
                <input value={employee?.email || ''} readOnly placeholder="Select an employee" />
              </label>
              <label>
                <span>New designation</span>
                <input
                  required
                  maxLength={120}
                  value={designation}
                  onChange={(event) => updateField(setDesignation, event.target.value)}
                  placeholder="Enter revised designation"
                />
              </label>
              <div className="salary-email-fields">
                <label>
                  <span>Revised salary</span>
                  <input
                    required
                    type="number"
                    min="0.01"
                    max="9999999999"
                    step="0.01"
                    value={revisedSalary}
                    onChange={(event) => updateField(setRevisedSalary, event.target.value)}
                    placeholder="0.00"
                  />
                </label>
                <label>
                  <span>Currency</span>
                  <select value={currency} onChange={(event) => updateField(setCurrency, event.target.value)}>
                    <option value="INR">INR</option>
                    <option value="AED">AED</option>
                  </select>
                </label>
              </div>
              <label>
                <span>CC (optional, comma-separated)</span>
                <input
                  type="text"
                  inputMode="email"
                  value={cc}
                  onChange={(event) => updateField(setCc, event.target.value)}
                  placeholder="manager@example.com"
                />
              </label>
              <label>
                <span>BCC (optional, comma-separated)</span>
                <input
                  type="text"
                  inputMode="email"
                  value={bcc}
                  onChange={(event) => updateField(setBcc, event.target.value)}
                  placeholder="hr@example.com"
                />
              </label>
              <label>
                <span>Effective date</span>
                <input
                  required
                  type="date"
                  value={effectiveDate}
                  onChange={(event) => updateField(setEffectiveDate, event.target.value)}
                />
              </label>
              <label className="salary-email-wide">
                <span>Custom body (optional; replaces the generated message)</span>
                <textarea
                  maxLength={10000}
                  rows={7}
                  value={customBody}
                  onChange={(event) => updateField(setCustomBody, event.target.value)}
                  placeholder="Leave blank to use the generated salary update."
                />
              </label>
              <div className="salary-email-actions">
                <button className="btn" type="submit">Preview email</button>
              </div>
            </form>

            {preview && (
              <section className="salary-email-preview" aria-label="Email preview">
                <div className="salary-email-preview-heading">
                  <div>
                    <span className="sm mut">TO</span>
                    <strong>{employee.email}</strong>
                  </div>
                  {cc.trim() && (
                    <div>
                      <span className="sm mut">CC</span>
                      <strong>{cc}</strong>
                    </div>
                  )}
                  {bcc.trim() && (
                    <div>
                      <span className="sm mut">BCC</span>
                      <strong>{bcc}</strong>
                    </div>
                  )}
                  <div>
                    <span className="sm mut">SUBJECT</span>
                    <strong>Salary Revision and Designation Update</strong>
                  </div>
                </div>
                <pre>{previewText}</pre>
                <div className="salary-email-actions">
                  <button
                    className="btn primary"
                    type="button"
                    disabled={sending || sent || !emailConfigured}
                    onClick={sendRevisionEmail}
                  >
                    {sending ? 'Sending…' : sent ? 'Email sent' : 'Send email'}
                  </button>
                </div>
              </section>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
