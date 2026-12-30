'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Logo, Icon, api } from '@/components/ui';

const blank = { title: '', location: '', employmentType: '', description: '', requirements: '', closingDate: '' };
function copy(value) { navigator.clipboard?.writeText(value); }

export default function Recruitment() {
  const router = useRouter();
  const [jobs, setJobs] = useState(null);
  const [applications, setApplications] = useState([]);
  const [form, setForm] = useState(blank);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusBusy, setStatusBusy] = useState('');
  const [tab, setTab] = useState('jobs');

  async function load() {
    try {
      const [jobRows, applicationRows] = await Promise.all([api('/api/recruitment/jobs'), api('/api/recruitment/applications')]);
      setJobs(jobRows); setApplications(applicationRows); setError('');
    } catch (e) {
      if (e.status === 401 || e.status === 403) router.replace('/portal');
      else setError(e.message);
    }
  }
  useEffect(() => { load(); }, []);

  async function create(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api('/api/recruitment/jobs', { method: 'POST', body: form });
      setForm(blank); await load();
    } catch (e) { setError(e.message); }
    setBusy(false);
  }
  async function toggle(job) {
    try {
      await api(`/api/recruitment/jobs/${job.id}`, { method: 'PATCH', body: { status: job.status === 'open' ? 'closed' : 'open' } });
      await load();
    } catch (e) { setError(e.message); }
  }
  async function updateStatus(applicationId, status) {
    setStatusBusy(applicationId);
    setError('');
    try {
      await api(`/api/recruitment/applications/${applicationId}`, { method: 'PATCH', body: { status } });
      setApplications((current) => current.map((application) =>
        application.id === applicationId ? { ...application, status } : application
      ));
    } catch (e) {
      setError(e.message);
    }
    setStatusBusy('');
  }
  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <div className="page-shell workspace-shell">
      <div className="shell-panel workspace-panel">
        <div className="bar"><div className="brand"><Logo h={42} /><b>Recruitment</b></div><button className="btn ghost" onClick={() => router.push('/portal')}>Workspace</button></div>
        {error && <p className="err" role="alert">{error}</p>}
        <div className="seg" style={{ marginTop: 20 }}><button className={tab === 'jobs' ? 'on' : ''} onClick={() => setTab('jobs')}>Job posts</button><button className={tab === 'applications' ? 'on' : ''} onClick={() => setTab('applications')}>Applications ({applications.length})</button></div>
        {tab === 'jobs' && <>
          <form className="card" onSubmit={create} style={{ marginTop: 20 }}>
            <h2>Create job post</h2>
            <div className="f"><label>Job title *</label><input required maxLength={200} value={form.title} onChange={update('title')} /></div>
            <div className="split"><div className="f"><label>Location</label><input maxLength={200} value={form.location} onChange={update('location')} /></div><div className="f"><label>Employment type</label><input maxLength={100} placeholder="Full-time / Contract" value={form.employmentType} onChange={update('employmentType')} /></div></div>
            <div className="f"><label>Job description *</label><textarea required rows={6} maxLength={10000} value={form.description} onChange={update('description')} /></div>
            <div className="f"><label>Requirements</label><textarea rows={4} maxLength={10000} value={form.requirements} onChange={update('requirements')} /></div>
            <div className="f"><label>Closing date</label><input type="date" value={form.closingDate} onChange={update('closingDate')} /></div>
            <button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Create job post'}</button>
          </form>
          <section className="card" style={{ marginTop: 20 }}><h2>Published job posts</h2>
            {!jobs ? <p>Loading…</p> : jobs.length === 0 ? <p className="mut">No job posts yet.</p> : jobs.map((job) => {
              const link = `${origin}/apply/${job.token}`;
              return <div key={job.id} className="row" style={{ alignItems: 'flex-start', borderTop: '1px solid var(--line)', paddingTop: 14 }}>
                <div className="grow"><b>{job.title}</b><p className="sm mut">{job.location || 'Location not specified'} · {job.application_count} applications · {job.status}</p><div className="link"><input readOnly value={link} onFocus={(e) => e.target.select()} /><button className="btn" onClick={() => copy(link)}>Copy link</button></div></div>
                <button className="btn ghost" onClick={() => toggle(job)}>{job.status === 'open' ? 'Close' : 'Reopen'}</button>
              </div>;
            })}
          </section>
        </>}
        {tab === 'applications' && <section className="card" style={{ marginTop: 20 }}><h2>Candidate applications</h2>
          {applications.length === 0 ? <p className="mut">No applications yet.</p> : applications.map((app) => <div key={app.id} className="row" style={{ alignItems: 'flex-start', borderTop: '1px solid var(--line)', paddingTop: 14 }}>
            <div className="grow"><b>{app.full_name}</b> · {app.job_title}<p className="sm mut">{app.email} · {app.phone || 'No phone'} · {new Date(app.created_at).toLocaleString()}</p>{app.cover_letter && <p style={{ whiteSpace: 'pre-wrap' }}>{app.cover_letter}</p>}<a href={`/api/uploads/${app.cv_upload_id}`} target="_blank" rel="noreferrer" className="btn ghost"><Icon n="file" s={14} /> {app.cv_filename || 'View CV'}</a></div>
            <div style={{ minWidth: 190 }}>
              <label className="sm mut" htmlFor={`application-status-${app.id}`}>Application status</label>
              <select
                id={`application-status-${app.id}`}
                value={app.status}
                disabled={statusBusy === app.id}
                onChange={(e) => updateStatus(app.id, e.target.value)}
                style={{ width: '100%', marginTop: 6 }}
              >
                <option value="new">New</option>
                <option value="reviewed">Reviewed</option>
                <option value="shortlisted">Select candidate</option>
                <option value="rejected">Reject candidate</option>
              </select>
            </div>
          </div>)}
        </section>}
      </div>
    </div>
  );
}
