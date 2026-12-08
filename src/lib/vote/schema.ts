/**
 * Vote tables. Kept dependency-free so `scripts/vote-db-setup.mjs` can import it.
 *
 * Anonymity by design: `voters` only records *that* someone voted (as an HMAC
 * of their member id, see `voterKey`), `tallies` only holds counts.
 * No timestamps, no row linking a member to a choice.
 */
export const SCHEMA_SQL = [
  `CREATE TABLE IF NOT EXISTS voters (member_id TEXT PRIMARY KEY)`,
  `CREATE TABLE IF NOT EXISTS tallies (choice_id TEXT PRIMARY KEY, votes INTEGER NOT NULL DEFAULT 0)`,
];

export const SEED_CHOICE_SQL = `INSERT INTO tallies (choice_id) VALUES ($1) ON CONFLICT DO NOTHING`;
