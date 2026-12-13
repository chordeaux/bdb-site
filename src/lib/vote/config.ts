/**
 * Voting schedule + feature flags, read from env vars.
 *
 *   VOTE_OPENS_AT   ISO date with offset, e.g. 2026-12-01T09:00:00+01:00
 *   VOTE_CLOSES_AT  ISO date with offset
 *   VOTE_MOCK_AUTH  "true" to enable the placeholder email login (testing only;
 *                   always refused on the Vercel production deployment)
 *
 * Missing/invalid dates — including dates without an explicit timezone — keep the vote closed.
 */

type Env = Record<string, string | undefined>;

export type VotingPhase = "before" | "open" | "after";

export interface VoteSchedule {
  opensAt: Date | null;
  closesAt: Date | null;
}

// Require an explicit offset: a bare "2026-12-01T09:00:00" would silently be read as UTC on Vercel.
const HAS_TIMEZONE = /(Z|[+-]\d{2}:\d{2})$/;

function parseDate(value: string | undefined): Date | null {
  if (!value || !HAS_TIMEZONE.test(value.trim())) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseSchedule(env: Env): VoteSchedule {
  const opensAt = parseDate(env.VOTE_OPENS_AT);
  const closesAt = parseDate(env.VOTE_CLOSES_AT);
  if (!opensAt || !closesAt || closesAt <= opensAt) {
    return { opensAt: null, closesAt: null };
  }
  return { opensAt, closesAt };
}

export function getVotingPhase(now: Date, schedule: VoteSchedule): VotingPhase {
  const { opensAt, closesAt } = schedule;
  if (!opensAt || !closesAt || now < opensAt) return "before";
  if (now >= closesAt) return "after";
  return "open";
}

export function isMockAuthEnabled(env: Env): boolean {
  return env.VOTE_MOCK_AUTH === "true" && env.VERCEL_ENV !== "production";
}

/**
 * The in-memory PGlite DB loses votes on restart and is per-process, so it must
 * never back a real election. Allowed in dev; in production builds only with an
 * explicit VOTE_ALLOW_PGLITE=true (local e2e), and never on Vercel production.
 */
export function isPgliteAllowed(env: Env): boolean {
  if (env.VERCEL_ENV === "production") return false;
  if (env.NODE_ENV !== "production") return true;
  return env.VOTE_ALLOW_PGLITE === "true";
}

/** ViaRezo's OIDC issuer (its discovery doc lives at <issuer>/.well-known/openid-configuration). */
export const DEFAULT_OIDC_ISSUER = "https://moncompte.viarezo.fr";

export interface OidcSettings {
  issuer: string;
  clientId: string;
  clientSecret: string;
  /** Exact callback URL registered with ViaRezo; null ⇒ derived from the request (`<origin>/vote/callback`). */
  redirectUri: string | null;
}

/**
 * School login (ViaRezo OIDC). Enabled once VIAREZO_CLIENT_ID and VIAREZO_CLIENT_SECRET are set.
 *   VOTE_OIDC_REDIRECT_URI  optional, e.g. https://bdbcs.fr/vote/callback
 *   VOTE_OIDC_ISSUER        optional override of the issuer
 */
export function getOidcSettings(env: Env): OidcSettings | null {
  const clientId = env.VIAREZO_CLIENT_ID?.trim();
  const clientSecret = env.VIAREZO_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return {
    issuer: env.VOTE_OIDC_ISSUER?.trim() || DEFAULT_OIDC_ISSUER,
    clientId,
    clientSecret,
    redirectUri: env.VOTE_OIDC_REDIRECT_URI?.trim() || null,
  };
}

/** How login codes are delivered: through Resend, or printed to the server log (test mode only). */
export type EmailCodeSettings = { kind: "resend"; apiKey: string; from: string } | { kind: "log" };

/**
 * Email-code login (for members without a ViaRezo account). Enabled once RESEND_API_KEY and
 * VOTE_EMAIL_FROM (e.g. `BDB <vote@bdbcs.fr>`, on a domain verified in Resend) are set.
 * In test mode (VOTE_MOCK_AUTH) without them, codes are printed to the server log instead.
 */
export function getEmailCodeSettings(env: Env): EmailCodeSettings | null {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.VOTE_EMAIL_FROM?.trim();
  if (apiKey && from) return { kind: "resend", apiKey, from };
  return isMockAuthEnabled(env) ? { kind: "log" } : null;
}

export function getSchedule(): VoteSchedule {
  return parseSchedule(process.env);
}
