import { defineConfig, devices } from "@playwright/test";

/**
 * E2E for /vote. Each election phase gets its own `next start` server (env is
 * read at request time), all backed by an in-memory PGlite DB.
 * Run with: npm run test:e2e   (builds first)
 */

const now = Date.now();
const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();
const HOUR = 3600_000;
const DAY = 24 * HOUR;

export const PORTS = { before: 3101, open: 3102, after: 3103, noAuth: 3104, flip: 3105 } as const;

const baseEnv = {
  DATABASE_URL: "pglite://memory",
  VOTE_ALLOW_PGLITE: "true", // `next start` runs with NODE_ENV=production
  VOTE_SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-e2e",
  VOTE_VOTER_PEPPER: "e2e-pepper-e2e-pepper-e2e-pepper-e2e",
  VOTE_MOCK_AUTH: "true",
  VOTE_MOCK_MEMBERS: "alice@student-cs.fr,bob@student-cs.fr,carol@student-cs.fr,dave@student-cs.fr",
};

function server(port: number, env: Record<string, string>) {
  return {
    command: `npx next start -p ${port}`,
    url: `http://localhost:${port}/vote`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { ...baseEnv, ...env },
  };
}

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
  webServer: [
    server(PORTS.before, { VOTE_OPENS_AT: iso(2 * DAY + 3 * HOUR), VOTE_CLOSES_AT: iso(4 * DAY) }),
    server(PORTS.open, { VOTE_OPENS_AT: iso(-HOUR), VOTE_CLOSES_AT: iso(DAY) }),
    server(PORTS.after, { VOTE_OPENS_AT: iso(-2 * DAY), VOTE_CLOSES_AT: iso(-DAY) }),
    server(PORTS.noAuth, { VOTE_OPENS_AT: iso(-HOUR), VOTE_CLOSES_AT: iso(DAY), VOTE_MOCK_AUTH: "false" }),
    // Opens ~60s after the config loads, to watch the countdown flip the page live.
    // Its test runs first (see e2e/vote.spec.ts) so it reliably sees the "before" state.
    server(PORTS.flip, { VOTE_OPENS_AT: iso(60_000), VOTE_CLOSES_AT: iso(DAY) }),
  ],
});
