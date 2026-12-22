'use client';

import { useState } from 'react';
import { Logo, api } from '@/components/ui';

const TSHIRT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export default function GeneralFormsPage() {
  const [form, setForm] = useState({ fullName: '', department: '', tshirtSize: '' });
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  function change(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api('/api/general-forms', { method: 'POST', body: form });
      setSubmitted(true);
    } catch (submitError) {
      setError(submitError.message || 'Could not submit the form. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-shell">
      <div className="shell-panel exit-public-panel">
        <div className="bar">
          <div className="brand" style={{ margin: 0, gap: 14 }}>
            <Logo h={44} />
            <span style={{ fontWeight: 600, fontSize: 15, borderLeft: '1px solid var(--line)', paddingLeft: 14 }}>
              General Form
            </span>
          </div>
        </div>

        <main className="exit-public-content">
          {submitted ? (
            <div className="center exit-success" role="status">
              <h1>Thank you</h1>
              <p className="mut">Your details have been submitted successfully.</p>
            </div>
          ) : (
            <>
              <div className="exit-intro">
                <h1>Employee Details</h1>
                <p className="mut">Please complete the form below. Fields marked with * are required.</p>
              </div>

              <form onSubmit={submit}>
                <section className="exit-section">
                  <h2>Employee information</h2>
                  <div className="exit-grid">
                    <div className="exit-field">
                      <label htmlFor="fullName">Full name <span className="req">*</span></label>
                      <input
                        id="fullName"
                        name="fullName"
                        value={form.fullName}
                        onChange={change}
                        required
                        maxLength={150}
                        autoComplete="name"
                      />
                    </div>
                    <div className="exit-field">
                      <label htmlFor="department">Department <span className="req">*</span></label>
                      <input
                        id="department"
                        name="department"
                        value={form.department}
                        onChange={change}
                        required
                        maxLength={150}
                      />
                    </div>
                    <fieldset className="exit-choice" style={{ gridColumn: '1 / -1' }}>
                      <legend>T-shirt size <span className="req">*</span></legend>
                      <div className="exit-options">
                        {TSHIRT_SIZES.map((size) => (
                          <label key={size} className="exit-option">
                            <input
                              type="radio"
                              name="tshirtSize"
                              value={size}
                              checked={form.tshirtSize === size}
                              onChange={change}
                              required
                            />
                            {size}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                </section>

                {error && <p role="alert" className="err">{error}</p>}
                <button className="btn primary exit-submit" type="submit" disabled={saving}>
                  {saving ? 'Submitting…' : 'Submit details'}
                </button>
              </form>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
