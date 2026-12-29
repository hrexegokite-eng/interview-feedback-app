const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const INR = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

function displayDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  return match ? `${Number(match[3])} ${MONTHS[Number(match[2]) - 1]}, ${match[1]}` : '—';
}

function Header({ form }) {
  return (
    <header className="offer-letter-header">
      <div className="offer-letter-logo"><img src="/logo.png" alt="Go Kite Travel & Tours" /></div>
      <div className="offer-letter-company">
        <strong>{form.companyName || 'Go Kite Travel & Tours LLP'}</strong>
        <span>{form.companyAddress || 'Company address'}</span>
      </div>
    </header>
  );
}

function TermsPage({ form, page, title, terms }) {
  return (
    <article className="offer-letter-paper offer-letter-terms-page" style={{ '--offer-scale': form.previewScale }}>
      <Header form={form} />
      <div className="offer-letter-page-title">{title}</div>
      <div className="offer-letter-terms-content">{terms}</div>
      <footer className="offer-letter-page-footer">Page {page} of 5 · Confidential</footer>
    </article>
  );
}

export default function OfferLetterDocument({ form, previewScale = 1 }) {
  const data = { ...form, previewScale };
  const monthlyCtc = Number(form.annualCtc || 0) / 12;
  const components = [
    ['Basic Salary', form.basic],
    ['House Rent Allowance', form.hra],
    ['Special Allowance', form.special],
    ['Conveyance Allowance', form.conveyance],
    ['Medical Allowance', form.medical],
    ['Provident Fund', form.pf],
    ['Gratuity', form.gratuity],
  ];

  return (
    <div className="offer-letter-document">
      <article className="offer-letter-paper offer-letter-opening-page" style={{ '--offer-scale': previewScale }}>
        <Header form={data} />
        <div className="offer-letter-date">{displayDate(form.offerDate)}</div>
        <div className="offer-letter-candidate">
          <strong>{form.candidateName || 'Candidate name'}</strong>
          <span>{form.candidateAddress || 'Candidate address'}</span>
        </div>
        <h1>OFFER LETTER</h1>
        <p>Dear {form.candidateName || 'Candidate'},</p>
        <p>
          We are pleased to offer you the position of <strong>{form.position || 'Position'}</strong> in the
          <strong> {form.department || 'Department'}</strong> department at <strong>{form.location || 'Location'}</strong>.
          This offer is subject to the terms and conditions set out in this offer pack.
        </p>
        <p>
          Your proposed date of joining is <strong>{displayDate(form.joiningDate)}</strong>.
          You will report to <strong>{form.reportingTo || 'your reporting manager'}</strong>.
          Your initial probation period will be <strong>{form.probationMonths || '6'} months</strong>.
        </p>
        <p>
          Your annual cost to company is <strong>₹{INR.format(Number(form.annualCtc || 0))}</strong>.
          Detailed compensation and benefits are provided on the final page.
        </p>
        <p>
          Please sign and return the acceptance page by <strong>{displayDate(form.validUntil)}</strong>.
          If we do not receive your acceptance by that date, this offer may lapse.
        </p>
        <p>We look forward to welcoming you to Go Kite Travel &amp; Tours LLP.</p>
        <div className="offer-letter-signature">
          <div><strong>For {form.companyName || 'Go Kite Travel & Tours LLP'}</strong></div>
          <div className="offer-letter-signature-space" />
          <div><strong>{form.authorizedSignatory || 'Authorized Signatory'}</strong></div>
          <div>{form.signatoryDesignation || 'Human Resources'}</div>
        </div>
        <div className="offer-letter-acceptance-line">Candidate acceptance: ______________________________</div>
        <footer className="offer-letter-page-footer">Page 1 of 5 · Confidential</footer>
      </article>

      <TermsPage form={data} page={2} title="TERMS AND CONDITIONS — APPOINTMENT" terms={
        <>
          <h2>1. Appointment</h2>
          <p>Your appointment is effective from your date of joining and is subject to completion of all required pre-employment checks, submission of documents, and confirmation of the information provided by you.</p>
          <h2>2. Probation and confirmation</h2>
          <p>You will be on probation for {form.probationMonths || '6'} months from your date of joining. The probation period may be extended if performance or conduct requires further assessment. Confirmation will be communicated in writing.</p>
          <h2>3. Duties and reporting</h2>
          <p>You will perform the duties assigned to your position and any reasonable duties requested by the company. You will report to {form.reportingTo || 'your reporting manager'} and may be transferred, assigned, or relocated to another role, department, location, or entity as business needs require.</p>
          <h2>4. Working arrangements</h2>
          <p>Your normal working hours and weekly schedule will be communicated by your manager. You may be required to work additional hours or on non-standard schedules when the needs of the business require it.</p>
          <h2>5. Background and eligibility</h2>
          <p>Your appointment is conditional on satisfactory verification of identity, education, employment history, references, and any other checks considered necessary. You must promptly disclose any matter that may affect your eligibility or ability to perform the role.</p>
        </>
      } />

      <TermsPage form={data} page={3} title="TERMS AND CONDITIONS — CONDUCT" terms={
        <>
          <h2>6. Confidentiality and data protection</h2>
          <p>You must protect confidential company, client, employee, and business information. Confidential information may not be disclosed, copied, used, or retained except for authorized company purposes and must be returned or deleted when requested.</p>
          <h2>7. Intellectual property</h2>
          <p>All work, inventions, designs, documents, software, and other materials created during your employment and relating to company business will belong to the company to the extent permitted by applicable law.</p>
          <h2>8. Code of conduct</h2>
          <p>You must act honestly, professionally, and in the company’s best interests. You must comply with applicable laws, policies, instructions, anti-bribery rules, safety requirements, and information-security standards.</p>
          <h2>9. Leave and attendance</h2>
          <p>Leave and attendance will be governed by the company’s policies in effect from time to time. Leave is not an automatic entitlement and must be approved in accordance with policy.</p>
          <h2>10. Policies and changes</h2>
          <p>The company may amend policies, benefits, work arrangements, and reporting lines from time to time. The most current policy will apply where permitted by law.</p>
        </>
      } />

      <TermsPage form={data} page={4} title="TERMS AND CONDITIONS — SEPARATION" terms={
        <>
          <h2>11. Compensation and benefits</h2>
          <p>Your compensation is described on the final page. Salary and benefits may be revised, withdrawn, or replaced by the company subject to applicable law and the terms of the relevant plan.</p>
          <h2>12. Notice and termination</h2>
          <p>After confirmation, either party may terminate employment by giving {form.noticePeriod || '30'} days’ written notice or payment in lieu of notice, subject to applicable law and company policy. The company may terminate immediately for misconduct, breach, dishonesty, incapacity, or other lawful cause.</p>
          <h2>13. Separation obligations</h2>
          <p>On separation, you must return all company property, documents, devices, data, passwords, and records; settle outstanding obligations; and continue to protect confidential information and intellectual property.</p>
          <h2>14. Employment relationship</h2>
          <p>This offer does not guarantee continued employment for a fixed period. Employment may be terminated in accordance with applicable law and the terms of your appointment.</p>
          <h2>15. Governing law and interpretation</h2>
          <p>These terms are governed by the laws applicable at your work location. If a provision is invalid, the remaining provisions continue to apply. This offer pack and your appointment letter constitute the employment terms to the extent applicable.</p>
        </>
      } />

      <article className="offer-letter-paper offer-letter-compensation-page" style={{ '--offer-scale': previewScale }}>
        <Header form={data} />
        <div className="offer-letter-page-title">COMPENSATION &amp; ACCEPTANCE</div>
        <h2>Compensation summary</h2>
        <table className="offer-letter-compensation-table">
          <thead><tr><th>Component</th><th>Monthly (₹)</th><th>Annual (₹)</th></tr></thead>
          <tbody>
            {components.map(([name, annual]) => (
              <tr key={name}>
                <td>{name}</td>
                <td>{INR.format(Number(annual || 0) / 12)}</td>
                <td>{INR.format(Number(annual || 0))}</td>
              </tr>
            ))}
            <tr className="offer-letter-total"><td>Annual Cost to Company</td><td>{INR.format(monthlyCtc)}</td><td>{INR.format(Number(form.annualCtc || 0))}</td></tr>
          </tbody>
        </table>
        <p className="offer-letter-small">Compensation is subject to payroll, tax, statutory, and company policy deductions. The annual CTC shown above is the total cost to company and may differ from net take-home pay.</p>
        <h2>Acceptance</h2>
        <p>I have read and understood this offer pack and accept the appointment on the terms stated. I confirm that the information provided by me is complete and accurate.</p>
        <div className="offer-letter-acceptance-grid">
          <div><span>Candidate signature</span><b>____________________________</b></div>
          <div><span>Date</span><b>____________________________</b></div>
          <div><span>Candidate name</span><b>{form.candidateName || 'Candidate name'}</b></div>
          <div><span>Joining date</span><b>{displayDate(form.joiningDate)}</b></div>
        </div>
        <div className="offer-letter-hr-box">
          <strong>HR use only</strong>
          <span>Offer issued by: ____________________________</span>
          <span>Offer date: _________________________________</span>
          <span>Acceptance received: ________________________</span>
        </div>
        <footer className="offer-letter-page-footer">Page 5 of 5 · Confidential</footer>
      </article>
    </div>
  );
}
