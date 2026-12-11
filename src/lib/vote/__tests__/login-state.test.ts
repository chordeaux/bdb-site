import { describe, expect, it } from "vitest";
import { LOGIN_STATE_TTL_MS, loginErrorMessage, openPendingLogin, sealPendingLogin, toReturnPath } from "../login-state";
import { createSessionToken } from "../session";

const SECRET = "x".repeat(32);
const NOW = new Date("2026-12-01T10:00:00Z");
const PENDING = { state: "st", nonce: "no", codeVerifier: "cv", returnTo: "/vote/results" as const };

describe("pending login cookie", () => {
  it("round-trips state, nonce and PKCE verifier", () => {
    expect(openPendingLogin(sealPendingLogin(PENDING, SECRET, NOW), SECRET, NOW)).toEqual(PENDING);
  });

  it("expires", () => {
    const token = sealPendingLogin(PENDING, SECRET, NOW);
    expect(openPendingLogin(token, SECRET, new Date(NOW.getTime() + LOGIN_STATE_TTL_MS))).toBeNull();
  });

  it("rejects tampering, a wrong secret and garbage", () => {
    const token = sealPendingLogin(PENDING, SECRET, NOW);
    const [body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...PENDING, state: "evil", exp: NOW.getTime() + 1e6 })).toString("base64url");
    expect(openPendingLogin(`${forged}.${sig}`, SECRET, NOW)).toBeNull();
    expect(openPendingLogin(`${body}.${sig}x`, SECRET, NOW)).toBeNull();
    expect(openPendingLogin(token, "y".repeat(32), NOW)).toBeNull();
    expect(openPendingLogin("nope", SECRET, NOW)).toBeNull();
    expect(openPendingLogin(undefined, SECRET, NOW)).toBeNull();
  });

  it("does not accept a session token as login state", () => {
    expect(openPendingLogin(createSessionToken("a@b.fr", SECRET, NOW), SECRET, NOW)).toBeNull();
  });

  it("only ever returns to an allowed path", () => {
    const token = sealPendingLogin(PENDING, SECRET, NOW);
    expect(openPendingLogin(token, SECRET, NOW)?.returnTo).toBe("/vote/results");
    expect(toReturnPath("https://evil.example")).toBe("/vote");
    expect(toReturnPath("//evil.example")).toBe("/vote");
    expect(toReturnPath(undefined)).toBe("/vote");
  });

  it("refuses to seal with a short secret", () => {
    expect(() => sealPendingLogin(PENDING, "short", NOW)).toThrow(/VOTE_SESSION_SECRET/);
  });
});

describe("loginErrorMessage", () => {
  it("maps known codes and ignores anything else", () => {
    expect(loginErrorMessage("cancelled")).toMatch(/cancelled/);
    expect(loginErrorMessage("toString")).toBeNull();
    expect(loginErrorMessage("<script>")).toBeNull();
    expect(loginErrorMessage(["failed"])).toBeNull();
    expect(loginErrorMessage(undefined)).toBeNull();
  });
});
