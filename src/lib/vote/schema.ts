/**
 * Vote tables. Kept dependency-free so `scripts/vote-db-setup.mjs` can import it.
 *
 * Anonymity by design: `voters` only records *that* someone voted (as an HMAC
 * of their member id, see `voterKey`), `tallies` only holds counts.
 * No timestamps, no row linking a member to a choice.
 */
/**
 * Pending email login codes (see `email-code.ts`). Keyed by HMAC(secret, email), so no email is stored;
 * a row is deleted as soon as its code is used. Never joined with voters/tallies.
 */
export const LOGIN_CODES_SQL = `CREATE TABLE IF NOT EXISTS login_codes (
     email_key TEXT PRIMARY KEY,
     code_hash TEXT NOT NULL,
     expires_at TIMESTAMPTZ NOT NULL,
     attempts INTEGER NOT NULL DEFAULT 0,
     sends INTEGER NOT NULL DEFAULT 1,
     last_sent_at TIMESTAMPTZ NOT NULL
   )`;

export const SCHEMA_SQL = [
  `CREATE TABLE IF NOT EXISTS voters (member_id TEXT PRIMARY KEY)`,
  `CREATE TABLE IF NOT EXISTS tallies (choice_id TEXT PRIMARY KEY, votes INTEGER NOT NULL DEFAULT 0)`,
  // Who may vote (cotisants). Never joined with voters/tallies. Filled by `npm run vote:members-import`.
  `CREATE TABLE IF NOT EXISTS members (
     email TEXT PRIMARY KEY,
     first_name TEXT NOT NULL,
     last_name TEXT NOT NULL,
     year TEXT NOT NULL,
     birthdate TEXT NOT NULL DEFAULT ''
   )`,
  LOGIN_CODES_SQL,
];

/** Replace the whole member list: run both statements in one transaction. */
export const REPLACE_MEMBERS_SQL = [
  `DELETE FROM members`,
  `INSERT INTO members (email, first_name, last_name, year, birthdate)
   SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[])`,
];

export const SEED_CHOICE_SQL = `INSERT INTO tallies (choice_id) VALUES ($1) ON CONFLICT DO NOTHING`;
