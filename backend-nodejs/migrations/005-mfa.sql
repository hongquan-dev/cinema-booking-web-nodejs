-- OWASP A07-9: TOTP two-factor authentication (NestJS backend; synchronize=false, apply by hand).
--   mfa_enabled    : true once the user confirmed a code (POST /api/users/me/mfa/enable)
--   mfa_secret_enc : TOTP secret encrypted with AES-256-GCM (key = env MFA_ENCRYPTION_KEY), pending or active
--   mfa_last_step  : last accepted RFC 6238 time step (a code is never accepted twice)
-- Idempotent. Rollback: ALTER TABLE users DROP COLUMN mfa_enabled, DROP COLUMN mfa_secret_enc, DROP COLUMN mfa_last_step;
--
-- Recovery (admin lost the authenticator device), run by a DBA after verifying the person's identity:
--   UPDATE users SET mfa_enabled = false, mfa_secret_enc = NULL, mfa_last_step = NULL,
--                    token_version = token_version + 1
--   WHERE username = '<username>';
BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_secret_enc TEXT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_last_step BIGINT NULL;

COMMIT;
