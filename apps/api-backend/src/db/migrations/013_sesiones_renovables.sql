-- ADR-040: tokens de renovación de sesión. Solo se guarda el hash SHA-256; rotan en cada uso.
BEGIN;
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  revoke_reason VARCHAR(10) CHECK (revoke_reason IN ('rotado','cierre','todas')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS refresh_tokens_user ON refresh_tokens(user_id) WHERE revoked_at IS NULL;
COMMIT;
