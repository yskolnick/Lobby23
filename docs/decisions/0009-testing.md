# 0009 Testing approach

Status: proposed for Gate 2. Date: 2026-12-28 (revised after the owner's sign-in ruling and the spec check).

## Context

Today: 11 tests in `test/worker.test.js` on `node:test`, starting `wrangler dev` and talking to it over real WebSockets; all pass (measured). They send no `Origin` header, fake network addresses with `?ip=` under the `TRUST_TEST_IP` variable, and use the built-in room IDs. Later stages need tests for sleep and wake, restarts, cookies, provider sign-in, time limits measured in days, and browser behaviour including accessibility. Tool facts come from `research/testing.md`.

## Options

| Layer | Options | Choice |
| --- | --- | --- |
| Server | `wrangler dev` + `node:test`; wrangler's `createTestHarness()` + `node:test`; Cloudflare's Vitest plugin | **Harness + `node:test`.** No new dependency; it can put the object to sleep on demand (measured) |
| Restart | The harness has no keep-data option | **One file** that starts `wrangler dev --persist-to` twice (measured working) |
| Sign-in provider | A home-made fake; `oauth2-mock-server` | **`oauth2-mock-server`** (MIT, dev only). A home-made one would be protocol code written to test protocol code |
| Browser | `playwright` as a library in `node:test`; `@playwright/test` | **`playwright` as a library** (Apache-2.0) |
| Accessibility | `@axe-core/playwright` (MPL-2.0, dev only) | **Yes**, plus keyboard, large-text and screen-reader checks; axe finds only some problems |

## Decision

- **Tests come from the spec.** Each numbered acceptance check gets at least one test named with its number, written first and seen to fail.
- **Black box.** Server tests speak HTTP and WebSocket to the real Worker.
- **Their own settings.** Tests run against `test/site.json`, never the owner's `public/site.json` (0006). One separate test checks the owner's file is valid.
- **One connection helper.** All tests open chat through `test/helpers/connect.js`, which sends `Origin` (and from stage 2 the session cookie). In stage 1 the 11 existing tests are moved onto it; what they check does not change, how they connect does.
- **Network addresses in tests.** `TRUST_TEST_IP` and `?ip=` stay through stage 1, because per-address rules still exist there. Stage 2 removes address rules and the variable with them.
- **Test-only doors.** When the Worker variable `TEST_HOOKS=1` is set **and** the host is `localhost`: move the clock forward, and run the clean-up and job runner now. All time in server code comes from one `now()` function. The variable is set only by the harness; a test fails if `wrangler.jsonc` mentions it.
- **Sign-in tests** use one `oauth2-mock-server` kept running for the whole run (restarting it changes its keys and breaks sign-in for a minute, measured). By default it signs everyone in as one person with no email claims, so the helper sets the subject, email and `email_verified` for a chosen pretend person on each sign-in, and can make any claim wrong, which drives every refusal test in 0002, including the damaged signature.
- **Every stage adds:** a sleep-and-wake test (harness `evictDurableObject`, behind one helper); a many-sleeps test for the meter (0011); a dropped-connection test; an upgrade test with a named list of what must survive (0007); a "not allowed" test for every action in the rights table (0010); and the delete-account test below.
- **The delete-account test** makes a member with a random screen name and email, uses every feature built so far, deletes the account, runs jobs to the end, then searches every table and the key-value store. It passes only if the member's ID, name and email appear nowhere **except in the named list of allowed leftovers in DATA.md** (for example the held screen name). A new leftover fails the test until DATA.md and the README list it.
- **Browser tests** run at 360 pixels wide, with reduced motion, at 200% text size, and by keyboard only for each main task, and assert zero axe findings for WCAG 2.2 AA tags. The experience reviewer does a screen-reader pass each stage; that part is a person's (or agent's) report, not an automated test.
- **GitHub Actions:** `research/testing.md` section 4 shows one job (`server`): `pull_request` and pushes to `main`, `permissions: contents: read`, actions pinned to commit IDs, no secrets. We add a second job, `browser`, of the same shape. Neither has run on GitHub yet; stage 1 is the first time.
- **The whole suite runs twice in a row** before a stage is called done.

Dev dependencies: `oauth2-mock-server` (MIT, a stand-in sign-in provider), `playwright` (Apache-2.0, drives a real browser), `@axe-core/playwright` (MPL-2.0, automated accessibility checks). None ships to visitors. `oauth2-mock-server` needs Node 22.12 or later; `package.json` will say `>=22.12`.

## Consequences

- Local runs cannot show Cloudflare's real limits; wrangler does not enforce the processor limit (measured). Real numbers come only from real deploys (PLAN.md section 4).
- The mock provider proves our use of the library, not any real provider's behaviour. Each preset is "untested" until someone signs in through it on a deployed site.
- Browser tests are a separate job so server feedback stays quick.

## Not confirmed

- The workflow and browser install on GitHub Actions (first run in stage 1).
- How the chosen pretend person reaches the mock provider (0002); settled by the first task of stage 2.

Closed: Node 22's `WebSocket` sends a custom `Origin` and `Cookie` (measured in the second spec check), so no extra package is needed.

## Revisit when

- Tests need to call private object methods; then look at the Vitest plugin again.
- The suite takes more than about 5 minutes.
