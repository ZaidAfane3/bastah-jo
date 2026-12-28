/* The tables behind shoppers' accounts on Bastah stores (server/shoppers.ts; owner, 16 Dec 2026). Part of the start-up
   setup (server/schema.ts takes this text in), and run once more by server/shoppers.ts shopperReady on a server that
   started before they existed. Every statement can run again safely.

   One account per email, across every Bastah store: made by the first order that gives that email, never by a sign-up
   (owner, 27 Dec 2026: by email; until then by mobile, with a WhatsApp code). Nothing here is a merchant's: no merchant
   page reads these tables.
   shopper_accounts: email_hash finds the account (crypto.ts blind of "shopper-email:<email>", its own namespace, so it
     can't be matched against merchants' email_hash); email, phone, name and the details he adds himself are sealed
     (listed in server/encryptData.ts too). name and phone: the ones on his latest order (once he signed in,
     last_login_at, his name is on his latest order placed while signed in and his mobile stays, as nobody checks what is
     typed on an order); first_name / last_name only once he saved them on
     «حسابي» (profile_saved_at). birthday, gender: no longer asked for, written or read (28 Dec 2026), and what was
     saved before is erased below (owner, 29 Dec 2026). promo_off_at: he turned «الرسائل الترويجية» off. phone_hash: only on the accounts made
     by mobile before 27 Dec 2026, which nobody can open any more (email_hash NULL).
   shopper_sessions: a signed-in browser (cookie bastah-shopper holds a random token; only its SHA-256 is kept). Several
     per account (his phone and his laptop); deleting the account ends them all.
   shopper_promo_off: fingerprints (blind "shopper-contact:<email|mobile>:<value>") of every mobile and email of a shopper
     who turned promotional messages off: his email, his account's mobile and the mobiles of his orders. One row per contact
     and account (a mobile nobody confirmed can be on two shoppers' orders): a contact stays off while any row for it
     remains, and turning messages back on takes away only that shopper's rows (and the rows his deleted account left on
     his own email). Stores' campaigns leave them out (server/campaigns.ts). Kept when the account is deleted
     (shopper_id becomes NULL, left_by the deleted account's email_hash), so deleting the account never starts the
     messages again. An account made later for the same email takes those rows back as its own (the ones its email's
     earlier account left, and any row on the email itself) with promo_off_at set, so «الرسائل الترويجية» shows off,
     as the campaigns treat him, and turning it on clears them. (Until 16 Dec 2026 contact_hash was the key, one row per
     contact: the statements after the table turn that table into this one.)
   store_orders.shopper_hash: the account an order belongs to (the same fingerprint as email_hash). '' means it belongs to
     none: placed without an email, or its account was deleted (so a new account with the same email never sees it). */
export const SHOPPER_SCHEMA = `
  CREATE TABLE IF NOT EXISTS shopper_accounts (
    id               BIGSERIAL PRIMARY KEY,
    phone_hash       TEXT NOT NULL UNIQUE,
    phone            TEXT NOT NULL,
    name             TEXT,
    first_name       TEXT,
    last_name        TEXT,
    email            TEXT,
    birthday         TEXT,
    gender           TEXT,
    profile_saved_at TIMESTAMPTZ,
    promo_off_at     TIMESTAMPTZ,
    last_login_at    TIMESTAMPTZ,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  UPDATE shopper_accounts SET birthday = NULL, gender = NULL WHERE birthday IS NOT NULL OR gender IS NOT NULL;
  CREATE TABLE IF NOT EXISTS shopper_sessions (
    token_hash TEXT PRIMARY KEY,
    shopper_id BIGINT NOT NULL REFERENCES shopper_accounts (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL
  );
  CREATE INDEX IF NOT EXISTS shopper_sessions_shopper ON shopper_sessions (shopper_id);
  CREATE TABLE IF NOT EXISTS shopper_promo_off (
    contact_hash TEXT NOT NULL,
    shopper_id   BIGINT REFERENCES shopper_accounts (id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  ALTER TABLE shopper_promo_off DROP CONSTRAINT IF EXISTS shopper_promo_off_pkey;
  ALTER TABLE shopper_promo_off ALTER COLUMN contact_hash SET NOT NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS shopper_promo_off_pair ON shopper_promo_off (contact_hash, shopper_id) WHERE shopper_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS shopper_promo_off_contact ON shopper_promo_off (contact_hash);
  CREATE INDEX IF NOT EXISTS shopper_promo_off_shopper ON shopper_promo_off (shopper_id);
  ALTER TABLE shopper_promo_off ADD COLUMN IF NOT EXISTS left_by TEXT;
  ALTER TABLE shopper_promo_off ADD COLUMN IF NOT EXISTS from_profile BOOLEAN NOT NULL DEFAULT false;
  CREATE INDEX IF NOT EXISTS shopper_promo_off_left ON shopper_promo_off (left_by) WHERE shopper_id IS NULL AND left_by IS NOT NULL;
  ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS shopper_hash TEXT;
  CREATE INDEX IF NOT EXISTS store_orders_shopper ON store_orders (shopper_hash, created_at DESC) WHERE shopper_hash IS NOT NULL AND shopper_hash <> '';
  /* the orders with no fingerprint yet, which every start looks for (server/shoppers.ts): almost none */
  CREATE INDEX IF NOT EXISTS store_orders_no_shopper ON store_orders (id) WHERE shopper_hash IS NULL;
  /* accounts by email instead of by mobile (27 Dec 2026), once: every order that belonged to a mobile's account is given
     to its email's (server/shoppers.ts linkOlderOrders), and what the old accounts left on the "no" list waits for the
     new one of that email. An order with an email and no mobile belonged to none ('') and goes to its email's too; ''
     with a mobile is a deleted account's, and stays with none */
  ALTER TABLE shopper_accounts ALTER COLUMN phone_hash DROP NOT NULL;
  ALTER TABLE shopper_accounts ALTER COLUMN phone DROP NOT NULL;
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'shopper_accounts'::regclass AND attname = 'email_hash' AND NOT attisdropped) THEN
      ALTER TABLE shopper_accounts ADD COLUMN email_hash TEXT;
      UPDATE shopper_promo_off SET shopper_id = NULL WHERE shopper_id IS NOT NULL;
      UPDATE store_orders SET shopper_hash = NULL WHERE shopper_hash <> '' OR (shopper_hash = '' AND customer_phone IS NULL AND customer_email IS NOT NULL);
    END IF;
  END $$;
  CREATE UNIQUE INDEX IF NOT EXISTS shopper_accounts_email ON shopper_accounts (email_hash);
`;
