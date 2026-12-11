import { beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { ensureSchema, pgliteAdapter, replaceMembers, type VoteDb } from "../db";
import { isMember, resolveMemberId } from "../membership";
import type { Member } from "../members";

const MEMBERS: Member[] = [
  { email: "jane.doe@student-cs.fr", first_name: "Jane", last_name: "Doe", year: "2A", birthdate: "2007-01-02" },
  { email: "lea.dupont@student-cs.fr", first_name: "Léa", last_name: "Dupont", year: "1A", birthdate: "" },
];
const none = { email: null, givenName: null, familyName: null, birthdate: null };

let db: VoteDb;
beforeEach(async () => {
  db = pgliteAdapter(new PGlite());
  await ensureSchema(db, ["blank"]);
  await replaceMembers(db, MEMBERS);
});

describe("isMember", () => {
  it("accepts listed members (case-insensitive) and rejects everyone else", async () => {
    await expect(isMember("Jane.Doe@student-cs.fr", db, {})).resolves.toBe(true);
    await expect(isMember("eve@student-cs.fr", db, {})).resolves.toBe(false);
    await expect(isMember("", db, {})).resolves.toBe(false);
  });

  it("also accepts VOTE_MOCK_MEMBERS, but only in test mode", async () => {
    const env = { VOTE_MOCK_AUTH: "true", VOTE_MOCK_MEMBERS: " Alice@student-cs.fr, bob@student-cs.fr ,," };
    await expect(isMember("alice@student-cs.fr", db, env)).resolves.toBe(true);
    await expect(isMember("alice@student-cs.fr", db, { VOTE_MOCK_MEMBERS: env.VOTE_MOCK_MEMBERS })).resolves.toBe(false);
    await expect(isMember("alice@student-cs.fr", db, { ...env, VERCEL_ENV: "production" })).resolves.toBe(false);
  });
});

describe("resolveMemberId", () => {
  it("uses the listed email when the school email matches", async () => {
    await expect(resolveMemberId({ ...none, email: "jane.doe@student-cs.fr" }, db)).resolves.toBe("jane.doe@student-cs.fr");
  });

  it("falls back to the name when the listed (generated) email is wrong", async () => {
    const id = await resolveMemberId(
      { email: "lea.dupont2@student-cs.fr", givenName: "Lea", familyName: "DUPONT", birthdate: null },
      db,
    );
    expect(id).toBe("lea.dupont@student-cs.fr");
    await expect(isMember(id!, db, {})).resolves.toBe(true);
  });

  it("keeps a non-member's own email (so they see 'Membership required')", async () => {
    await expect(
      resolveMemberId({ ...none, email: "Eve@Student-CS.fr", givenName: "Eve", familyName: "X" }, db),
    ).resolves.toBe("eve@student-cs.fr");
  });

  it("returns null when the login identifies nobody", async () => {
    await expect(resolveMemberId(none, db)).resolves.toBeNull();
  });

  it("replaceMembers swaps the whole list", async () => {
    await replaceMembers(db, [MEMBERS[1]]);
    await expect(isMember("jane.doe@student-cs.fr", db, {})).resolves.toBe(false);
    await expect(isMember("lea.dupont@student-cs.fr", db, {})).resolves.toBe(true);
  });
});
