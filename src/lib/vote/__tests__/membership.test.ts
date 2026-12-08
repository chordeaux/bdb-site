import { describe, expect, it } from "vitest";
import { isMember } from "../membership";

describe("isMember (placeholder)", () => {
  const env = { VOTE_MOCK_AUTH: "true", VOTE_MOCK_MEMBERS: " Alice@student-cs.fr, bob@student-cs.fr ,," };

  it("accepts members listed in VOTE_MOCK_MEMBERS (case-insensitive)", async () => {
    await expect(isMember("alice@student-cs.fr", env)).resolves.toBe(true);
    await expect(isMember("bob@student-cs.fr", env)).resolves.toBe(true);
  });

  it("rejects people not on the list", async () => {
    await expect(isMember("eve@student-cs.fr", env)).resolves.toBe(false);
    await expect(isMember("", env)).resolves.toBe(false);
  });

  it("fails closed when mock auth is disabled", async () => {
    await expect(isMember("alice@student-cs.fr", { VOTE_MOCK_MEMBERS: env.VOTE_MOCK_MEMBERS })).resolves.toBe(false);
  });
});
