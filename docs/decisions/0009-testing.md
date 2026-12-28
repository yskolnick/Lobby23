# 0009 Testing approach

Status: proposed for Gate 2. Date: 2026-12-28.

## Context

Today: 11 tests in `test/worker.test.js` on `node:test`, starting `wrangler dev` and talking to it over real WebSockets; all pass in about 3 seconds (measured, STATUS.md). Later stages need tests for sleep and wake, restarts, cookies, emailed links, Google, passkeys, time limits measured in days, and browser behaviour including accessibility. Everything below about tools comes from `research/testing.md`.

## Options

| Layer | Options | Choice |
| --- | --- | --- |
| Server | Keep `wrangler dev` + `node:test`; wrangler's `createTestHarness()` + `node:test`; Cloudflare's Vitest plugin | **Harness + `node:test`.** No new dependency, and it can put the object to sleep on demand (measured). Vitest would add a second runner and 280 MB |
| Restart | The harness has no keep-data option | **One file** that starts `wrangler dev --persist-to` twice (measured working) |
| Browser | `playwright` as a library in `node:test`; `@playwright/test` | **`playwright` as a library** (Apache-2.0), one runner for everything |
| Accessibility | `@axe-core/playwright` (MPL-2.0, dev only) | **Yes**, plus keyboard-only tests and a human pass; axe finds only some problems |

## Decision

- **Tests come from the spec.** Each numbered acceptance check gets at least one test named with its number, written first and seen to fail.
- **Black box.** Server tests speak HTTP and WebSocket to the real Worker. Sign-in is our own code (0003), so every check in it has a test that feeds it a bad input and expects a refusal.
- **Test-only doors.** When the Worker variable `TEST_HOOKS=1` is set **and** the host is `localhost`, three extra addresses exist: read the last "sent" email, move the clock forward, and run the clean-up job now. All time in server code comes from one `now()` function so the clock can be moved. The variable is set only by the test harness. A test fails if `wrangler.jsonc` mentions it. This replaces today's `TRUST_TEST_IP`.
- **Google** is tested against a small fake Google run by the test itself; the Worker can be pointed at it only under `TEST_HOOKS`.
- **Passkeys** are tested with Chromium's built-in pretend authenticator.
- **Every stage adds:** a sleep-and-wake test (harness `evictDurableObject`, kept behind one helper in case it is renamed), a dropped-connection test, an upgrade test from the previous stage's data (0007), a delete-account test that then searches every table for the member's ID, name and email, and a "not allowed" test for every action in the rights table (0010).
- **Browser tests** run at 360 pixels wide, with reduced motion, by keyboard only for each main task, and assert zero axe findings for WCAG 2.2 AA tags.
- **GitHub Actions:** the workflow in `research/testing.md` §4: `pull_request` and pushes to `main`, `permissions: contents: read`, actions pinned to commit IDs, no secrets, two jobs (server, browser). Not yet run on GitHub; stage 1 is where that is first seen to pass.
- **The whole suite runs twice in a row** before a stage is called done, to catch tests that depend on leftovers.

New dev dependencies: `playwright` (Apache-2.0, to drive a real browser) and `@axe-core/playwright` (MPL-2.0, automated accessibility checks). Neither ships to site visitors.

## Consequences

- The existing 11 tests move to the harness in stage 1 without changing what they check.
- Local runs cannot show Cloudflare's real limits. Wrangler does not enforce the processor limit (measured). Real numbers come from the one owner-run test deploy in stage 2 and the scripted small site in stage 7.
- Fake Google proves our checks, not Google's behaviour. A real Google sign-in is tried once at the stage 2 test deploy.
- Tests that need a browser are slower; they are a separate job so server feedback stays quick.

## Not confirmed

- The workflow and browser install on GitHub Actions (first run in stage 1).
- `evictDurableObject` on wrangler versions newer than 4.147.0. We stay on the installed version until a stage needs otherwise.

## Revisit when

- Tests need to call private object methods or fire alarms directly; then look at the Vitest plugin again.
- The suite takes more than about 5 minutes.
