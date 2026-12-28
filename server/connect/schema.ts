/* The tables of «بسطة في Claude» (server/connect/access.ts). Only hashes of what an app holds are kept
   (server/tokenHash.ts), so a leaked database can't be used to read a store. */
export const CONNECT_SCHEMA = `
  /* one app a merchant allowed to read his store. password_mark: a hash of his password's hash when he allowed it, so a
     new password ends every connection made before it. */
  CREATE TABLE IF NOT EXISTS app_connections (
    id            BIGSERIAL PRIMARY KEY,
    account_id    BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    client_id     TEXT NOT NULL,
    app           TEXT NOT NULL,
    password_mark TEXT NOT NULL,
    made_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    used_at       TIMESTAMPTZ
  );
  CREATE INDEX IF NOT EXISTS app_connections_account ON app_connections (account_id);
  /* an app asking to connect: first the page where he presses Allow (id_hash), then, once he did, the one-time code the
     app changes for its tokens (code_hash, account_id). connection_id: what the code was used for; the row stays until it
     ends, so a code used twice is noticed. */
  CREATE TABLE IF NOT EXISTS connect_requests (
    id_hash       TEXT PRIMARY KEY,
    client_id     TEXT NOT NULL,
    app           TEXT NOT NULL,
    redirect_uri  TEXT NOT NULL,
    challenge     TEXT NOT NULL,
    state         TEXT,
    account_id    BIGINT REFERENCES accounts (id) ON DELETE CASCADE,
    password_mark TEXT,
    code_hash     TEXT UNIQUE,
    connection_id BIGINT REFERENCES app_connections (id) ON DELETE CASCADE,
    expires_at    TIMESTAMPTZ NOT NULL
  );
  /* access: read with, for an hour; refresh: changed for new ones, once (used_at) */
  CREATE TABLE IF NOT EXISTS connect_tokens (
    token_hash    TEXT PRIMARY KEY,
    connection_id BIGINT NOT NULL REFERENCES app_connections (id) ON DELETE CASCADE,
    kind          TEXT NOT NULL CHECK (kind IN ('access', 'refresh')),
    expires_at    TIMESTAMPTZ NOT NULL,
    used_at       TIMESTAMPTZ
  );
  CREATE INDEX IF NOT EXISTS connect_tokens_connection ON connect_tokens (connection_id);
`;
