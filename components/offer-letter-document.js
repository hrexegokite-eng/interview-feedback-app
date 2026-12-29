const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const INR = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

function ordinal(day) {
  if (day % 100 >= 11 && day % 100 <= 13) return `${day}th`;
  if (day % 10 === 1) return `${day}st`;
  if (day % 10 === 2) return `${day}nd`;
  if (day % 10 === 3) return `${day}rd`;
  return `${day}th`;
}

function joiningDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  return match ? `${ordinal(Number(match[3]))} ${MONTHS[Number(match[2]) - 1]} ${match[1]}` : '—';
}

function Header() {
  return (
    <header className="offer-letter-header">
      <div className="offer-letter-logo"><img src="/logo.png" alt="Go Kite Travel & Tours" /></div>
      <div className="offer-letter-company">
        <strong>Go Kite Travel &amp; Tours Pvt Ltd</strong>
        <span>Head Office Branch</span>
      </div>
    </header>
  );
}

function Page({ children, page, className = '' }) {
  return (
    <article className={`offer-letter-paper ${className}`}>
      <Header />
      {children}
      <footer className="offer-letter-page-footer">Page {page} of 5</footer>
    </article>
  );
}

function TermRow({ label, children }) {
  return (
    <tr>
      <th>{label}</th>
      <td>{children}</td>
    </tr>
  );
}

export default function OfferLetterDocument({ form, previewScale = 1 }) {
  const monthly = [
    ['Basic salary', Number(form.basic || 0)],
    ['Dearness Allowances', Number(form.dearness || 0)],
    ['House Rent Allowances', Number(form.hra || 0)],
    ['Conveyance Allowances', Number(form.conveyance || 0)],
    ['Medical Allowances', Number(form.medical || 0)],
  ];
  const gross = monthly.reduce((sum, [, value]) => sum + value, 0);
  const candidate = `${form.candidateTitle || 'Ms.'} ${form.candidateName || 'Candidate name'}`.trim();
  const address = form.candidateAddress || 'Candidate address';
  const email = form.candidateEmail || 'candidate@email.com';
  const mobile = form.candidateMobile || '+91 0000000000';

  return (
    <div className="offer-letter-document" style={{ '--offer-scale': previewScale }}>
      <Page page={1} className="offer-letter-opening-page">
        <div className="offer-letter-to">
          <span>To,</span>
          <strong>{candidate},</strong>
          <span>{address}</span>
          <span>Email: {email}</span>
          <span>Mob No: {mobile}</span>
        </div>
        <h1>OFFER LETTER</h1>
        <p>Dear {candidate},</p>
        <p>With reference to your resume submitted to us and the discussion you had with Go Kite Travel &amp; Tours Pvt Ltd; we are pleased to confirm our offer of employment to you for a Regular full-time position with the Organization as <strong>{form.position || 'HR Generalist'}</strong> you are expected to join on <strong>{joiningDate(form.joiningDate)}</strong> at our <strong>{form.location || 'Head Office Branch'}</strong> by <strong>{form.joiningTime || '10am'}</strong>.</p>
        <p>The details of our offer, including the terms and conditions of your employment, are attached as Annexure “A.” Please take the time to carefully review our offer. This letter, along with the enclosed Annexures, outlines the obligations of both Go Kite Travel &amp; Tours Pvt Ltd and yourself with respect to your employment conditions. It details the terms and condition of your employment with the Organization and will form our mutually agreed upon employment contract with you once signed.</p>
        <p>You are advised to report for duty along with following documents in original and complete set of photocopies for our verification and records:</p>
        <ol>
          <li>Copies of certificates in support of your educational qualifications.</li>
          <li>Copies of certificates in support of your work experience.</li>
          <li>Salary certificate / Pay slips of the last three months, if applicable.</li>
          <li>Copies of any two Photo Identity Proofs (Aadhaar Card / Electoral ID Card / Passport / Driving License).</li>
          <li>Copies of your Bank account passbook or current month statement.</li>
          <li>Two recent passport size photographs.</li>
        </ol>
        <p>Accepting employment will be conditional upon agreeing to and signing the attached copy of this letter and the attached Annexure(s), initialing each page in the right-hand corner.</p>
        <p>{candidate}, we look forward to welcoming you to the Go Kite Travel &amp; Tours Pvt Ltd team and wish you a successful and rewarding career with us.</p>
        <div className="offer-letter-signatures">
          <div>
            <strong>Sincerely,</strong>
            <span className="offer-letter-signature-space" />
            <strong>Umer Muqthar</strong>
            <span>Exe. Director</span>
          </div>
          <div>
            <strong>Best Wishes,</strong>
            <span className="offer-letter-signature-space" />
            <strong>Zaid Ameen</strong>
            <span>CMD</span>
          </div>
        </div>
        <div className="offer-letter-address">
          <span>Address: 2nd Floor, Fair Mount Tower</span>
          <span>Mavoor Road, Calicut – 673004</span>
          <span>Mob: +91 9846250088</span>
          <span>Website: www.gokitetours.com</span>
        </div>
      </Page>

      <Page page={2} className="offer-letter-annexure-page">
        <h1>Annexure A</h1>
        <h2>Go Kite Travel &amp; Tours Pvt Ltd</h2>
        <h3>Terms and Conditions of Employment</h3>
        <p>The following outlines the terms and conditions of employment with Go Kite Travel &amp; Tours Pvt Ltd. The Organization reserves the right to change these terms and conditions as necessary, with due notice.</p>
        <table className="offer-letter-terms-table">
          <tbody>
            <TermRow label="Title">{form.position || 'HR Generalist'}</TermRow>
            <TermRow label="Initial Reporting Relationship">{form.reporting || 'HR Manager'}</TermRow>
            <TermRow label="Salary">Refer Annexure B</TermRow>
            <TermRow label="Status">Full-time</TermRow>
            <TermRow label="Payroll Schedule">Your salary will be paid to you on a monthly basis, less required deductions, (through direct transfer/deposit to A/c) OR (by cheque).</TermRow>
            <TermRow label="Office Timing">10:00 AM to 6:00 PM</TermRow>
            <TermRow label="Benefits">You shall be entitled to participate in all benefit plans of Go Kite Travel &amp; Tours Pvt Ltd as may be made available to employees of Go Kite Travel &amp; Tours Pvt Ltd from time to time for which you are eligible.<br />You will receive complete details of all benefits plans as part of your new employee orientation, and enrolment will take place (immediately) OR (once you meet the eligibility criteria).</TermRow>
            <TermRow label="Probationary Period">To assess your fitment within Go Kite Travel &amp; Tours Pvt Ltd, the first 90 Days of your employment will constitute a probationary period. Post probation period, based on your achievement of your KPIs the tenure will be confirmed with our organization. At any time during this probationary period, the company may terminate your employment without cause and without advance notice</TermRow>
            <TermRow label="Policies and Standards">Go Kite Travel &amp; Tours Pvt Ltd has established a variety of policies and standards that ensure a safe, enjoyable working environment. During the period of your employment with us, you agree to be bound by these policies and standards, and any future policies and standards that are reasonably introduced by the organization. It is agreed that the introduction and administration of these policies is within the sole discretion of Go Kite Travel &amp; Tours Pvt Ltd and these policies do not form a part of this Agreement. It is agreed that if Go Kite Travel &amp; Tours Pvt Ltd introduces, amends or deletes employment-related policies as conditions warrant that such introduction, deletion or amendment does not constitute a breach of this Agreement.</TermRow>
            <TermRow label="Confidentiality and Intellectual Property">Our Offer of employment is conditional upon you agreeing to and abiding by the “Confidentiality and Proprietary Information Agreement.”</TermRow>
          </tbody>
        </table>
      </Page>

      <Page page={3} className="offer-letter-annexure-page offer-letter-page-three">
        <table className="offer-letter-terms-table offer-letter-page-three-table">
          <tbody>
            <TermRow label="Changes to Duties and/or Compensation">If your duties or compensation should change during the course of your employment with Organization, the validity of our agreement will not be affected. In addition, if one or more of the provisions in our agreement is deemed void by law, then the remaining provisions will continue in full force and effect.</TermRow>
            <TermRow label="Resignation">If you wish to resign your employment with, you will be required to provide 30 Days written notice. The employee shall be required to serve the full notice period as stipulated in the employment terms in the event of resignation or separation. The Company reserves the absolute and sole discretion to decide whether to accept a reduced notice period or grant early release. In the event the employee fails, refuses, or is unable to serve the full notice period, the Company shall have the unconditional right to recover salary in lieu of the unserved notice period.<br /><br />Such recovery may be affected by adjustment and deduction from any and all amounts payable to the employee, including but not limited to earned salary, variable pay, incentives, bonuses, leave encashment, reimbursements, or any other dues. In case the recoverable amount exceeds the payable dues, the employee shall remain liable to pay the balance amount to the Company, and the Company reserves the right to initiate appropriate recovery proceedings.<br /><br />Approval of leave during the notice period shall be strictly at the sole discretion of the Company. The Company reserves the right to deny any leave request during the notice period and require the employee to serve the full notice period without adjustment of leave.<br /><br />Further, if the employee has availed leave in excess of the eligible accrued balance at the time of separation, the Company shall have the right to recover the equivalent amount from the final settlement or directly from the employee. The full and final settlement shall be processed only after adjustment of all recoverable amounts, completion of the required notice period obligations, and clearance of all Company assets and responsibilities, in accordance with Company policy.</TermRow>
            <TermRow label="Termination">After the end of your probationary period, your service may be terminated with 30 Days’ notice period from either side or basic salary in lieu thereof. Any false, forged, or misleading documents or certificates will be considered a breach of this offer, and may result in immediate termination of employment at the company’s discretion. In case of termination, as a result of disciplinary action, the employee may be relieved of his duty with immediate effect as per the policy.</TermRow>
            <TermRow label="Legal Advice">If you are uncertain about the contents of this offer, we suggest that it may be advisable to seek independent legal advice prior to signing.</TermRow>
          </tbody>
        </table>
      </Page>

      <Page page={4} className="offer-letter-annexure-page offer-letter-page-four">
        <table className="offer-letter-terms-table">
          <tbody>
            <TermRow label="Commitment">A minimum commitment of one year from the date of joining is expected, subject to satisfactory performance and contributions as assessed by the management. Relevant documents will be provided only upon successful completion of this period.</TermRow>
          </tbody>
        </table>
      </Page>

      <Page page={5} className="offer-letter-annexure-page offer-letter-page-five">
        <h1>Annexure B</h1>
        <h2>Salary Break-up</h2>
        <table className="offer-letter-salary-table">
          <thead><tr><th>Components</th><th>Monthly CTC</th><th>Annual CTC</th></tr></thead>
          <tbody>
            {monthly.map(([name, value]) => (
              <tr key={name}><td>{name}</td><td>{INR.format(value)}</td><td>{INR.format(value * 12)}</td></tr>
            ))}
            <tr className="offer-letter-gross"><td>Gross Salary</td><td>{INR.format(gross)}</td><td>{INR.format(gross * 12)}</td></tr>
          </tbody>
        </table>
        <p className="offer-letter-salary-note">Note: All salary-related deductions, including statutory contributions and other applicable deductions, will be carried out as per company policy and in compliance with the prevailing national and state laws and regulations.</p>
        <h2>Acknowledgement &amp; Acceptance of the Offer</h2>
        <p className="offer-letter-acceptance-copy">“I have read the above terms and conditions and acknowledge them and herewith accept the same”. I have also read &amp; understood Annexure – A &amp; B attached herewith this letter and agree to accept them.</p>
        <div className="offer-letter-acceptance-fields">
          <div><span>Place:</span><b>____________________________</b></div>
          <div><span>Date:</span><b>____________________________</b></div>
          <div><span>Signature</span><b>____________________________</b></div>
          <div><span>Mr./Ms.</span><b>{candidate}</b></div>
        </div>
      </Page>
    </div>
  );
}
