import { neon } from '@neondatabase/serverless';
import { PGlite } from '@electric-sql/pglite';
import path from 'path';

function isNeonConfigured() {
  const url = process.env.DATABASE_URL || '';
  return (
    (url.startsWith('postgres://') || url.startsWith('postgresql://')) &&
    !url.includes('paste-from-neon')
  );
}

function isProduction() {
  return process.env.NODE_ENV === 'production';
}

const globalForDb = globalThis;
const superAdminEmail = () => (process.env.SUPER_ADMIN_EMAIL || 'hrops@gokitetours.com').trim().toLowerCase();
// Bump this when adding database migrations so initialized deployments apply them once.
const CURRENT_DATABASE_SCHEMA_VERSION = 17;

let neonInitPromise = null;
let managementSchemaPromise = null;
let feedbackFormsSchemaPromise = null;

function createPGliteRunner(pg) {
  return (strings, ...values) => {
    let query = '';
    const params = [];
    for (let i = 0; i < strings.length; i++) {
      query += strings[i];
      if (i < values.length) {
        params.push(values[i]);
        query += '$' + params.length;
      }
    }
    return pg.query(query, params).then((result) => result.rows);
  };
}

async function ensureCandidateStatusConstraint(run, runtime) {
  const initializedKey = `__${runtime}CandidateStatusConstraintInitialized`;
  const promiseKey = `__${runtime}CandidateStatusConstraintPromise`;
  if (globalForDb[initializedKey]) return;
  if (!globalForDb[promiseKey]) {
    globalForDb[promiseKey] = (async () => {
      await run`ALTER TABLE candidates DROP CONSTRAINT IF EXISTS candidates_status_check`;
      await run`
        ALTER TABLE candidates ADD CONSTRAINT candidates_status_check
        CHECK (status IN ('scheduled', 'proceed', 'hold', 'reject', 'complete'))
      `;
      globalForDb[initializedKey] = true;
    })().catch((error) => {
      globalForDb[promiseKey] = null;
      throw error;
    });
  }
  return globalForDb[promiseKey];
}

async function ensureManagementSchema(run) {
  if ((globalForDb.__managementSchemaVersion || 0) >= CURRENT_DATABASE_SCHEMA_VERSION) return;
  if (!managementSchemaPromise) {
    managementSchemaPromise = (async () => {
      await run`
        CREATE TABLE IF NOT EXISTS admin_users (
          email TEXT PRIMARY KEY,
          role TEXT NOT NULL CHECK (role IN ('admin', 'superadmin')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          created_by TEXT,
          manager_email TEXT REFERENCES admin_users(email) ON DELETE SET NULL,
          password_hash TEXT,
          must_change_password BOOLEAN NOT NULL DEFAULT false
        )
      `;
      await run`ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS manager_email TEXT REFERENCES admin_users(email) ON DELETE SET NULL`;
      await run`ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS password_hash TEXT`;
      await run`ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false`;
      await run`
        CREATE TABLE IF NOT EXISTS admin_password_login_attempts (
          email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
          client_key TEXT NOT NULL,
          failed_attempts INT NOT NULL DEFAULT 0,
          window_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          locked_until TIMESTAMPTZ,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (email, client_key)
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS workspace_modules (
          key TEXT PRIMARY KEY,
          enabled BOOLEAN NOT NULL DEFAULT false,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_by TEXT
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS admin_module_access (
          admin_email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
          module_key TEXT NOT NULL REFERENCES workspace_modules(key) ON DELETE CASCADE,
          enabled BOOLEAN NOT NULL DEFAULT false,
          PRIMARY KEY (admin_email, module_key)
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS admin_audit_log (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          actor_email TEXT NOT NULL,
          action TEXT NOT NULL,
          target TEXT,
          details JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS chat_conversations (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          participant_one_email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
          participant_two_email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
          participant_one_read_at TIMESTAMPTZ,
          participant_two_read_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          CHECK (participant_one_email COLLATE "C" < participant_two_email COLLATE "C"),
          UNIQUE (participant_one_email, participant_two_email)
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS chat_attachments (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          uploader_email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
          filename TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size INT NOT NULL CHECK (size BETWEEN 1 AND 15728640),
          data BYTEA NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS chat_messages (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          conversation_id UUID NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
          sender_email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
          body TEXT NOT NULL DEFAULT '' CHECK (char_length(body) <= 4000),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          edited_at TIMESTAMPTZ,
          delivered_at TIMESTAMPTZ,
          attachment_id UUID REFERENCES chat_attachments(id) ON DELETE SET NULL,
          reply_to_message_id UUID REFERENCES chat_messages(id) ON DELETE SET NULL,
          forwarded_from_email TEXT REFERENCES admin_users(email) ON DELETE SET NULL,
          CONSTRAINT chat_messages_body_or_attachment_check CHECK (char_length(btrim(body)) > 0 OR attachment_id IS NOT NULL)
        )
      `;
      await run`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ`;
      await run`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment_id UUID REFERENCES chat_attachments(id) ON DELETE SET NULL`;
      await run`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS reply_to_message_id UUID REFERENCES chat_messages(id) ON DELETE SET NULL`;
      await run`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS forwarded_from_email TEXT REFERENCES admin_users(email) ON DELETE SET NULL`;
      await run`ALTER TABLE chat_messages ALTER COLUMN body SET DEFAULT ''`;
      await run`ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_body_check`;
      await run`ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_body_or_attachment_check`;
      await run`
        ALTER TABLE chat_messages
        ADD CONSTRAINT chat_messages_body_or_attachment_check
        CHECK (char_length(body) <= 4000 AND (char_length(btrim(body)) > 0 OR attachment_id IS NOT NULL))
      `;
      await run`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ`;
      await run`
        CREATE TABLE IF NOT EXISTS chat_message_reactions (
          message_id UUID NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
          reactor_email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
          emoji TEXT NOT NULL CHECK (emoji IN ('👍', '❤️', '😂', '😮', '😢', '🙏', '🎉', '🔥')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (message_id, reactor_email)
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS chat_typing (
          conversation_id UUID NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
          user_email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (conversation_id, user_email)
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS chat_statuses (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          author_email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
          body TEXT NOT NULL DEFAULT '',
          attachment_id UUID REFERENCES chat_attachments(id) ON DELETE SET NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          CHECK (char_length(body) <= 500 AND (char_length(btrim(body)) > 0 OR attachment_id IS NOT NULL))
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS chat_calls (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          conversation_id UUID NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
          caller_email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
          callee_email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
          mode TEXT NOT NULL CHECK (mode IN ('audio', 'video')),
          status TEXT NOT NULL DEFAULT 'ringing' CHECK (status IN ('ringing', 'accepted', 'rejected', 'ended', 'missed')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          ended_at TIMESTAMPTZ,
          CHECK (caller_email <> callee_email)
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS chat_call_signals (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          call_id UUID NOT NULL REFERENCES chat_calls(id) ON DELETE CASCADE,
          sender_email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
          signal JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await run`CREATE INDEX IF NOT EXISTS chat_conversations_updated_at_idx ON chat_conversations (updated_at DESC)`;
      await run`CREATE INDEX IF NOT EXISTS chat_messages_conversation_created_idx ON chat_messages (conversation_id, created_at DESC)`;
      await run`CREATE INDEX IF NOT EXISTS chat_statuses_created_idx ON chat_statuses (created_at DESC)`;
      await run`CREATE INDEX IF NOT EXISTS chat_calls_participants_status_idx ON chat_calls (caller_email, callee_email, status, updated_at DESC)`;
      await run`CREATE INDEX IF NOT EXISTS chat_call_signals_call_created_idx ON chat_call_signals (call_id, created_at DESC)`;
      await run`
        INSERT INTO admin_users (email, role) VALUES (${superAdminEmail()}, 'superadmin')
        ON CONFLICT (email) DO UPDATE SET role = 'superadmin'
      `;
      await run`
        UPDATE admin_users SET role = 'admin'
        WHERE role = 'superadmin' AND email <> ${superAdminEmail()}
      `;
      await run`
        INSERT INTO workspace_modules (key, enabled) VALUES
          ('interview-feedback', true),
          ('exit-form', false),
          ('employee-directory', true),
          ('team-chat', true),
          ('recruitment', true)
        ON CONFLICT (key) DO NOTHING
      `;
      await run`
        INSERT INTO workspace_modules (key, enabled, updated_at, updated_by)
        SELECT 'hrops', enabled, updated_at, updated_by
        FROM workspace_modules
        WHERE key = 'fnf'
        ON CONFLICT (key) DO NOTHING
      `;
      await run`INSERT INTO workspace_modules (key, enabled) VALUES ('hrops', true) ON CONFLICT (key) DO NOTHING`;
      await run`
        INSERT INTO admin_module_access (admin_email, module_key, enabled)
        SELECT admin_email, 'hrops', enabled
        FROM admin_module_access
        WHERE module_key = 'fnf'
        ON CONFLICT (admin_email, module_key) DO NOTHING
      `;
      await run`
        CREATE TABLE IF NOT EXISTS recruitment_jobs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          title TEXT NOT NULL,
          location TEXT NOT NULL DEFAULT '',
          employment_type TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL,
          requirements TEXT NOT NULL DEFAULT '',
          closing_date DATE,
          status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
          token TEXT NOT NULL UNIQUE DEFAULT md5(random()::text || clock_timestamp()::text),
          created_by TEXT REFERENCES admin_users(email) ON DELETE SET NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS recruitment_applications (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          job_id UUID NOT NULL REFERENCES recruitment_jobs(id) ON DELETE CASCADE,
          full_name TEXT NOT NULL,
          email TEXT NOT NULL,
          phone TEXT NOT NULL DEFAULT '',
          cover_letter TEXT NOT NULL DEFAULT '',
          cv_upload_id UUID REFERENCES uploads(id) ON DELETE SET NULL,
          cv_filename TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'shortlisted', 'rejected')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await run`CREATE INDEX IF NOT EXISTS recruitment_jobs_status_created_idx ON recruitment_jobs (status, created_at DESC)`;
      await run`CREATE INDEX IF NOT EXISTS recruitment_applications_job_created_idx ON recruitment_applications (job_id, created_at DESC)`;
      await run`
        INSERT INTO admin_module_access (admin_email, module_key, enabled)
        SELECT a.email, m.key, m.enabled
        FROM admin_users a CROSS JOIN workspace_modules m
        ON CONFLICT (admin_email, module_key) DO NOTHING
      `;
      await run`DELETE FROM admin_module_access WHERE module_key = 'fnf'`;
      await run`DELETE FROM workspace_modules WHERE key = 'fnf'`;
      await run`
        CREATE TABLE IF NOT EXISTS hrops_people (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          person_key TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          employee_id TEXT NOT NULL DEFAULT '',
          profile JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_by TEXT REFERENCES admin_users(email) ON DELETE SET NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS employee_directory_hidden_people (
          person_id UUID PRIMARY KEY REFERENCES hrops_people(id) ON DELETE CASCADE,
          hidden_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS employee_directory_hrms_people (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name TEXT NOT NULL,
          phone TEXT NOT NULL UNIQUE,
          email TEXT NOT NULL DEFAULT '',
          department TEXT NOT NULL,
          staff_type TEXT NOT NULL DEFAULT '',
          source_report_date DATE NOT NULL,
          imported_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS fnf_settlements (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          person_id UUID REFERENCES hrops_people(id) ON DELETE SET NULL,
          company_name TEXT NOT NULL,
          employee_name TEXT NOT NULL,
          employee_id TEXT NOT NULL DEFAULT '',
          data JSONB NOT NULL,
          created_by TEXT REFERENCES admin_users(email) ON DELETE SET NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await run`ALTER TABLE fnf_settlements ADD COLUMN IF NOT EXISTS person_id UUID REFERENCES hrops_people(id) ON DELETE SET NULL`;
      await run`ALTER TABLE fnf_settlements DROP CONSTRAINT IF EXISTS fnf_settlements_person_id_fkey`;
      await run`
        ALTER TABLE fnf_settlements
        ADD CONSTRAINT fnf_settlements_person_id_fkey
        FOREIGN KEY (person_id) REFERENCES hrops_people(id) ON DELETE CASCADE
      `;
      await run`
        WITH legacy AS (
          SELECT
            CASE WHEN btrim(employee_id) <> ''
              THEN 'employee:' || lower(btrim(employee_id))
              ELSE 'name:' || lower(btrim(employee_name))
            END AS person_key,
            employee_name AS name,
            employee_id,
            jsonb_strip_nulls(jsonb_build_object(
              'department', nullif(data->>'department', ''),
              'designation', nullif(data->>'designation', ''),
              'dateJoined', nullif(data->>'dateOfJoining', '')
            )) AS profile,
            created_by,
            updated_at
          FROM fnf_settlements
          WHERE btrim(employee_name) <> ''
        ), people AS (
          SELECT DISTINCT ON (person_key) person_key, name, employee_id, profile, created_by
          FROM legacy
          ORDER BY person_key, updated_at DESC
        )
        INSERT INTO hrops_people (person_key, name, employee_id, profile, created_by)
        SELECT person_key, name, employee_id, profile, created_by FROM people
        ON CONFLICT (person_key) DO NOTHING
      `;
      await run`
        UPDATE fnf_settlements f
        SET person_id = p.id
        FROM hrops_people p
        WHERE f.person_id IS NULL
          AND p.person_key = CASE WHEN btrim(f.employee_id) <> ''
            THEN 'employee:' || lower(btrim(f.employee_id))
            ELSE 'name:' || lower(btrim(f.employee_name))
          END
      `;
      await run`CREATE INDEX IF NOT EXISTS fnf_settlements_person_id_idx ON fnf_settlements (person_id)`;
      await run`CREATE INDEX IF NOT EXISTS fnf_settlements_updated_at_idx ON fnf_settlements (updated_at DESC)`;
      await run`
        CREATE TABLE IF NOT EXISTS payslips (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          person_id UUID NOT NULL REFERENCES hrops_people(id) ON DELETE CASCADE,
          company_name TEXT NOT NULL,
          month TEXT NOT NULL,
          data JSONB NOT NULL,
          pdf_data BYTEA,
          created_by TEXT REFERENCES admin_users(email) ON DELETE SET NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await run`ALTER TABLE payslips ADD COLUMN IF NOT EXISTS pdf_data BYTEA`;
      await run`CREATE INDEX IF NOT EXISTS payslips_person_month_idx ON payslips (person_id, month DESC)`;
      await run`CREATE INDEX IF NOT EXISTS payslips_updated_at_idx ON payslips (updated_at DESC)`;
      await run`
        CREATE TABLE IF NOT EXISTS hrops_tickets (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          due_date DATE NOT NULL,
          priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
          status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed')),
          created_by TEXT REFERENCES admin_users(email) ON DELETE SET NULL,
          assigned_to TEXT REFERENCES admin_users(email) ON DELETE SET NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          completed_at TIMESTAMPTZ
        )
      `;
      await run`ALTER TABLE hrops_tickets ADD COLUMN IF NOT EXISTS assigned_to TEXT REFERENCES admin_users(email) ON DELETE SET NULL`;
      await run`CREATE INDEX IF NOT EXISTS hrops_tickets_due_status_idx ON hrops_tickets (due_date, status)`;
      await run`
        CREATE TABLE IF NOT EXISTS hrops_google_task_sync (
          ticket_id UUID PRIMARY KEY REFERENCES hrops_tickets(id) ON DELETE CASCADE,
          google_tasklist_id TEXT NOT NULL,
          google_task_id TEXT NOT NULL,
          google_updated_at TIMESTAMPTZ,
          synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          last_error TEXT
        )
      `;
      await run`CREATE INDEX IF NOT EXISTS hrops_google_task_sync_google_task_idx ON hrops_google_task_sync (google_tasklist_id, google_task_id)`;
      await run`
        CREATE TABLE IF NOT EXISTS hrops_ticket_notifications (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          ticket_id UUID NOT NULL REFERENCES hrops_tickets(id) ON DELETE CASCADE,
          recipient_email TEXT NOT NULL REFERENCES admin_users(email) ON DELETE CASCADE,
          ticket_title TEXT NOT NULL,
          assigned_by TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          dismissed_at TIMESTAMPTZ
        )
      `;
      await run`CREATE INDEX IF NOT EXISTS hrops_ticket_notifications_recipient_idx ON hrops_ticket_notifications (recipient_email, dismissed_at, created_at DESC)`;
      globalForDb.__managementSchemaInitialized = true;
      globalForDb.__managementSchemaVersion = CURRENT_DATABASE_SCHEMA_VERSION;
    })().catch((err) => {
      managementSchemaPromise = null;
      throw err;
    });
  }
  return managementSchemaPromise;
}

async function ensureFeedbackFormsSchema(run) {
  if (globalForDb.__feedbackFormsSchemaInitialized) return;
  if (!feedbackFormsSchemaPromise) {
    feedbackFormsSchemaPromise = (async () => {
      await run`
        CREATE TABLE IF NOT EXISTS feedback_forms (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name TEXT NOT NULL,
          questions JSONB NOT NULL,
          version INT NOT NULL DEFAULT 1,
          active BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await run`CREATE UNIQUE INDEX IF NOT EXISTS feedback_forms_name_unique ON feedback_forms (lower(name))`;
      await run`ALTER TABLE candidates ADD COLUMN IF NOT EXISTS feedback_form_id UUID REFERENCES feedback_forms(id) ON DELETE SET NULL`;
      await run`ALTER TABLE rounds ADD COLUMN IF NOT EXISTS form_snapshot JSONB`;
      await run`CREATE INDEX IF NOT EXISTS rounds_token_idx ON rounds (token)`;
      globalForDb.__feedbackFormsSchemaInitialized = true;
    })().catch((error) => {
      feedbackFormsSchemaPromise = null;
      throw error;
    });
  }
  return feedbackFormsSchemaPromise;
}

async function ensureNeonInit() {
  const run = neon(process.env.DATABASE_URL);
  if (globalForDb.__neonInitialized) {
    await ensureCandidateStatusConstraint(run, 'neon');
    await ensureManagementSchema(run);
    await ensureFeedbackFormsSchema(run);
    return;
  }
  if (!neonInitPromise) {
    neonInitPromise = (async () => {
      await run`
        CREATE TABLE IF NOT EXISTS app_schema_state (
          name TEXT PRIMARY KEY,
          version INTEGER NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      const schemaState = await run`
        SELECT version
        FROM app_schema_state
        WHERE name = 'application'
      `;
      if (Number(schemaState[0]?.version) >= CURRENT_DATABASE_SCHEMA_VERSION) {
        globalForDb.__neonInitialized = true;
        globalForDb.__neonCandidateStatusConstraintInitialized = true;
        globalForDb.__managementSchemaInitialized = true;
        globalForDb.__managementSchemaVersion = CURRENT_DATABASE_SCHEMA_VERSION;
        globalForDb.__feedbackFormsSchemaInitialized = true;
        return;
      }

      await run`
        CREATE TABLE IF NOT EXISTS candidates (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name TEXT NOT NULL,
          role TEXT,
          status TEXT NOT NULL DEFAULT 'scheduled',
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await ensureCandidateStatusConstraint(run, 'neon');
      await run`ALTER TABLE candidates ADD COLUMN IF NOT EXISTS bcu TEXT`;
      await run`
        CREATE TABLE IF NOT EXISTS rounds (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          candidate_id UUID NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
          round_no INT NOT NULL,
          name TEXT,
          interviewer TEXT,
          scheduled_at TIMESTAMPTZ,
          token TEXT NOT NULL DEFAULT md5(random()::text || clock_timestamp()::text),
          decision TEXT,
          note TEXT,
          submitted_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          meet_link TEXT,
          cv_url TEXT,
          cv_filename TEXT
        )
      `;
      await run`ALTER TABLE rounds ADD COLUMN IF NOT EXISTS meet_link TEXT`;
      await run`ALTER TABLE rounds ADD COLUMN IF NOT EXISTS cv_url TEXT`;
      await run`ALTER TABLE rounds ADD COLUMN IF NOT EXISTS cv_filename TEXT`;
      await run`ALTER TABLE rounds ADD COLUMN IF NOT EXISTS evaluation JSONB`;

      await run`
        CREATE TABLE IF NOT EXISTS uploads (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          filename TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size INT NOT NULL,
          data BYTEA NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS exit_forms (
          token TEXT PRIMARY KEY,
          responses JSONB,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          submitted_at TIMESTAMPTZ
        )
      `;
      await run`
        CREATE TABLE IF NOT EXISTS general_form_submissions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          full_name TEXT NOT NULL,
          department TEXT NOT NULL,
          tshirt_size TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `;
      await ensureManagementSchema(run);
      await ensureFeedbackFormsSchema(run);
      await run`
        INSERT INTO app_schema_state (name, version)
        VALUES ('application', ${CURRENT_DATABASE_SCHEMA_VERSION})
        ON CONFLICT (name) DO UPDATE
        SET version = EXCLUDED.version, updated_at = now()
      `;
      globalForDb.__neonInitialized = true;
    })().catch((err) => {
      neonInitPromise = null;
      console.error('Failed to initialize Neon database:', err);
      throw err;
    });
  }
  return neonInitPromise;
}

async function getPGlite() {
  if (globalForDb.__pglite) {
    const pg = globalForDb.__pglite;
    const run = createPGliteRunner(pg);
    await ensureCandidateStatusConstraint(run, 'pglite');
    if ((globalForDb.__managementSchemaVersion || 0) < CURRENT_DATABASE_SCHEMA_VERSION) {
      await ensureManagementSchema(run);
    }
    await ensureFeedbackFormsSchema(run);
    return pg;
  }
  if (!globalForDb.__pgliteInitPromise) {
    globalForDb.__pgliteInitPromise = (async () => {
      const isServerless = !!(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
      const dataDir = isServerless
        ? path.resolve('/tmp', '.pgdata')
        : path.resolve(process.cwd(), '.pgdata');
      const pg = new PGlite(dataDir);

      await pg.exec(`
        CREATE TABLE IF NOT EXISTS candidates (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name TEXT NOT NULL,
          role TEXT,
          status TEXT NOT NULL DEFAULT 'scheduled',
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS rounds (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          candidate_id UUID NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
          round_no INT NOT NULL,
          name TEXT,
          interviewer TEXT,
          scheduled_at TIMESTAMPTZ,
          token TEXT NOT NULL DEFAULT md5(random()::text || clock_timestamp()::text),
          decision TEXT,
          note TEXT,
          submitted_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          meet_link TEXT,
          cv_url TEXT,
          cv_filename TEXT
        );
        CREATE TABLE IF NOT EXISTS uploads (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          filename TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size INT NOT NULL,
          data BYTEA NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS exit_forms (
          token TEXT PRIMARY KEY,
          responses JSONB,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          submitted_at TIMESTAMPTZ
        );
        CREATE TABLE IF NOT EXISTS general_form_submissions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          full_name TEXT NOT NULL,
          department TEXT NOT NULL,
          tshirt_size TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
      `);
      const run = createPGliteRunner(pg);
      await ensureCandidateStatusConstraint(run, 'pglite');
      await ensureManagementSchema(run);
      await ensureFeedbackFormsSchema(run);

      // Migrations: add new columns if they don't exist yet
      await pg.exec(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='candidates' AND column_name='bcu') THEN
            ALTER TABLE candidates ADD COLUMN bcu TEXT;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='rounds' AND column_name='meet_link') THEN
            ALTER TABLE rounds ADD COLUMN meet_link TEXT;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='rounds' AND column_name='cv_url') THEN
            ALTER TABLE rounds ADD COLUMN cv_url TEXT;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='rounds' AND column_name='cv_filename') THEN
            ALTER TABLE rounds ADD COLUMN cv_filename TEXT;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='rounds' AND column_name='evaluation') THEN
            ALTER TABLE rounds ADD COLUMN evaluation JSONB;
          END IF;
        END $$;
      `);
      globalForDb.__pglite = pg;
      return pg;
    })();
  }
  return globalForDb.__pgliteInitPromise;
}

// Tagged template function: await sql`select * from candidates where id = ${id}`
export async function sql(strings, ...values) {
  if (isNeonConfigured()) {
    await ensureNeonInit();
    return neon(process.env.DATABASE_URL)(strings, ...values);
  }

  if (isProduction()) {
    throw new Error('DATABASE_URL must be configured with a PostgreSQL connection string in production.');
  }

  const pg = await getPGlite();
  let query = '';
  const params = [];
  for (let i = 0; i < strings.length; i++) {
    query += strings[i];
    if (i < values.length) {
      params.push(values[i]);
      query += '$' + params.length;
    }
  }
  const res = await pg.query(query, params);
  return res.rows;
}
