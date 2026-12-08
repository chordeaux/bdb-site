import { describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken, normalizeMemberId, voterKey } from "../session";

const SECRET = "a".repeat(32);
const NOW = new Date("2026-12-01T10:00:00Z");

describe("session tokens", () => {
  it("round-trips a member id", () => {
    const token = createSessionToken("alice@student-cs.fr", SECRET, NOW);
    expect(verifySessionToken(token, SECRET, NOW)).toEqual({ memberId: "alice@student-cs.fr" });
  });

  it("rejects a token signed with another secret", () => {
    const token = createSessionToken("alice@student-cs.fr", SECRET, NOW);
    expect(verifySessionToken(token, "b".repeat(32), NOW)).toBeNull();
  });

  it("rejects a tampered payload", () => {
    const token = createSessionToken("alice@student-cs.fr", SECRET, NOW);
    const [, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "mallory@x.fr", exp: NOW.getTime() + 1e6 })).toString("base64url");
    expect(verifySessionToken(`${forged}.${sig}`, SECRET, NOW)).toBeNull();
  });

  it("rejects a tampered signature of a different length", () => {
    const token = createSessionToken("alice@student-cs.fr", SECRET, NOW);
    expect(verifySessionToken(token + "x", SECRET, NOW)).toBeNull();
  });

  it("rejects an expired token", () => {
    const token = createSessionToken("alice@student-cs.fr", SECRET, NOW, 60_000);
    expect(verifySessionToken(token, SECRET, new Date(NOW.getTime() + 60_001))).toBeNull();
  });

  it("rejects garbage", () => {
    for (const bad of ["", "abc", "a.b.c", ".", "%%%.%%%"]) {
      expect(verifySessionToken(bad, SECRET, NOW)).toBeNull();
    }
  });

  it("refuses a weak secret", () => {
    expect(() => createSessionToken("a@b.fr", "short", NOW)).toThrow(/VOTE_SESSION_SECRET/);
    expect(verifySessionToken("x.y", "short", NOW)).toBeNull();
  });
});

describe("normalizeMemberId", () => {
  it("trims and lowercases valid emails", () => {
    expect(normalizeMemberId("  Alice@Student-CS.fr ")).toBe("alice@student-cs.fr");
  });

  it("rejects invalid input", () => {
    for (const bad of ["", "not-an-email", "a@b", "a b@c.fr", null, 42, "x".repeat(250) + "@a.fr"]) {
      expect(normalizeMemberId(bad)).toBeNull();
    }
  });
});

describe("voterKey", () => {
  const PEPPER = "p".repeat(32);
  it("is a deterministic keyed hash that does not contain the email", () => {
    const k = voterKey("alice@student-cs.fr", PEPPER);
    expect(k).toBe(voterKey("alice@student-cs.fr", PEPPER));
    expect(k).not.toContain("alice");
    expect(k).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(voterKey("bob@student-cs.fr", PEPPER)).not.toBe(k);
    expect(voterKey("alice@student-cs.fr", "q".repeat(32))).not.toBe(k);
  });
  it("refuses a weak or missing pepper", () => {
    expect(() => voterKey("a@b.fr", undefined)).toThrow(/VOTE_VOTER_PEPPER/);
    expect(() => voterKey("a@b.fr", "short")).toThrow(/VOTE_VOTER_PEPPER/);
  });
});
