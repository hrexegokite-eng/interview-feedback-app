'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Logo, api } from '@/components/ui';

const AUTO_BULLET_HEADINGS = new Set([
  'key responsibilities',
  'responsibilities',
  'requirements',
  'qualifications',
  'skills',
  'benefits',
  'what you will do',
  'who you are',
]);

function inlineText(value) {
  const parts = value.split(/(\*\*[^*]+\*\*|__[^_]+__)/g);
  return parts.map((part, index) => {
    if ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) {
      return <b key={index}>{part.slice(2, -2)}</b>;
    }
    return part;
  });
}

function formattedText(value, forceBullets = false) {
  const lines = String(value || '').replace(/\r/g, '').split('\n');
  const output = [];
  let autoBullet = false;

  lines.forEach((raw, index) => {
    const line = raw.trim();
    const markdownHeading = line.match(/^#{1,3}\s+(.+)$/);
    const normalized = line.toLowerCase().replace(/[:*_]/g, '').trim();
    const headingNormalized = markdownHeading
      ? markdownHeading[1].toLowerCase().replace(/[:*_]/g, '').trim()
      : normalized;
    const heading = markdownHeading || (AUTO_BULLET_HEADINGS.has(normalized) || line.endsWith(':'));
    const explicitBullet = line.match(/^[-*+]\s+(.+)$/);
    const numbered = line.match(/^(\d+[.)])\s+(.+)$/);

    if (!line) return;
    if (heading) {
      const headingText = markdownHeading ? markdownHeading[1] : line.replace(/:$/, '');
      output.push(<h3 key={index} className="apply-section-heading">{inlineText(headingText)}</h3>);
      autoBullet = AUTO_BULLET_HEADINGS.has(headingNormalized);
      return;
    }
    const bulletText = explicitBullet?.[1] || numbered?.[2] || (forceBullets || autoBullet ? line : null);
    if (bulletText) {
      output.push(
        <div className="apply-bullet" key={index}>
          <span aria-hidden="true">•</span>
          <p>{inlineText(bulletText)}</p>
        </div>
      );
      return;
    }
    output.push(<p className="apply-paragraph" key={index}>{inlineText(line)}</p>);
  });

  return output;
}

export default function Apply() {
  const { token } = useParams();
  const [job, setJob] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    api(`/api/recruitment/public/${token}`).then(setJob).catch((e) => setError(e.message));
  }, [token]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(e.currentTarget);
    form.set('token', token);
    try {
      await api('/api/recruitment/applications', { method: 'POST', body: form });
      setSent(true);
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  return (
    <main className="page-shell" style={{ maxWidth: 880 }}>
      <div className="shell-panel" style={{ padding: 28 }}>
        <Logo h={42} />
        {error && <p className="err" role="alert">{error}</p>}
        {!job && !error && <p>Loading job post…</p>}
        {job && sent && <section className="card"><h1>Application received</h1><p>Thank you. Your application for <b>{job.title}</b> has been submitted successfully.</p></section>}
        {job && !sent && <>
          <h1 style={{ marginTop: 24 }}>{job.title}</h1>
          <p className="mut">{[job.location, job.employment_type].filter(Boolean).join(' · ')}</p>
          {job.closing_date && <p className="sm mut">Applications close {new Date(`${job.closing_date}T00:00:00`).toLocaleDateString()}</p>}
          {job.status !== 'open' && <p className="err">This job is no longer accepting applications.</p>}
          <section className="card" style={{ marginTop: 20 }}>
            <h2>About the role</h2>{formattedText(job.description)}
            {job.requirements && <><h2>Requirements</h2>{formattedText(job.requirements, true)}</>}
          </section>
          {job.status === 'open' && <form className="card" onSubmit={submit} style={{ marginTop: 20 }}>
            <h2>Apply now</h2>
            <div className="f"><label>Full name *</label><input name="fullName" required maxLength={200} /></div>
            <div className="f"><label>Email address *</label><input name="email" type="email" required maxLength={254} /></div>
            <div className="f"><label>Phone number</label><input name="phone" maxLength={50} /></div>
            <div className="f"><label>Cover letter</label><textarea name="coverLetter" rows={5} maxLength={5000} /></div>
            <div className="f"><label>CV / Resume *</label><input name="cv" type="file" required accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" /><span className="sm mut">PDF, DOC, or DOCX · 10 MB maximum</span></div>
            <button className="btn primary full" disabled={busy}>{busy ? 'Submitting…' : 'Submit application'}</button>
          </form>}
        </>}
      </div>
    </main>
  );
}
