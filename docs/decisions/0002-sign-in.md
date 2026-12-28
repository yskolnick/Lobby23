# 0002 Sign-in

Status: decided by the owner at Gate 1 (decisions 1, 1b, 2). This record fills in how. Date: 2026-12-28.

## Context

- Passwords are out: the smallest safe hashing cost measured 96 ms of processor time against a 10 ms limit (`research/sign-in.md`, measured locally).
- Every account must have a proven email address. Email is also how a member gets back in.
- Cloudflare's own email reaches only the owner's verified addresses on the free plan (`research/cloudflare-limits.md` §4, measured). Resend is free for 100 emails a day and 3,000 a month but needs the owner's own domain (`research/email-services.md`, measured from Resend's pages; nothing was sent).
- Checking a Google sign-in costs about 0.15 ms; a passkey sign-in under 1 ms (`research/hosted-sign-in.md` §4, `research/sign-in.md`; measured locally, not on Cloudflare).

## Options considered

| Option | Result |
| --- | --- |
| Password | Dropped: does not fit the processor limit |
| Passkey only, with recovery codes | Dropped by the owner: email is required |
| Hosted sign-in service (Kinde, Cloudflare Access, Firebase) | Dropped by the owner |
| Emailed link through Resend | **Chosen** (needs the owner's domain) |
| Sign in with Google, checked by the Worker | **Chosen** (no domain, no email sent) |
| Emailed 6-digit code instead of a link | Not chosen: the owner picked links. A code needs guess limits; a link does not |
| Google's page button (their script on our page) | Not chosen: it puts another company's script on every sign-in page |

## Decision

**Proving the email.** The settings file (0006) lists one or both of `resend` and `google`. A third value, `test`, prints the link in the local terminal and is refused unless the site is running on `localhost`.

- **Emailed link.** The member types their email. The reply is always the same sentence, whether or not the address has an account. If a link is due, it is a random 32-byte token, stored only as a SHA-256 hash, good for 15 minutes and for one use. The link opens a plain page with the token after a `#`, so the token is never sent in the address of a request. The page shows a **Continue** button; only pressing it sends the token (as a POST). Opening the link signs nobody in, so mail scanners that fetch links do no harm.
- **Google.** The standard redirect flow with a one-time code, `state`, `nonce` and PKCE. The Worker swaps the code for an ID token straight from Google, then checks the signature against Google's published keys, the issuer, the audience (our client ID), the expiry, the `nonce`, and that `email_verified` is true. We store Google's user ID (`sub`) and match on it first, on email second.
- Both ways lead to the same account, keyed by the email in lower case.

**After that, an optional passkey.** A signed-in member may add passkeys in account settings. Sign-in with a passkey needs no email typed. Checks: one-time challenge kept on the server for 5 minutes, exact origin, the hash of the site's host, user-present flag, signature (ES256 only). The site's full host is the passkey's home (`research/sign-in.md`: full host works on `workers.dev`, measured in Chromium).

**Recovery** is signing in by email or Google again. There are no recovery codes and no owner reset.

**Joining.** A new email needs a valid invite unless the site is set to open (0006). New members then pick a screen name, tick "I am 18 or older" if the site asks for it, and accept the rules. The first owner is the account that proves the email held in the Worker secret `OWNER_EMAIL`.

**Sending.** The Worker (not the object) calls Resend, after it has already answered the browser, so the reply takes the same time whether or not mail was sent. A daily counter stops sending before Resend's cap; the last 20 a day are kept for addresses that already have accounts (0011).

## Consequences

- An owner with no domain and no wish to use Google cannot run a site. The setup guide says this first.
- A Google-only site shuts out people without a Google account. The setup guide says so.
- Whoever controls a member's mailbox or Google account controls their Lobby23 account. This is stated to members.
- Passkeys are tied to the site's address. Owners must set the address before launch (0006).
- Two secrets may be needed (`RESEND_API_KEY`, `GOOGLE_CLIENT_SECRET`). They are Worker secrets, never in the settings file or the repo.

## Not confirmed, and how we confirm

| Fact | How |
| --- | --- |
| Google accepts a `workers.dev` address as a redirect address | Owner tries it during the agreed stage 2 test deploy |
| Real processor time for each sign-in step on a free account | Same test deploy; read `CPU time` in Workers Logs |
| A Worker's `fetch` to Resend sends the `User-Agent` Resend demands | We set it ourselves; confirmed only if the owner has a Resend account at the test deploy. Otherwise marked untested in the stage 2 report |
| Passkeys in Safari, Firefox and on hardware keys | Stage 7 experience review; listed as needing real testers until then |

## Revisit when

- Owners ask for a no-domain, no-Google way in. Brevo without a domain is the lead (`research/email-services.md`, unconfirmed).
- Resend changes its free level or its domain rule.
- Mail scanners are seen pressing buttons; then switch to a typed code.
