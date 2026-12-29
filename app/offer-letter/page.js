'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon, Logo } from '@/components/ui';
import OfferLetterDocument from '@/components/offer-letter-document';
import './offer-letter.css';

function createForm() {
  return {
    candidateTitle: 'Ms.',
    candidateName: '',
    candidateAddress: '',
    candidateEmail: '',
    candidateMobile: '',
    position: 'HR Generalist',
    joiningDate: '2027-02-01',
    joiningTime: '10am',
    location: 'Head Office Branch',
    reporting: 'HR Manager',
    basic: '16500',
    dearness: '4888',
    hra: '5000',
    conveyance: '3306',
    medical: '3306',
  };
}

export default function OfferLetterPage() {
  const router = useRouter();
  const [form, setForm] = useState(createForm);
  const [mobileView, setMobileView] = useState('details');
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const printOffer = () => window.requestAnimationFrame(() => window.print());

  return (
    <div className="page-shell offer-letter-page-shell">
      <div className="shell-panel workspace-panel offer-letter-workspace-panel">
        <div className="bar">
          <div className="brand" style={{ margin: 0, gap: 14 }}><Logo h={44} /><span className="offer-letter-brand-title">HROps · Offer Letter Generator</span></div>
          <div className="me">
            <button className="btn ghost" onClick={() => router.push('/hrops')}><Icon n="back" s={15} />Back</button>
            <button className="btn ghost" onClick={() => router.push('/portal')}><Icon n="home" s={15} />Home</button>
          </div>
        </div>
        <header className="offer-letter-heading">
          <div><h1>Offer letter generator</h1><p className="sm mut">Generate the supplied five-page Go Kite offer letter template with candidate-specific details.</p></div>
          <button className="btn primary" onClick={printOffer}><Icon n="file" s={15} />Print / Save as PDF</button>
        </header>
        <div className="offer-letter-responsive-tabs">
          <button className={mobileView === 'details' ? 'active' : ''} onClick={() => setMobileView('details')}>Details</button>
          <button className={mobileView === 'preview' ? 'active' : ''} onClick={() => setMobileView('preview')}>Live preview</button>
        </div>
        <div className={`offer-letter-layout ${mobileView === 'preview' ? 'preview-active' : ''}`}>
          <aside className="offer-letter-panel card">
            <h2>Candidate and offer details</h2>
            <div className="offer-letter-grid-2">
              <div><label>Title</label><select value={form.candidateTitle} onChange={(e) => update('candidateTitle', e.target.value)}><option>Ms.</option><option>Mr.</option></select></div>
              <div><label>Candidate name</label><input maxLength={120} value={form.candidateName} onChange={(e) => update('candidateName', e.target.value)} /></div>
            </div>
            <label>Address</label><textarea rows={3} maxLength={400} value={form.candidateAddress} onChange={(e) => update('candidateAddress', e.target.value)} />
            <div className="offer-letter-grid-2">
              <div><label>Email</label><input type="email" maxLength={180} value={form.candidateEmail} onChange={(e) => update('candidateEmail', e.target.value)} /></div>
              <div><label>Mobile</label><input maxLength={30} value={form.candidateMobile} onChange={(e) => update('candidateMobile', e.target.value)} /></div>
            </div>
            <h3>Role and joining</h3>
            <label>Position / Title</label><input maxLength={120} value={form.position} onChange={(e) => update('position', e.target.value)} />
            <label>Initial reporting relationship</label><input maxLength={120} value={form.reporting} onChange={(e) => update('reporting', e.target.value)} />
            <label>Joining location / branch</label><input maxLength={120} value={form.location} onChange={(e) => update('location', e.target.value)} />
            <div className="offer-letter-grid-2">
              <div><label>Joining date</label><input type="date" value={form.joiningDate} onChange={(e) => update('joiningDate', e.target.value)} /></div>
              <div><label>Joining time</label><input maxLength={20} value={form.joiningTime} onChange={(e) => update('joiningTime', e.target.value)} /></div>
            </div>
            <h3>Salary break-up (monthly CTC)</h3>
            {[
              ['basic', 'Basic salary'],
              ['dearness', 'Dearness Allowances'],
              ['hra', 'House Rent Allowances'],
              ['conveyance', 'Conveyance Allowances'],
              ['medical', 'Medical Allowances'],
            ].map(([key, label]) => (
              <div className="offer-letter-component-row" key={key}><label>{label}</label><input type="number" min="0" step="0.01" value={form[key]} onChange={(e) => update(key, e.target.value)} /></div>
            ))}
            <button className="btn ghost offer-letter-reset" onClick={() => setForm(createForm())}>Reset all fields</button>
          </aside>
          <main className="offer-letter-preview" aria-label="Offer letter preview"><OfferLetterDocument form={form} /></main>
        </div>
      </div>
    </div>
  );
}
