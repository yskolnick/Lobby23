# Lobby23 build status

Updated: 2026-12-28. A new session can continue from this file and `docs/build/BUILD_RULES.md`.

## Where we are

- **Phase:** B (plan), at **GATE 2**. Waiting for the owner.
- **Ready to show:** `docs/build/PLAN.md` (one-page plan at the top; eight owner questions in section 12), `LOOK.md` with two working samples in `docs/build/look/`, `DATA.md`, `THREATS.md`, decision records 0001 to 0013, `LATER.md`.
- **Checked:** three spec-check rounds (`docs/build/reviews/`). Open moderate items are listed in PLAN.md section 13 with the stage spec that must settle each.
- **Sign-in ruling by the owner:** no hand-written sign-in protocol code. Each site owner picks a provider (Google, Kinde, Logto, or any OpenID Connect provider); `openid-client` does the checks; Lobby23 sends no email and has no passkey code of its own.
- **Next after Gate 2:** architect writes `docs/specs/stage-1-kit.md`, spec-checker attacks it, then GATE 3 (show the first spec, wait).
- **Branch:** `build/phase-a` (docs and agent definitions only; no feature code).

## Done

- Read README, `docs/`, `src/`, `public/`, `test/`.
- `npm ci && npm test`: 11 of 11 pass, about 3 seconds (measured, 2026-12-28, wrangler 4.147.0, Node 22).
- Four scout reports saved in `docs/build/research/`: `cloudflare-limits.md`, `sign-in.md`, `email-services.md`, `testing.md`, `hosted-sign-in.md`, plus `passkey-probe.js` (scratch test Worker that verified a passkey sign-in; not production code).
- Rules saved in `docs/build/BUILD_RULES.md`. Nine agents defined in `.claude/agents/`.

## Shortcuts and limits so far (rule 1)

- Agent models changed at the owner's request: opus for most roles, fable for architect and security-reviewer.
- The scouts ran as general agents on opus, because the agent files were written during the same session.
- Password and passkey costs were measured on local `wrangler dev`, which does not enforce the free plan's processor limit. Real numbers need a deploy to a free account, which needs the owner's go-ahead.
- Nothing was tested on a real Cloudflare account, on GitHub Actions, or with a real email service.

## What the code is today (measured by reading it)

- One Worker and one Durable Object, `ChatHub` (`src/worker.js`, 470 lines). Rooms, names and connections are in memory and on socket attachments; member-made rooms and the moderation record are two stored values.
- People are told apart by network address only. Room hosts are also known by address (`hostIp`).
- No sign-in, no cookies, no origin check on `/ws`, no security headers. These matter once accounts exist.
- The room list is sent to every connected person on every join and leave.
- Front end: `public/index.html`, `app.js`, `style.css`. Member text is added with `textContent`, never as HTML.

## Things to fix that we found on the way

- README, `docs/` and code comments name AOL, and the stylesheet comment names Windows 95 (rule 9). Icons are emoji. Stage 1 and LOOK.md should deal with these.
- The start screen fails four colour-contrast checks (`.logo > span`, `#topic`, `.people-title`, `.people-hint`).
- Names in the people list work with a mouse only; name change and confirmations use browser pop-ups.
- `package.json` already says version 1.0.0; it should be 0.x until the release.
- README and docs say "no accounts" and "no admin login"; both change in stages 2 and 3.
- `observability` is on in `wrangler.jsonc`; the free plan stops logs at 0.5 GB a day.

## Key facts from the scouts (details and links in `research/`)

- Free plan per day: 100,000 requests, 10 ms processor time per request, 13,000 GB-seconds for Durable Objects, 5 million rows read, 100,000 rows written, 5 GB storage. Resets at 00:00 UTC.
- **Rows written is the tightest limit.** Going over the daily row limits stops SQLite Durable Objects from starting until the reset, so storage writes need a budget in the app.
- One Durable Object awake all day fits; two always-awake ones would not.
- Passwords do not fit: the OWASP minimum cost measured 96 ms against a 10 ms limit. Passkey sign-in measured under 1 ms. An emailed link costs almost nothing but needs a mail service.
- Passkeys can be checked with built-in Web Crypto and no library. `workers.dev` hosts work. Changing a site's address later breaks its passkeys.
- Email: Cloudflare's own sending reaches only the owner's verified addresses on the free plan. Resend is the best first service (100 a day free) but needs the owner's own domain. Brevo may work without a domain; not confirmed.
- Tests: keep `node:test`. Wrangler's `createTestHarness()` can put the Durable Object to sleep on demand; a real restart test uses `wrangler dev --persist-to`. Browser tests need `playwright` (Apache-2.0) and `@axe-core/playwright` (MPL-2.0) as dev dependencies.

## Not confirmed

- Processor limit inside a Durable Object on the free plan (docs read as either 10 ms or 30 s).
- Whether the 20-to-1 WebSocket message ratio applies to the free daily request limit.
- Storage per object on the free plan (docs say both 1 GB and 10 GB; plan for 1 GB).
- Whether the Rate Limiting binding is on the free plan. Sign-in limits will be enforced in the Durable Object.
- Brevo without a domain; passkeys in Safari, Firefox and on hardware keys.

## Open questions for the owner (GATE 2)

1. Approve the plan (PLAN.md, one page at the top).
2. Pick a look: A "Front Desk" or B "Wire".
3. The eight questions in PLAN.md section 12.

## Blocked

Nothing.
