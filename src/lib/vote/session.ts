import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Stateless signed session tokens: `base64url(payload).base64url(hmac)`.
 * Pure functions (no cookies / env access) so they can be unit-tested.
 */

const MIN_SECRET_LENGTH = 32;
export const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

interface Payload {
  sub: string;
  exp: number;
}

function sign(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

function assertSecret(secret: string | undefined): asserts secret is string {
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`VOTE_SESSION_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters`);
  }
}

export function createSessionToken(
  memberId: string,
  secret: string | undefined,
  now: Date,
  ttlMs: number = SESSION_TTL_MS,
): string {
  assertSecret(secret);
  const payload: Payload = { sub: memberId, exp: now.getTime() + ttlMs };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export function verifySessionToken(
  token: string | undefined,
  secret: string | undefined,
  now: Date,
): { memberId: string } | null {
  if (!token || !secret || secret.length < MIN_SECRET_LENGTH) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;

  const expected = Buffer.from(sign(body, secret));
  const actual = Buffer.from(sig);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<Payload>;
    if (typeof payload.sub !== "string" || typeof payload.exp !== "number") return null;
    if (payload.exp <= now.getTime()) return null;
    return { memberId: payload.sub };
  } catch {
    return null;
  }
}

/**
 * Key stored in `voters` instead of the raw email: HMAC(pepper, memberId).
 * Dedup still works (deterministic), but the table holds no emails.
 * The pepper must stay constant for the whole election.
 */
export function voterKey(memberId: string, pepper: string | undefined): string {
  if (!pepper || pepper.length < MIN_SECRET_LENGTH) {
    throw new Error(`VOTE_VOTER_PEPPER must be set to at least ${MIN_SECRET_LENGTH} characters`);
  }
  return createHmac("sha256", pepper).update(memberId).digest("base64url");
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Canonical member id (lowercased email), or null if the input isn't a plausible email. */
export function normalizeMemberId(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim().toLowerCase();
  if (value.length > 254 || !EMAIL_RE.test(value)) return null;
  return value;
}
