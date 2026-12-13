import { beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { pgliteAdapter, type VoteDb } from "../db";
import {
  CODE_TTL_MS,
  MAX_ATTEMPTS,
  MAX_SENDS_PER_DAY,
  RESEND_COOLDOWN_MS,
  checkCode,
  generateCode,
  issueCode,
  normalizeCode,
} from "../email-code";

const SECRET = "x".repeat(32);
const NOW = new Date("2026-12-12T10:00:00Z");
const EMAIL = "jane.doe@student-cs.fr";
const at = (ms: number) => new Date(NOW.getTime() + ms);
const wrong = (code: string) => (code === "000000" ? "111111" : "000000");

let db: VoteDb;
beforeEach(() => {
  // No ensureSchema: the module must create its own table (Neon has no automatic setup).
  db = pgliteAdapter(new PGlite());
});

async function issue(now = NOW, email = EMAIL): Promise<string> {
  const r = await issueCode(db, email, SECRET, now);
  if (!r.ok) throw new Error(`expected a code, got ${r.reason}`);
  return r.code;
}

describe("codes", () => {
  it("are 6 digits", () => {
    for (let i = 0; i < 50; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });

  it("normalizes what people type", () => {
    expect(normalizeCode(" 123 456 ")).toBe("123456");
    expect(normalizeCode("123-456")).toBe("123456");
    expect(normalizeCode("12345")).toBeNull();
    expect(normalizeCode("12345a")).toBeNull();
    expect(normalizeCode(null)).toBeNull();
  });
});

describe("issueCode / checkCode", () => {
  it("accepts the right code once", async () => {
    const code = await issue();
    await expect(checkCode(db, EMAIL, code, SECRET, at(1000))).resolves.toBe("ok");
    await expect(checkCode(db, EMAIL, code, SECRET, at(2000))).resolves.toBe("expired");
  });

  it("stores no email or code in clear", async () => {
    const code = await issue();
    const rows = await db.query<Record<string, unknown>>(`SELECT * FROM login_codes`);
    expect(JSON.stringify(rows)).not.toContain(EMAIL);
    expect(JSON.stringify(rows)).not.toContain(code);
  });

  it("rejects a wrong code, another email's code and an expired code", async () => {
    const code = await issue();
    const other = await issue(NOW, "bob@student-cs.fr");
    await expect(checkCode(db, EMAIL, wrong(code), SECRET, NOW)).resolves.toBe("invalid");
    if (other !== code) await expect(checkCode(db, EMAIL, other, SECRET, NOW)).resolves.toBe("invalid");
    await expect(checkCode(db, EMAIL, code, SECRET, at(CODE_TTL_MS))).resolves.toBe("expired");
  });

  it("locks the code after too many wrong tries, even if the right one comes next", async () => {
    const code = await issue();
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      await expect(checkCode(db, EMAIL, wrong(code), SECRET, NOW)).resolves.toBe("invalid");
    }
    await expect(checkCode(db, EMAIL, code, SECRET, NOW)).resolves.toBe("expired");
  });

  it("knows nothing about an email that never got a code", async () => {
    await expect(checkCode(db, EMAIL, "123456", SECRET, NOW)).resolves.toBe("expired");
  });

  it("waits a minute between codes, and a new code replaces the old one with fresh tries", async () => {
    const first = await issue();
    await expect(issueCode(db, EMAIL, SECRET, at(RESEND_COOLDOWN_MS - 1))).resolves.toEqual({
      ok: false,
      reason: "cooldown",
    });
    for (let i = 0; i < MAX_ATTEMPTS; i++) await checkCode(db, EMAIL, wrong(first), SECRET, NOW);

    const second = await issue(at(RESEND_COOLDOWN_MS));
    if (second !== first) {
      await expect(checkCode(db, EMAIL, first, SECRET, at(RESEND_COOLDOWN_MS))).resolves.toBe("invalid");
    }
    await expect(checkCode(db, EMAIL, second, SECRET, at(RESEND_COOLDOWN_MS))).resolves.toBe("ok");
  });

  it("caps codes per email per day, then allows them again", async () => {
    let t = 0;
    for (let i = 0; i < MAX_SENDS_PER_DAY; i++, t += RESEND_COOLDOWN_MS) await issue(at(t));
    await expect(issueCode(db, EMAIL, SECRET, at(t))).resolves.toEqual({ ok: false, reason: "limit" });
    await expect(issueCode(db, EMAIL, SECRET, at(24 * 60 * 60 * 1000 + t))).resolves.toMatchObject({ ok: true });
  });

  it("needs the session secret", async () => {
    await expect(issueCode(db, EMAIL, "short", NOW)).rejects.toThrow(/VOTE_SESSION_SECRET/);
    await expect(checkCode(db, EMAIL, "123456", undefined, NOW)).rejects.toThrow(/VOTE_SESSION_SECRET/);
  });
});
