import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import * as zlib from "node:zlib";
import { savedMobile } from "@/components/phone";

/* Encryption of the private things the database keeps (emails, phones, names, every store's data, tickets, reports,
   2-step secrets...). If a copy of the database leaks (a backup, a dump, a stolen disk) these are unreadable without
   the key, which lives only in the server's environment (DUKKAN_DATA_KEY), never in the database.

   - seal(text)  -> "e1:" + base64(iv | tag | ciphertext), AES-256-GCM with a random IV each time (so the same email
                    gives a different value every time, and nothing can be learned by comparing rows).
   - open(value) -> the text again. A value without the "e1:" mark is returned as it is: rows written before
                    encryption existed, which encryptOldRows() (server/encryptData.ts) seals on the first start.
   - sealSmall(text) -> "e1:z:" + the same, of the text made smaller first (a store's saved values, when switched on).
   - blind(text) -> a keyed fingerprint (HMAC-SHA256) for the few things that must be found or kept unique (an email
                    or a mobile at sign-in): equal texts give equal fingerprints, and it can't be reversed without the key.

   The key: 32 random bytes in base64, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
   LOSING IT LOSES THE DATA: keep a copy somewhere safe, outside the server. In production the app refuses to start
   without it, or with a weak one (dataKeyProblem, instrumentation.ts), and never reads or writes private data with
   either. In development a fixed key is used when none is set, and a weak one only gives a warning, so local databases
   still work. */

const MARK = "e1:";
/* The mark of a sealed text that was made smaller first (sealSmall). ":" is never in base64, so no value sealed without
   it can start like this. It starts with "e1:" on purpose: every check for a sealed value, here and in SQL, takes it as
   one, and a version of the app from before it stops with an error when it reads one (the "z" and the mark given to the
   cipher make it fail to open) instead of taking it for plain text and saving over it. */
const SMALL = "e1:z:";
let keys: { enc: Buffer; idx: Buffer } | null = null;

/** What is wrong with a data key, in a few words for the log, or null when it looks like what it must be: 32 random bytes
    written in base64 (`openssl rand -base64 32`). Never says anything about the key itself. Weak:
    - it is missing, or isn't 32 bytes once read as base64;
    - one byte repeated, or a short pattern repeated (fewer than 16 different bytes);
    - it reads as plain text (typed words put through base64: 30 or more of the 32 bytes are letters, digits, spaces...);
    - it is typed words itself (fewer than 20 different characters; or no digit and no + / _ - with fewer than 22; or 36
      or more small letters).
    32 truly random bytes meet none of these: 3 million made with randomBytes(32) were all "strong" (the closest came to
    21 different characters, 26 text-like bytes and 33 small letters). The one-line check the owner runs on the live
    server before a deploy repeats these rules: change both together. */
export function dataKeyProblem(raw: string | undefined): string | null {
  const text = (raw ?? "").trim();
  if (!text) return "it is missing";
  const bytes = Buffer.from(text, "base64");
  if (bytes.length !== 32) return "it is not 32 bytes of base64";
  if (bytes.every((b) => b === bytes[0])) return "it is one byte repeated";
  if (new Set(bytes).size < 16) return "it is a short pattern repeated";
  if (bytes.filter((b) => (b >= 0x20 && b < 0x7f) || b === 9 || b === 10 || b === 13).length >= 30) return "it is plain text put through base64";
  const body = text.replace(/=+$/, "");
  const kinds = new Set(body).size;
  if (kinds < 20 || (!/[0-9+/_-]/.test(body) && kinds < 22) || (body.match(/[a-z]/g) ?? []).length >= 36) return "it looks typed rather than random";
  return null;
}

/** On the live server's start (instrumentation.ts): a missing or weak key stops the server, with one clear line in the
    log and never the key itself */
export function stopOnWeakKey(): void {
  const weak = dataKeyProblem(process.env.DUKKAN_DATA_KEY);
  if (!weak) return;
  console.error(
    `[start-up] REFUSING TO START: DUKKAN_DATA_KEY is weak (${weak}). It must be 32 random bytes in base64 (openssl rand -base64 32). ` +
      "Never replace the key of a database that already has data saved with it: that data could not be read any more.",
  );
  process.exit(1);
}

function loadKeys() {
  if (keys) return keys;
  const raw = process.env.DUKKAN_DATA_KEY ?? "";
  let master = Buffer.from(raw, "base64");
  if (master.length !== 32) {
    if (process.env.NODE_ENV === "production") throw new Error("DUKKAN_DATA_KEY is missing or not 32 bytes of base64: private data can't be read or written");
    console.warn("[crypto] DUKKAN_DATA_KEY is not set: using the development key. Never run production like this.");
    master = Buffer.alloc(32, 7);
  } else {
    const weak = dataKeyProblem(raw);
    /* 32 bytes, but not random ones: the live server refuses it (and doesn't start: instrumentation.ts), a development
       copy only warns */
    if (weak && process.env.NODE_ENV === "production") throw new Error(`DUKKAN_DATA_KEY is weak (${weak}): private data can't be read or written. Make it with openssl rand -base64 32.`);
    if (weak) console.warn(`[crypto] DUKKAN_DATA_KEY is weak (${weak}). Make it with openssl rand -base64 32. The live server refuses such a key.`);
  }
  /* two separate keys from the one secret, so the fingerprints never reuse the encryption key */
  keys = {
    enc: Buffer.from(hkdfSync("sha256", master, Buffer.alloc(0), "dukkan data encryption", 32)),
    idx: Buffer.from(hkdfSync("sha256", master, Buffer.alloc(0), "dukkan blind index", 32)),
  };
  return keys;
}

/** True when a stored value is already encrypted */
export const isSealed = (v: unknown): v is string => typeof v === "string" && v.startsWith(MARK);

/** Encrypts a text for the database. Empty text stays empty (nothing to hide, and "no value" keeps meaning that). */
export function seal(text: string): string;
export function seal(text: string | null | undefined): string | null;
export function seal(text: string | null | undefined): string | null {
  if (text == null) return null;
  if (text === "") return text;
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", loadKeys().enc, iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return MARK + Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}

/* Shorter texts are left as they are: Postgres keeps a row of up to about 2 KB in one piece anyway */
const SMALL_FROM = 2000;
/* The most bytes a text may open to, so that a small value can never fill the server's memory. A longer text is not made
   smaller when it is saved, so everything saved can be read. A whole store is at most 20 million characters
   (server/store/values.ts MAX_TOTAL), 3 bytes each at most. */
const SMALL_MAX = 64_000_000;

/** Whether the stores' saved values are made smaller before they are sealed: SAVED_VALUES_SMALL=on, off when not set. Reading
    them never depends on it. Turn it on only when no version of the app from before sealSmall will run again on this
    database (docs/database.md "Smaller saved values" says how, and the way back). */
const smallOn = () => process.env.SAVED_VALUES_SMALL?.trim().toLowerCase() === "on";

/** seal() for a store's saved values. Sealed text can't be made smaller by Postgres, so a long value is made smaller
    here, before it is sealed (zstd, its fastest level), when that is switched on. */
export function sealSmall(text: string): string {
  if (!smallOn() || text.length < SMALL_FROM) return seal(text);
  const plain = Buffer.from(text, "utf8");
  if (plain.length > SMALL_MAX) return seal(text);
  const small = zlib.zstdCompressSync(plain, { params: { [zlib.constants.ZSTD_c_compressionLevel]: 1 } });
  if (small.length >= plain.length) return seal(text);
  const iv = randomBytes(12);
  /* the mark is part of what the cipher checks: a value whose mark was taken off or put on does not open */
  const c = createCipheriv("aes-256-gcm", loadKeys().enc, iv).setAAD(Buffer.from(SMALL));
  const body = Buffer.concat([c.update(small), c.final()]);
  return SMALL + Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}

/* the bytes of a sealed value (iv | tag | ciphertext), without its mark */
const bytesOf = (value: string) => Buffer.from(value.slice(value.startsWith(SMALL) ? SMALL.length : MARK.length), "base64");

/* The text inside a sealed value, or null when it doesn't open with this key (or was never really sealed). `all`: its
   bytes when the caller has them already, so they are read out of the base64 once (a ticket's picture is a sealed text
   of a few MB). */
function decrypt(value: string, all = bytesOf(value)): string | null {
  if (all.length < 28) return null;
  const small = value.startsWith(SMALL);
  try {
    const d = createDecipheriv("aes-256-gcm", loadKeys().enc, all.subarray(0, 12));
    if (small) d.setAAD(Buffer.from(SMALL));
    d.setAuthTag(all.subarray(12, 28));
    const body = Buffer.concat([d.update(all.subarray(28)), d.final()]);
    return (small ? zlib.zstdDecompressSync(body, { maxOutputLength: SMALL_MAX }) : body).toString("utf8");
  } catch {
    return null;
  }
}

/** What a read gives back for a stored text that starts with the mark, without ever stopping: the opened text, the text
    itself when it is too short to be a sealed one (open() gives those back as they are), or null when it does not open
    with this key (open() would stop a production read there). For checks over stored rows (server/orderItemsRepair.ts). */
export function openedAs(value: string): string | null {
  const all = bytesOf(value);
  if (all.length < 28) return value;
  return decrypt(value, all);
}

/** Decrypts a value from the database (plain old values come back unchanged) */
export function open(value: string): string;
export function open(value: string | null | undefined): string | null;
export function open(value: string | null | undefined): string | null {
  if (value == null) return null;
  if (!isSealed(value)) return value;
  /* a text that only looks sealed (someone typed "e1:..." into a plain field) is not one: give it back as it is */
  const all = bytesOf(value);
  if (all.length < 28) return value;
  const text = decrypt(value, all);
  if (text != null) return text;
  /* In production this means the key is wrong: stop the request. Handing back the sealed text as if it were the data
     would let the next save write it over the real data (a store's JSON read as "invalid", then replaced by defaults). */
  if (process.env.NODE_ENV === "production") throw new Error("DUKKAN_DATA_KEY can't open the data saved with it (wrong key?)");
  console.warn("[crypto] a value marked as encrypted could not be opened (wrong key, or not really encrypted)");
  return value;
}

/** Encrypts a file's bytes for a BYTEA column (iv | tag | ciphertext, the same key and cipher as seal()). Files are kept
    as raw bytes rather than sealed text, because turning a 5 MB file into text and sealing that text would store it
    almost twice over. */
export function sealBytes(bytes: Uint8Array): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", loadKeys().enc, iv);
  const body = Buffer.concat([c.update(bytes), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}

/** The file's bytes again, or null when they don't open with this key (a wrong key, or a damaged row). db.ts never
    opens binary columns by itself, so the route that serves a file calls this. */
export function openBytes(sealed: Buffer | null | undefined): Buffer | null {
  if (!sealed || sealed.length < 28) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", loadKeys().enc, sealed.subarray(0, 12));
    d.setAuthTag(sealed.subarray(12, 28));
    return Buffer.concat([d.update(sealed.subarray(28)), d.final()]);
  } catch {
    return null;
  }
}

/** Seals every text inside a JSON value (for JSON columns such as the activity log's details). Numbers, true/false and
    the keys stay as they are; db.ts opens the texts again on the way out. Below a few levels the rest is sealed as one
    JSON text, since db.ts stops opening there. Every text is sealed, even one that starts like a sealed value (a note
    may say "e1:..."). keepSealed is for sealing old rows only: a text that really opens with this key is kept as it is. */
export function sealDeep(v: unknown, keepSealed = false, depth = 0): unknown {
  if (v == null) return v;
  if (typeof v === "string") return keepSealed && isSealed(v) && decrypt(v) != null ? v : seal(v);
  if (typeof v !== "object") return v;
  if (depth >= 5) return seal(JSON.stringify(v));
  if (Array.isArray(v)) return v.map((x) => sealDeep(x, keepSealed, depth + 1));
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, sealDeep(x, keepSealed, depth + 1)]));
}

/* ---------------- text kept as it is (not private), made safe ----------------

   db.ts opens every text that starts with the "e1:" mark on its way out of the database, whatever column it sits in. So a
   text that is stored WITHOUT being sealed (a store's name, the product names on an order, a payment's reference, a
   page's words) must never start with that mark:
   - someone holding a copy of the database could put a sealed value copied from it (another shop's email, a 2-step
     secret) into such a field and read it back opened, without ever having the key;
   - any other text starting with the mark can't be opened, which stops every answer that carries its row.
   Everything stored unsealed goes through one of these first. A text that starts with the mark is sealed itself, so it
   comes back exactly as it was typed (as the text "e1:...", never as what that text would open to); any other text is
   kept as it is, so the columns stay searchable. */

/** A text for a column that is not sealed */
export function plainText(v: string): string;
export function plainText(v: string | null | undefined): string | null;
export function plainText(v: string | null | undefined): string | null {
  if (v == null) return null;
  return v.startsWith(MARK) ? seal(v) : v;
}

/** How deep db.ts opens sealed texts in an answer, counted from its rows list: the list, a row, a column, then the
    column's JSON. plainDeep counts from the column's value, which db.ts reaches two levels down. */
export const OPEN_DEPTH = 8;
const DEEPEST_SEALED = OPEN_DEPTH - 2;

/** The same for every text inside a JSON value kept unsealed (an order's lines, a design, a setting). Below the depth
    db.ts opens to, a text starting with the mark gets an invisible character in front instead, so it is never taken for
    a sealed one (sealed there, it would come back unopened). */
export function plainDeep<T>(v: T, depth = 0): T {
  if (typeof v === "string") return (v.startsWith(MARK) ? (depth > DEEPEST_SEALED ? `\u200b${v}` : seal(v)) : v) as unknown as T;
  if (v == null || typeof v !== "object" || v instanceof Date || Buffer.isBuffer(v)) return v;
  if (Array.isArray(v)) return v.map((x) => plainDeep(x, depth + 1)) as unknown as T;
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, plainDeep(x, depth + 1)])) as T;
}

/** The values of a query that stores unsealed text: each text made safe (plainText), also inside lists and inside JSON
    already turned into text. Never for a query that also carries sealed values: they would be sealed twice. */
export function plainParams(values: unknown[]): unknown[] {
  return values.map((v) => {
    if (Array.isArray(v)) return v.map((x) => (typeof x === "string" ? plainText(x) : x));
    if (typeof v !== "string") return v;
    if (v.startsWith(MARK)) return seal(v);
    if ((v.startsWith("{") || v.startsWith("[") || v.startsWith('"')) && v.includes(`"${MARK}`)) {
      try {
        return JSON.stringify(plainDeep(JSON.parse(v)));
      } catch {
        return v;
      }
    }
    return v;
  });
}

/** A keyed fingerprint for finding a value without storing it (pass the value already in its saved form) */
export function blind(text: string): string {
  return createHmac("sha256", loadKeys().idx).update(text, "utf8").digest("hex");
}

/** For Diwan's searches: what was typed, as an email fingerprint and as a mobile fingerprint. Emails and mobiles are
    stored encrypted, so they are found when typed in full, never by a part of them. */
export const lookupKeys = (q: string): [string, string] => [emailKey(q), phoneKey(savedMobile(q)) ?? ""];

/** The notification details stored encrypted (server/notify.ts) */
/* email: a contact-form visitor's own address (server/storeContact.ts), kept so Bastah can send the merchant's reply;
   never given to the merchant's browser (app/api/notifications) */
export const PRIVATE_PARAMS = ["subject", "note", "reason", "name", "email"];

/** The fingerprint of an email (lowercased, trimmed) */
export const emailKey = (email: string) => blind(`email:${email.trim().toLowerCase()}`);
/** The fingerprint of a mobile in its saved form (+9627XXXXXXXX); empty when there is none */
export const phoneKey = (phone: string) => (phone ? blind(`phone:${phone}`) : null);
/** What is kept of an account's 2-step recovery code (server/recovery.ts), from the code's SHA-256. That alone was kept
    before, so the start-up can key the old ones (server/encryptData.ts); the mark tells which are done. */
export const RECOVERY_MARK = "k1:";
export const recoveryKey = (accountId: string, sha: string) => RECOVERY_MARK + blind(`recovery:${accountId}:${sha}`);


/* ---------------- finding an owner by name ----------------

   Names are sealed, so SQL can't search inside them. Instead every account keeps a fingerprint of each word of its name
   (accounts.name_keys): staff find an owner by any full word of the name (a first name, a family name), never by a part
   of a word. The words are compared in a simple form: lower case, Arabic marks and the long dash (tatweel) dropped,
   أ إ آ ٱ as ا, ى as ي, ة as ه, ؤ as و, ئ as ي. Equal words give equal fingerprints (that is what makes them findable),
   which can't be reversed without the key. */

/** A name's words in the form they are compared in (each once, at most 12; `unique` false: all of them, in order) */
export function nameWords(name: string, unique = true): string[] {
  const s = name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي");
  const parts = s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  /* a Latin "Al-" or "El-" stays with the word after it ("al-afaneh"), so bareWord can take it off */
  const words: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    if ((parts[i] === "al" || parts[i] === "el") && i + 1 < parts.length && /^\p{Script=Latin}/u.test(parts[i + 1])) words.push(`${parts[i]}-${parts[++i]}`);
    else words.push(parts[i]);
  }
  return unique ? Array.from(new Set(words)).slice(0, 12) : words.slice(0, 24);
}

/** A name word without its "ال" (Arabic, a word longer than 3 letters) or "al-"/"el-" (Latin), so "عفانة" and
    "العفانة", "Afaneh" and "Al-Afaneh" are the same word to the search */
export const bareWord = (w: string): string => (w.length > 3 && w.startsWith("ال") ? w.slice(2) : w.replace(/^(al|el)-(?=.)/, ""));

/* The first word of a compound name, written with or without a space: "عبد الله" / "عبدالله", "أبو بكر" / "أبوبكر",
   "Abdul Rahman" / "Abdulrahman" (in the compared form of nameWords) */
const COMPOUND_FIRST = new Set(["عبد", "ابو", "abd", "abdul", "abdel", "abu", "abo"]);

/** A name's words with each compound pair ("عبد" or "أبو" and the word after it) joined into one word: "عبد الله" →
    "عبدالله". Read from the words in order (before nameWords drops repeats), so "عبد الله عبد الرحمن" gives both. */
function joinedCompounds(name: string): string[] {
  const parts = nameWords(name, false);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++)
    if (COMPOUND_FIRST.has(parts[i]) && i + 1 < parts.length) out.push(parts[i] + parts[++i].replace("-", ""));
    else out.push(parts[i]);
  return out;
}

/** Which form of the fingerprints accounts.name_keys holds: accounts with an older one are filled again (prepareShops).
    3 adds the joined form of a compound name ("عبد الله" is also kept as "عبدالله") */
export const NAME_KEYS_VERSION = 3;
/** The fingerprints of a name's words, for accounts.name_keys: each word as written and without its "ال"/"al-", and
    each compound pair joined into one word (so a search typed with or without the space finds it) */
export const nameKeys = (name: string): string[] =>
  Array.from(new Set([...nameWords(name), ...joinedCompounds(name)].flatMap((w) => [w, bareWord(w)])))
    .slice(0, 30)
    .map((w) => blind(`name:${w}`));
/** The fingerprints a search looks for: each typed word without its "ال"/"al-" (every name holds that form), with a
    compound pair joined first ("عبد الله" looks for "عبدالله", which every name holding it has, spaced or not) */
export const nameSearchKeys = (q: string): string[] => Array.from(new Set(joinedCompounds(q).map(bareWord))).map((w) => blind(`name:${w}`));
