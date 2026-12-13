import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { VoteDb } from "./db";
import { LOGIN_CODES_SQL } from "./schema";

/**
 * Email-code login: a 6-digit code sent to the member's *listed* email, for members without a ViaRezo account.
 *
 * Codes live in the `login_codes` table, not in a cookie: a signed cookie can be replayed, which would allow
 * unlimited guesses. Limits per email: 5 tries per code, 10 minutes per code, one new code per minute,
 * 10 codes per day — so at most ~50 guesses a day against a million possible codes.
 * Rows are keyed by HMAC(secret, email) and deleted as soon as the code is used.
 */

export const CODE_TTL_MS = 10 * 60 * 1000;
export const MAX_ATTEMPTS = 5;
export const RESEND_COOLDOWN_MS = 60 * 1000;
export const MAX_SENDS_PER_DAY = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_SECRET_LENGTH = 32;

function assertSecret(secret: string | undefined): asserts secret is string {
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`VOTE_SESSION_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters`);
  }
}

// Domain-separated from session tokens and login state.
function emailKey(email: string, secret: string): string {
  return createHmac("sha256", secret).update(`email-code-key.${email}`).digest("base64url");
}

function hashCode(key: string, code: string, secret: string): string {
  return createHmac("sha256", secret).update(`email-code.${key}.${code}`).digest("base64url");
}

export function generateCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

/** "123 456" / " 123456 " → "123456"; null unless exactly 6 digits. */
export function normalizeCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.replace(/[\s-]/g, "");
  return /^\d{6}$/.test(code) ? code : null;
}

// Neon has no automatic schema setup, so make sure the table exists once per process
// (no `vote:db-setup` needed when deploying this mid-election).
const ensured = new WeakMap<VoteDb, Promise<unknown>>();
function ensureTable(db: VoteDb): Promise<unknown> {
  let p = ensured.get(db);
  if (!p) {
    p = db.query(LOGIN_CODES_SQL).catch((err) => {
      ensured.delete(db);
      throw err;
    });
    ensured.set(db, p);
  }
  return p;
}

export type IssueResult = { ok: true; code: string } | { ok: false; reason: "cooldown" | "limit" };

/** Create (or replace) the code for `email`, unless it was sent less than a minute ago or too often today. */
export async function issueCode(db: VoteDb, email: string, secret: string | undefined, now: Date): Promise<IssueResult> {
  assertSecret(secret);
  await ensureTable(db);
  const key = emailKey(email, secret);
  const code = generateCode();
  const t = now.getTime();
  const rows = await db.query(
    `INSERT INTO login_codes (email_key, code_hash, expires_at, attempts, sends, last_sent_at)
     VALUES ($1, $2, $3::timestamptz, 0, 1, $4::timestamptz)
     ON CONFLICT (email_key) DO UPDATE SET
       code_hash = EXCLUDED.code_hash,
       expires_at = EXCLUDED.expires_at,
       attempts = 0,
       sends = CASE WHEN login_codes.last_sent_at <= $6::timestamptz THEN 1 ELSE login_codes.sends + 1 END,
       last_sent_at = EXCLUDED.last_sent_at
     WHERE login_codes.last_sent_at <= $5::timestamptz
       AND (login_codes.last_sent_at <= $6::timestamptz OR login_codes.sends < $7)
     RETURNING sends`,
    [
      key,
      hashCode(key, code, secret),
      new Date(t + CODE_TTL_MS).toISOString(),
      now.toISOString(),
      new Date(t - RESEND_COOLDOWN_MS).toISOString(),
      new Date(t - DAY_MS).toISOString(),
      MAX_SENDS_PER_DAY,
    ],
  );
  if (rows.length) return { ok: true, code };

  const [row] = await db.query<{ recent: boolean }>(
    `SELECT last_sent_at > $2::timestamptz AS recent FROM login_codes WHERE email_key = $1`,
    [key, new Date(t - RESEND_COOLDOWN_MS).toISOString()],
  );
  return { ok: false, reason: row?.recent ? "cooldown" : "limit" };
}

export type CheckResult = "ok" | "invalid" | "expired";

/**
 * Check a code. Every try counts (atomically, before comparing); a correct code is single-use.
 * "expired" also covers "no code", "already used" and "too many tries".
 */
export async function checkCode(
  db: VoteDb,
  email: string,
  code: string,
  secret: string | undefined,
  now: Date,
): Promise<CheckResult> {
  assertSecret(secret);
  await ensureTable(db);
  const key = emailKey(email, secret);
  const rows = await db.query<{ code_hash: string }>(
    `UPDATE login_codes SET attempts = attempts + 1
     WHERE email_key = $1 AND expires_at > $2::timestamptz AND attempts < $3
     RETURNING code_hash`,
    [key, now.toISOString(), MAX_ATTEMPTS],
  );
  if (!rows.length) return "expired";

  const expected = Buffer.from(rows[0].code_hash);
  const actual = Buffer.from(hashCode(key, code, secret));
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return "invalid";

  // Single use: only the request that deletes the row wins (guards against two parallel submits).
  const deleted = await db.query(`DELETE FROM login_codes WHERE email_key = $1 AND code_hash = $2 RETURNING 1`, [
    key,
    rows[0].code_hash,
  ]);
  return deleted.length ? "ok" : "expired";
}
