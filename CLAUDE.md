# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Website of the BDB (bachelor students' association): Next.js 16 App Router, React 19 with the React Compiler on
(`reactCompiler: true`), Tailwind v4, deployed on Vercel. Node ≥ 22.9.

## Commands

```bash
npm run dev              # dev server on :3000 (or use PM2, below)
npm run build
npm run lint             # eslint (flat config, eslint-config-next)
npm run typecheck        # tsc --noEmit
npm test                 # vitest run (unit + PGlite DB + components)
npx vitest run src/lib/vote/__tests__/vote.test.ts   # one test file
npx vitest run -t "name of test"                     # tests matching a name
npm run test:e2e         # next build, then Playwright on 5 servers (ports 3101-3105); screenshots → e2e/.screens
npx playwright test -g "name"   # one e2e test (after a build already exists)
npm run vote:db-setup    # create tables + seed options in Neon (idempotent)
npm run vote:members-import  # replace the member list in Neon from data/members.csv
npm run vote:results     # print totals (after closing); -- --save writes data/results/*.json+csv
npm run vote:reset       # wipe test votes (keeps members/options); refuses after VOTE_OPENS_AT unless -- --force
```

Vitest runs in the `node` environment by default; component tests opt in with a `// @vitest-environment jsdom`
first line. Tests live in `__tests__/` next to the code (`src/**/*.test.{ts,tsx}`); `@/` maps to `src/`.

## PM2 Services

| Port | Name | Type |
|------|------|------|
| 3000 | bdb-site-3000 | Next.js |

```bash
pm2 start ecosystem.config.cjs   # First time
pm2 start all                    # After first time
pm2 stop all / pm2 restart all
pm2 start bdb-site-3000 / pm2 stop bdb-site-3000
pm2 logs / pm2 status / pm2 monit
pm2 save / pm2 resurrect
```

`ecosystem.config.cjs` sets `interpreter` to a Windows path (`C:/Program Files/nodejs/node.exe`); on Linux/macOS
that line must be changed or removed before PM2 can start the app.

## Site structure

- Content is data-driven from `src/data/` (`events.tsx`, `clubs.ts`, `contact.ts`, `candidates.ts`); pages in
  `src/app/*/page.tsx` mostly render these arrays. Adding an event = adding an entry to `Events`;
  `events/[slug]` is statically generated from it, and gallery images go in `public/events/<slug>/`.
- Every page composes `Navbar` + content + `Footer` itself (no shared layout chrome in `layout.tsx`).
- `AnimatedContent`, `FadeContent`, `SplitText`, `Particles` are React Bits components (plain `.jsx` with
  hand-written `.d.ts`), pulled via the `@react-bits` shadcn registry in `components.json`. They use GSAP / OGL.
- Brand colours are CSS vars in `src/app/globals.css` exposed as Tailwind `brand-blue`, `brand-orange`, `brand-gold`;
  display font is the local Melodrama (`--font-melodrama`).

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
- `src/app/vote/page.tsx` — server component (`force-dynamic`), picks the screen (closed → ended → login → not member → voted → ballot)
- `src/app/vote/actions.ts` — server actions; `castVoteAction` re-checks everything server-side
- `src/lib/vote/vote.ts` — `castVote` + atomic one-statement `recordVote` (one vote per member, race-safe)
- `src/lib/vote/db.ts` — tiny `VoteDb.query()` interface over Neon or in-memory PGlite (real Postgres, so DB tests
  exercise the same SQL); schema/seed SQL in `schema.ts`
- `src/lib/vote/{config,session,auth,membership}.ts`, `src/data/candidates.ts` (ballot options — placeholder lists;
  `id`s are stored in the DB, keep them stable once voting opens and re-run `vote:db-setup` after adding one)

Env is read at request time, so the e2e suite starts one `next start` per election phase (before / open / after /
no-auth / live flip) with different `VOTE_OPENS_AT`/`VOTE_CLOSES_AT`; see `playwright.config.ts`.

**Login = school OIDC (ViaRezo, issuer `https://moncompte.viarezo.fr`)** via `openid-client`, enabled when
`VIAREZO_CLIENT_ID` + `VIAREZO_CLIENT_SECRET` are set (optional `VOTE_OIDC_REDIRECT_URI`, default `<origin>/vote/callback`).
`/vote/login` (route handler) → ViaRezo → `/vote/callback` → `startSession(email)`; code flow + PKCE + state + nonce,
kept in a 10-min signed `bdb_vote_login` cookie (`src/lib/vote/login-state.ts`, `oidc.ts`). Failures come back as
`/vote?login=<code>`. No identity-provider data or tokens are stored — deliberately no auth library with DB tables.
The mock email form (`signInAction`) still works alongside it when `VOTE_MOCK_AUTH=true`.
**Second login = 6-digit email code** (for members without ViaRezo), enabled when `RESEND_API_KEY` + `VOTE_EMAIL_FROM`
are set (in test mode without them, codes are printed to the server log). `emailCodeAction` (`actions.ts`, UI in
`components/vote/EmailCodeForm.tsx`) only sends to an email *exactly* in `members` (never the name fallback — that would
hand out other people's ballots) and answers the same either way. Codes live in `login_codes` (`email-code.ts`; keyed by
HMAC(session secret, email), created on first use so no `vote:db-setup` is needed): 10 min, 5 tries, 1/min, 10/day,
single use. The session carries the listed email, so ViaRezo and email logins share one voter key.

**Membership = the `members` table** (cotisants), loaded from the git-ignored `data/members.csv`
(`email,first_name,last_name,year,birthdate[,email_status]`) with `npm run vote:members-import`; the in-memory
PGlite DB auto-loads that file in dev. **The repo is public: member data must never be committed** (`/data/` is
ignored; raw spreadsheets live in `data/raw/`, the school's official incoming-student lists in `data/raw/incoming/`).
Emails/names/birthdates in the CSV come from the official lists (`email_status=official`); the few rows not on them
are `unverified-not-in-school-list`. At login `resolveMemberId` (`membership.ts` + pure `members.ts`) matches by
email, then falls back to an unambiguous name match (extra given names OK, birthdate must not contradict).
The session then carries the member's *listed* email, so each membership gets one vote and `isMember` is a lookup.

**Home page promo:** `src/components/VotePromo.tsx` (server component under the hero; `/` is `force-dynamic` so it
follows the env dates) reuses `vote/Countdown` with `size="lg"`; hidden when the dates aren't set. The navbar Vote
button and the promo CTA use the `.vote-bubble` class in `globals.css` (header pastels inside, brand-gradient ring).

**Results:** `/vote/results`, only for `VOTE_ADMIN_EMAILS` (sign in via `/vote/login?next=results`, works after
closing). Shows turnout live; tallies only once `VOTE_CLOSES_AT` has passed (same rule as `vote:results`).
