import { describe, expect, it } from "vitest";
import { getVotingPhase, parseSchedule, isMockAuthEnabled, isPgliteAllowed } from "../config";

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
