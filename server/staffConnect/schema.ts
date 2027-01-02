/* The tables of «Diwan في Claude» (server/staffConnect/access.ts): the same three as a merchant's (server/connect/schema.ts),
   of their own, so a token one side gave is never found by the other. Only hashes of what an app holds are kept. New tables
   only: an older version of the server never looks at them. */
export const STAFF_CONNECT_SCHEMA = `
  /* one app a staff member allowed to read Diwan. password_mark: a hash of their password's hash when they allowed it, so a
     new password ends every connection made before it. ends_at: its last moment, however often it is renewed. */
  CREATE TABLE IF NOT EXISTS staff_connections (
    id            BIGSERIAL PRIMARY KEY,
    staff_id      BIGINT NOT NULL REFERENCES staff (id) ON DELETE CASCADE,
    client_id     TEXT NOT NULL,
    app           TEXT NOT NULL,
    password_mark TEXT NOT NULL,
    made_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    used_at       TIMESTAMPTZ,
    ends_at       TIMESTAMPTZ NOT NULL
  );
  CREATE INDEX IF NOT EXISTS staff_connections_staff ON staff_connections (staff_id);
  CREATE TABLE IF NOT EXISTS staff_connect_requests (
    id_hash       TEXT PRIMARY KEY,
    client_id     TEXT NOT NULL,
    app           TEXT NOT NULL,
    redirect_uri  TEXT NOT NULL,
    challenge     TEXT NOT NULL,
    state         TEXT,
    staff_id      BIGINT REFERENCES staff (id) ON DELETE CASCADE,
    password_mark TEXT,
    code_hash     TEXT UNIQUE,
    connection_id BIGINT REFERENCES staff_connections (id) ON DELETE CASCADE,
    expires_at    TIMESTAMPTZ NOT NULL
  );
  CREATE TABLE IF NOT EXISTS staff_connect_tokens (
    token_hash    TEXT PRIMARY KEY,
    connection_id BIGINT NOT NULL REFERENCES staff_connections (id) ON DELETE CASCADE,
    kind          TEXT NOT NULL CHECK (kind IN ('access', 'refresh')),
    expires_at    TIMESTAMPTZ NOT NULL,
    used_at       TIMESTAMPTZ
  );
  CREATE INDEX IF NOT EXISTS staff_connect_tokens_connection ON staff_connect_tokens (connection_id);
  /* where Allow was pressed (1 Jan 2027): { browser, system, country }, kept on the request until its connection is made.
     Empty for the ones made before. */
  ALTER TABLE staff_connect_requests ADD COLUMN IF NOT EXISTS allowed_on JSONB;
  ALTER TABLE staff_connections ADD COLUMN IF NOT EXISTS allowed_on JSONB;
`;
