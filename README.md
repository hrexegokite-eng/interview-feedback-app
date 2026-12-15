# Go Kite · Interview Feedback App

A modern interview scheduling and candidate feedback web application for Go Kite Travel & Tours.

## Features

- 📅 **Interview Scheduling**: Schedule multi-round interviews with customizable round names, interviewers, and timestamps.
- 📹 **Google Meet Integration**: Add Google Meet links per round; accessible by interviewers with one click.
- 📄 **CV / Resume Upload**: Upload candidate resumes (PDF, DOC, images) attached directly to candidates and interview rounds.
- 💬 **Interviewer Feedback Portal**: Dedicated tokenized feedback links (`/f/[token]`) for interviewers to record recommendations (Proceed, Hold, Reject) and notes.
- 💼 **HROps**: Includes manager-linked admin hierarchy, assignable HR Ops tickets with status tracking, dismissible assignment alerts, and due-date reminders, Full & Final (FNF) settlement, and payslip generation with attendance, salary components, deductions, live previews, and PDF printing.
- 🔒 **Authentication**: **Google OAuth 2.0** plus super-admin-created email/password accounts with required first-login password changes.
- 💬 **Team Chat**: Private direct messages in chronological order, sender-only edit/delete controls, unread counts in a notification bell, and optional desktop notifications while the workspace is open.
- 📊 **Hiring Dashboard**: View candidate pipeline status (Scheduled, Shortlisted for next round, On Hold, Rejected) with candidate profiles and timeline history.

## Environment Variables

| Variable | Description |
|---|---|
| `AUTH_SECRET` | 32+ character random secret for JWT signing |
| `SUPER_ADMIN_EMAIL` | *(Optional)* Initial super admin email (defaults to `hrops@gokitetours.com`) |
| `DATABASE_URL` | PostgreSQL connection string (e.g. Neon Postgres) |
| `NEON_API_KEY` | Neon API key with read access to the project |
| `NEON_PROJECT_ID` | Neon project ID used to read the plan and storage capacity |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth Client Secret |
| `SMTP_HOST` | *(Required for salary and late-coming emails)* SMTP server host (Google: `smtp.gmail.com`) |
| `SMTP_PORT` | *(Required for salary and late-coming emails)* SMTP port (`587` for STARTTLS, `465` for SSL/TLS) |
| `SMTP_USER` | *(Required for salary and late-coming emails)* Google account email address |
| `SMTP_PASS` | *(Required for salary and late-coming emails)* Google App Password |
| `EMAIL_FROM` | *(Required for salary and late-coming emails)* Sender name and address, matching the Google account |
| `LATE_COMING_HR_EMAIL` | *(Optional for late-coming notifications)* HR address to BCC on each notification |

The configured super admin email is seeded into the database automatically. Only that account and admins explicitly added from **Super Admin** can access the workspace. Super admins can allow Google sign-in or create email/password users with a temporary password; custom users must change that password at first sign-in. Super admins can allocate active workspace modules to each admin individually. Set `SUPER_ADMIN_EMAIL` in production before the first deployment; it defaults to `hrops@gokitetours.com`. Development sign-in is disabled in production.

The **HROps** module is available from the workspace portal and contains **HR Ops Tickets**, **Late Coming**, **Full & Final Settlement (FNF)**, and **Payslip Generator**. Super admins can link HROps admins in a manager hierarchy and assign tickets to HROps admins. Ticket creators, assignees, and their managers can view and update tickets in their reporting chain. Assignees receive a dismissible in-app alert when work is allocated, visible at login and while the workspace is active. Creators and assignees also receive browser notifications on due dates and daily while overdue when HROps is open; browser notification permission must be enabled for those reminders. FNF settlements and payslips share employee folders: either tool can save to a new or existing employee folder, and records can be reopened, updated, and deleted. An authorized admin can share an employee folder through the device share sheet where supported, or download a confidential PDF containing all saved FNF settlements and payslips. The PDF is generated on demand and is not published as a public link. Payslips support attendance and week-off calculations, editable earnings and deductions, and optional logos. Super admins can enable HROps workspace-wide and allocate it to individual admins.

## HROps late-coming engine

HROps admins can import an `.xlsx` workbook containing an `Attendance` sheet (date in column A, employee name in B, status in E) and an `Employee_Master` sheet (employee name in A, employee email in B, manager email in D). An optional `Email_Log` sheet (date in A, employee name in B, status in C) imports previous sends. Rows marked `Late` are recorded by employee and date; re-importing the same workbook updates those records rather than duplicating them. The dashboard shows repeat-arrival counts and lets an admin send each notification individually after confirmation. The employee receives the email, the manager is copied when listed, and `LATE_COMING_HR_EMAIL` is BCC'd when configured. SMTP settings are required. A send attempt is recorded before delivery to prevent accidental duplicate notifications; after a failed or uncertain send, check the sender mailbox before taking further action. This workflow uses the workbook's existing `Late` status and does not infer lateness from clock-in times.

## HROps salary revision emails

Super admins can preview and explicitly send salary revision and designation emails to employees listed in the HRMS directory, with optional CC, BCC, and a custom plain-text body. Configure the SMTP environment variables above. For Google, enable 2-Step Verification and create an App Password; use its 16-character value without spaces for `SMTP_PASS`, not the normal account password. The workflow sends only after the administrator reviews and confirms the message.

## Getting Started

For local development, `DATABASE_URL` can be left unset; the app uses a local PGlite database in `.pgdata`. A fresh local database starts empty.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the app.

## Production database

Production requires a persistent PostgreSQL database. Create a database (for example, on Neon), then add its connection string as `DATABASE_URL` in the hosting provider's production environment variables. On Vercel, configure it under **Project Settings → Environment Variables** and redeploy. Do not rely on the local PGlite database for production: production requests fail clearly if `DATABASE_URL` is missing or invalid rather than silently using temporary storage.

After deployment, verify the database connection at `/api/db-check`; it should report `Neon Serverless Postgres` and `status: connected`. Candidate, interview-round, and uploaded-file data are stored in that shared PostgreSQL database, so authorized users see the same records from different devices.

The Super Admin database storage tab reads current database size from PostgreSQL and plan capacity from the Neon API. Configure `NEON_API_KEY` and `NEON_PROJECT_ID` in the server environment. Free-plan projects show their 1 GB project allowance; usage-based Neon plans show that there is no fixed capacity.

The app no longer inserts sample candidates automatically. Existing records are not deleted when deploying this change; review and remove any old demo records from the production database separately if needed.
