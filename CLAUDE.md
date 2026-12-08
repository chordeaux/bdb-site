## PM2 Services

| Port | Name | Type |
|------|------|------|
| 3000 | bdb-site-3000 | Next.js |

**Terminal Commands:**
```bash
pm2 start ecosystem.config.cjs   # First time
pm2 start all                    # After first time
pm2 stop all / pm2 restart all
pm2 start bdb-site-3000 / pm2 stop bdb-site-3000
pm2 logs / pm2 status / pm2 monit
pm2 save                         # Save process list
pm2 resurrect                    # Restore saved list
```

## /vote — bureau election

Members sign in, are checked for membership, and vote once (one list or blank). Ballots are anonymous:
`voters` only records *who* voted, `tallies` only holds counts — never link them.

**Env vars** (see `.env.example`): `DATABASE_URL` (Neon, or `pglite://memory` locally), `VOTE_SESSION_SECRET` (≥32 chars),
`VOTE_OPENS_AT` / `VOTE_CLOSES_AT` (ISO with offset; missing/invalid ⇒ page stays closed),
`VOTE_VOTER_PEPPER` (≥32 chars, voters are stored as HMAC(pepper, email) — never change mid-election),
`VOTE_MOCK_AUTH` / `VOTE_MOCK_MEMBERS` (placeholder login — testing only, TEST MODE banner, ignored when `VERCEL_ENV=production`).
`pglite://` is refused in production builds unless `VOTE_ALLOW_PGLITE=true` (e2e only), and always on Vercel production.
`vote:results` refuses to run before `VOTE_CLOSES_AT` (watching tallies live can de-anonymise voters).

**Code map**
- `src/app/vote/page.tsx` — server component, picks the screen (closed → ended → login → not member → voted → ballot)
- `src/app/vote/actions.ts` — server actions; `castVoteAction` re-checks everything server-side
- `src/lib/vote/vote.ts` — `castVote` + atomic one-statement `recordVote` (one vote per member, race-safe)
- `src/lib/vote/{config,session,auth,membership,db}.ts`, `src/data/candidates.ts` (ballot options)

**TODO: real auth.** Replace the placeholder in `signInAction` (must end with `startSession(memberId)`)
and `isMember()` in `src/lib/vote/membership.ts`. Nothing else should need to change.

**Commands**
```bash
npm test                 # vitest (unit + PGlite DB + components)
npm run test:e2e         # builds, then Playwright on 5 servers (ports 3101-3105); screenshots → e2e/.screens
npm run vote:db-setup    # create tables + seed options in Neon (idempotent)
npm run vote:results     # print totals
```
