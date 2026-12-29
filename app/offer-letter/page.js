'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon, Logo } from '@/components/ui';
import OfferLetterDocument from '@/components/offer-letter-document';
import './offer-letter.css';

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function createForm() {
  return {
    companyName: 'Go Kite Travel & Tours LLP',
    companyAddress: 'Company address',
    offerDate: today(),
    validUntil: '',
    candidateName: '',
    candidateAddress: '',
    position: '',
    department: '',
    location: '',
    joiningDate: '',
    reportingTo: '',
    probationMonths: '6',
    noticePeriod: '30',
    annualCtc: '0',
    basic: '0',
    hra: '0',
    special: '0',
    conveyance: '0',
    medical: '0',
    pf: '0',
    gratuity: '0',
    authorizedSignatory: 'Authorized Signatory',
    signatoryDesignation: 'Human Resources',
  };
}

export default function OfferLetterPage() {
  const router = useRouter();
  const [form, setForm] = useState(createForm);
  const [mobileView, setMobileView] = useState('details');
  const totalComponents = useMemo(() => ['basic', 'hra', 'special', 'conveyance', 'medical', 'pf', 'gratuity'].reduce((sum, key) => sum + Number(form[key] || 0), 0), [form]);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const printOffer = () => window.requestAnimationFrame(() => window.print());

  return (
    <div className="page-shell offer-letter-page-shell">
      <div className="shell-panel workspace-panel offer-letter-workspace-panel">
        <div className="bar">
          <div className="brand" style={{ margin: 0, gap: 14 }}>
            <Logo h={44} />
            <span className="offer-letter-brand-title">HROps · Offer Letter Generator</span>
          </div>
          <div className="me">
            <button className="btn ghost" onClick={() => router.push('/hrops')}><Icon n="back" s={15} />Back</button>
            <button className="btn ghost" onClick={() => router.push('/portal')}><Icon n="home" s={15} />Home</button>
          </div>
        </div>
        <header className="offer-letter-heading">
          <div><h1>Offer letter generator</h1><p className="sm mut">Create the five-page offer pack, review the live A4 preview, then print or save as PDF.</p></div>
          <button className="btn primary" onClick={printOffer}><Icon n="file" s={15} />Print / Save as PDF</button>
        </header>
        <div className="offer-letter-responsive-tabs">
          <button className={mobileView === 'details' ? 'active' : ''} onClick={() => setMobileView('details')}>Details</button>
          <button className={mobileView === 'preview' ? 'active' : ''} onClick={() => setMobileView('preview')}>Live preview</button>
        </div>
        <div className={`offer-letter-layout ${mobileView === 'preview' ? 'preview-active' : ''}`}>
          <aside className="offer-letter-panel card">
            <h2>Offer details</h2>
            <label>Company name</label><input maxLength={180} value={form.companyName} onChange={(e) => update('companyName', e.target.value)} />
            <label>Company address</label><textarea rows={2} maxLength={300} value={form.companyAddress} onChange={(e) => update('companyAddress', e.target.value)} />
            <div className="offer-letter-grid-2">
              <div><label>Offer date</label><input type="date" value={form.offerDate} onChange={(e) => update('offerDate', e.target.value)} /></div>
              <div><label>Valid until</label><input type="date" value={form.validUntil} onChange={(e) => update('validUntil', e.target.value)} /></div>
            </div>
            <h3>Candidate</h3>
            <label>Candidate name</label><input maxLength={120} value={form.candidateName} onChange={(e) => update('candidateName', e.target.value)} />
            <label>Candidate address</label><textarea rows={3} maxLength={400} value={form.candidateAddress} onChange={(e) => update('candidateAddress', e.target.value)} />
            <h3>Role</h3>
            <label>Position</label><input maxLength={120} value={form.position} onChange={(e) => update('position', e.target.value)} />
            <label>Department</label><input maxLength={120} value={form.department} onChange={(e) => update('department', e.target.value)} />
            <label>Work location</label><input maxLength={120} value={form.location} onChange={(e) => update('location', e.target.value)} />
            <label>Reporting to</label><input maxLength={120} value={form.reportingTo} onChange={(e) => update('reportingTo', e.target.value)} />
            <div className="offer-letter-grid-2">
              <div><label>Joining date</label><input type="date" value={form.joiningDate} onChange={(e) => update('joiningDate', e.target.value)} /></div>
              <div><label>Probation (months)</label><input type="number" min="0" max="24" value={form.probationMonths} onChange={(e) => update('probationMonths', e.target.value)} /></div>
            </div>
            <h3>Compensation</h3>
            <label>Annual CTC (₹)</label><input type="number" min="0" step="0.01" value={form.annualCtc} onChange={(e) => update('annualCtc', e.target.value)} />
            <p className="offer-letter-hint">Component annual values should add to the annual CTC. Current component total: ₹{totalComponents.toLocaleString('en-IN')}.</p>
            {[
              ['basic', 'Basic Salary'],
              ['hra', 'House Rent Allowance'],
              ['special', 'Special Allowance'],
              ['conveyance', 'Conveyance Allowance'],
              ['medical', 'Medical Allowance'],
              ['pf', 'Provident Fund'],
              ['gratuity', 'Gratuity'],
            ].map(([key, label]) => (
              <div className="offer-letter-component-row" key={key}><label>{label}</label><input type="number" min="0" step="0.01" value={form[key]} onChange={(e) => update(key, e.target.value)} /></div>
            ))}
            <h3>Signatory</h3>
            <label>Authorized signatory</label><input maxLength={120} value={form.authorizedSignatory} onChange={(e) => update('authorizedSignatory', e.target.value)} />
            <label>Designation</label><input maxLength={120} value={form.signatoryDesignation} onChange={(e) => update('signatoryDesignation', e.target.value)} />
            <label>Notice period (days)</label><input type="number" min="0" max="365" value={form.noticePeriod} onChange={(e) => update('noticePeriod', e.target.value)} />
            <button className="btn ghost offer-letter-reset" onClick={() => setForm(createForm())}>Reset all fields</button>
          </aside>
          <main className="offer-letter-preview" aria-label="Offer letter preview">
            <OfferLetterDocument form={form} />
          </main>
        </div>
      </div>
    </div>
  );
}
