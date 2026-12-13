import { describe, expect, it } from "vitest";
import {
  getEmailCodeSettings,
  DEFAULT_OIDC_ISSUER,
  getOidcSettings,
  getVotingPhase,
  parseSchedule,
  isMockAuthEnabled,
  isPgliteAllowed,
} from "../config";

describe("getOidcSettings", () => {
  it("is off until both client id and secret are set", () => {
    expect(getOidcSettings({})).toBeNull();
    expect(getOidcSettings({ VIAREZO_CLIENT_ID: "id" })).toBeNull();
    expect(getOidcSettings({ VIAREZO_CLIENT_ID: "id", VIAREZO_CLIENT_SECRET: "  " })).toBeNull();
  });

  it("defaults the issuer to ViaRezo and the redirect URI to the request origin", () => {
    expect(getOidcSettings({ VIAREZO_CLIENT_ID: "id", VIAREZO_CLIENT_SECRET: "secret" })).toEqual({
      issuer: DEFAULT_OIDC_ISSUER,
      clientId: "id",
      clientSecret: "secret",
      redirectUri: null,
    });
  });

  it("accepts an explicit redirect URI", () => {
    const s = getOidcSettings({
      VIAREZO_CLIENT_ID: "id",
      VIAREZO_CLIENT_SECRET: "secret",
      VOTE_OIDC_REDIRECT_URI: "https://example.org/vote/callback",
    });
    expect(s?.redirectUri).toBe("https://example.org/vote/callback");
  });
});

const OPENS = "2026-12-01T09:00:00+01:00";
const CLOSES = "2026-12-03T18:00:00+01:00";

describe("parseSchedule", () => {
  it("parses ISO dates with offsets", () => {
    const s = parseSchedule({ VOTE_OPENS_AT: OPENS, VOTE_CLOSES_AT: CLOSES });
    expect(s.opensAt?.toISOString()).toBe("2026-12-01T08:00:00.000Z");
    expect(s.closesAt?.toISOString()).toBe("2026-12-03T17:00:00.000Z");
  });

  it("returns nulls for missing or invalid dates", () => {
    expect(parseSchedule({})).toEqual({ opensAt: null, closesAt: null });
    expect(parseSchedule({ VOTE_OPENS_AT: "not a date", VOTE_CLOSES_AT: CLOSES }).opensAt).toBeNull();
  });

  it("treats a close date before the open date as unconfigured", () => {
    expect(parseSchedule({ VOTE_OPENS_AT: CLOSES, VOTE_CLOSES_AT: OPENS })).toEqual({
      opensAt: null,
      closesAt: null,
    });
  });
});

describe("getVotingPhase", () => {
  const schedule = parseSchedule({ VOTE_OPENS_AT: OPENS, VOTE_CLOSES_AT: CLOSES });

  it("is 'before' until the exact opening instant", () => {
    expect(getVotingPhase(new Date("2026-12-01T07:59:59.999Z"), schedule)).toBe("before");
  });

  it("is 'open' from the exact opening instant", () => {
    expect(getVotingPhase(new Date("2026-12-01T08:00:00.000Z"), schedule)).toBe("open");
    expect(getVotingPhase(new Date("2026-12-03T16:59:59.999Z"), schedule)).toBe("open");
  });

  it("is 'after' from the exact closing instant", () => {
    expect(getVotingPhase(new Date("2026-12-03T17:00:00.000Z"), schedule)).toBe("after");
  });

  it("stays 'before' (closed) when the schedule is unconfigured", () => {
    expect(getVotingPhase(new Date(), { opensAt: null, closesAt: null })).toBe("before");
  });
});

describe("isMockAuthEnabled", () => {
  it("is only enabled by the exact string 'true'", () => {
    expect(isMockAuthEnabled({ VOTE_MOCK_AUTH: "true" })).toBe(true);
    expect(isMockAuthEnabled({ VOTE_MOCK_AUTH: "1" })).toBe(false);
    expect(isMockAuthEnabled({ VOTE_MOCK_AUTH: "TRUE " })).toBe(false);
    expect(isMockAuthEnabled({})).toBe(false);
  });
});

describe("hardening", () => {
  it("rejects dates without an explicit timezone (would silently be server-local/UTC)", () => {
    expect(parseSchedule({ VOTE_OPENS_AT: "2026-12-01T09:00:00", VOTE_CLOSES_AT: CLOSES })).toEqual({
      opensAt: null,
      closesAt: null,
    });
    expect(parseSchedule({ VOTE_OPENS_AT: "2026-12-01T08:00:00Z", VOTE_CLOSES_AT: CLOSES }).opensAt).not.toBeNull();
  });

  it("never enables mock auth on the Vercel production deployment", () => {
    expect(isMockAuthEnabled({ VOTE_MOCK_AUTH: "true", VERCEL_ENV: "production" })).toBe(false);
    expect(isMockAuthEnabled({ VOTE_MOCK_AUTH: "true", VERCEL_ENV: "preview" })).toBe(true);
  });
});

describe("isPgliteAllowed", () => {
  it("allows the in-memory DB in development", () => {
    expect(isPgliteAllowed({ NODE_ENV: "development" })).toBe(true);
  });
  it("refuses it in production builds unless explicitly allowed, and never on Vercel production", () => {
    expect(isPgliteAllowed({ NODE_ENV: "production" })).toBe(false);
    expect(isPgliteAllowed({ NODE_ENV: "production", VOTE_MOCK_AUTH: "true" })).toBe(false);
    expect(isPgliteAllowed({ NODE_ENV: "production", VOTE_ALLOW_PGLITE: "true" })).toBe(true);
    expect(isPgliteAllowed({ NODE_ENV: "production", VOTE_ALLOW_PGLITE: "true", VERCEL_ENV: "production" })).toBe(false);
  });
});

describe("getEmailCodeSettings", () => {
  it("sends through Resend once the key and sender are set", () => {
    expect(getEmailCodeSettings({ RESEND_API_KEY: " re_x ", VOTE_EMAIL_FROM: "BDB <vote@bdbcs.fr>" })).toEqual({
      kind: "resend",
      apiKey: "re_x",
      from: "BDB <vote@bdbcs.fr>",
    });
  });

  it("is off without them, except in test mode where codes go to the log", () => {
    expect(getEmailCodeSettings({})).toBeNull();
    expect(getEmailCodeSettings({ RESEND_API_KEY: "re_x" })).toBeNull();
    expect(getEmailCodeSettings({ VOTE_MOCK_AUTH: "true" })).toEqual({ kind: "log" });
    expect(getEmailCodeSettings({ VOTE_MOCK_AUTH: "true", VERCEL_ENV: "production" })).toBeNull();
  });
});
