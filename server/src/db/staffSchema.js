import { pool } from './postgres.js';

// Additive, idempotent migration for customer profile extras.
export async function ensureUserProfileSchema() {
  await pool.query(`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS delivery_note TEXT;

    -- Who is signed in / using the app (shown to the admin)
    ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS last_logout_at TIMESTAMPTZ;

    -- Admin moderation: blocked (can be undone) or terminated (permanent)
    ALTER TABLE users ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMPTZ;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS blocked_reason TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS terminated_at TIMESTAMPTZ;

    -- Forgot password: one-time codes sent by email.
    -- Only a hash of the code is stored, never the code itself.
    CREATE TABLE IF NOT EXISTS password_reset_codes (
      id BIGSERIAL PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      attempts INT NOT NULL DEFAULT 0,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_password_reset_codes_user
      ON password_reset_codes (user_id, created_at DESC);

    -- Private server settings set from the admin panel (e.g. the email
    -- account that sends reset codes). Kept in the database — never in
    -- db.json, which is committed to git.
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

// Additive, idempotent migration for staff logins and duty lists.
// Runs on server start. Never drops tables or deletes data.
export async function ensureStaffSchema() {
  await pool.query(`
    ALTER TABLE staff_applications
      ADD COLUMN IF NOT EXISTS password_hash TEXT;

    ALTER TABLE staff_applications
      ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

    CREATE TABLE IF NOT EXISTS staff_accounts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

      application_id UUID UNIQUE
        REFERENCES staff_applications(id) ON DELETE SET NULL,

      login_id VARCHAR(20) NOT NULL UNIQUE,
      full_name VARCHAR(120) NOT NULL,
      mobile VARCHAR(20),
      email VARCHAR(150),

      role VARCHAR(20) NOT NULL
        CHECK (role IN ('CHEF', 'DELIVERY')),

      password_hash TEXT NOT NULL,
      must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,

      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS staff_shifts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

      staff_id UUID NOT NULL
        REFERENCES staff_accounts(id) ON DELETE CASCADE,

      work_date DATE NOT NULL,
      assigned_by UUID,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

      UNIQUE (staff_id, work_date)
    );

    CREATE INDEX IF NOT EXISTS idx_staff_shifts_date
      ON staff_shifts(work_date);

    -- Which hostel the chef / delivery partner lives in.
    -- Delivery is cheaper when an on-duty chef is in the customer's hostel.
    ALTER TABLE staff_applications
      ADD COLUMN IF NOT EXISTS hostel VARCHAR(20);

    ALTER TABLE staff_accounts
      ADD COLUMN IF NOT EXISTS hostel VARCHAR(20);

    -- A chef the admin also allows to deliver orders.
    ALTER TABLE staff_accounts
      ADD COLUMN IF NOT EXISTS can_deliver BOOLEAN NOT NULL DEFAULT FALSE;
  `);
}
