# 0003 Who writes the sign-in code

Status: **decided: our own code on Web Crypto. To be shown to the owner at Gate 2.** Date: 2026-12-28.

## Context

Gate 1 decision 1a: try Better Auth (an MIT library we would run inside our own Worker) for emailed links, Google and passkeys. Use it if it fits the free plan and the few-dependencies rule. If not, write our own and show the owner why. The trial ran on 2026-12-28; the full report is `docs/build/research/better-auth-trial.md`. Everything marked measured below was measured there, locally, not on Cloudflare.

## Options

1. **Better Auth** 1.7.32 with its emailed-link and passkey parts and Google.
2. **Our own module** on Web Crypto.
3. A passkey-only library (`@passwordless-id/webauthn`, MIT, no dependencies) with our own sessions and links. Kept as a fallback if our passkey checker fails security review twice.

## What the trial found

| Must be true | Better Auth | Our scratch code |
| --- | --- | --- |
| Links, passkeys work end to end locally | Yes (measured). Google was set up but no sign-in was completed | Links and passkeys yes (measured). No Google yet |
| Data in the one object's SQLite (0001) | Yes, through a 28-line driver we wrote; no built-in support; multi-step writes not in one transaction (measured, inferred) | Yes |
| **Session tokens stored only as hashes** (build rules section 7) | **No.** Stored readable, no setting to change it. A wrapper that hashed them made "sign out that device" report success while the device stayed signed in (measured) | Yes (measured) |
| Processor time per request, against a 10 ms limit | 2 to 7.6 ms; passkey check about 7 ms; 8 ms more on first request after sleep (measured) | 0.8 to 2.8 ms (measured) |
| Rows written: new member by link / returning / passkey sign-in | 8 / 5 / 9 (measured) | 5 / 3 / 5 (measured) |
| Packages added, shipped size | 47 packages, about 2.5 MiB (measured) | 0 packages, about 10 KiB (measured) |
| Cookie | HttpOnly, Secure, SameSite=Lax, `__Secure-` prefix (measured) | Ours to set (0004) |
| Same reply whether or not an email has an account | Yes (measured) | Ours to build and test |
| Emailed link signs in only after a button press | No, it signs in when the link is opened; we would add our own page | Ours to build (0002) |
| Stores no readable network address or browser details | Stores both by default (measured) | Stores neither |
| Extra surface | 39 request paths, some unwanted; one let a member store a `javascript:` address (measured) | Only what we write |

Size alone does not rule Better Auth out: the Worker limit is 64 MiB uncompressed, not 3 MiB as an earlier brief said (`research/cloudflare-limits.md`, confirmed again in the trial report).

## Decision

**Option 2: write our own**, in `src/auth/`, using only Web Crypto.

The deciding reason is the session-token rule: Better Auth cannot meet it without a wrapper that broke signing out a single device. The other reasons are 47 packages against none, two to four times the processor cost with a passkey check close to the limit, more rows written per sign-in, and that we would still have to write the storage driver, limits per email, invite checks and the confirm page ourselves.

**The honest argument for Better Auth:** many people use and review it, and its bugs get found and fixed in public (27 advisories listed, none open against the tested version). It has Google sign-in built in. Our code will have only our own review. If the owner prefers it anyway, the trial report lists the five conditions under "Conditions if we use it anyway".

## What we commit to because we chose our own

- Start from the two scratch files, `research/own-sign-in-probe.js` and `research/passkey-probe.js`. They are starting points, not production code. Expect 300 to 500 lines plus about 100 for Google (inferred in the trial report).
- **Every check has a test that proves a bad input is refused**: used, lapsed and altered tokens; each Google claim (signature, issuer, audience, expiry, `nonce`, `state`, `email_verified`); each passkey check (origin, host hash, challenge, flag, signature, owner). The list is THREATS.md section 1.
- The emailed link signs nobody in when opened; only the Continue button does (0002).
- Deleting an account also deletes sign-in links waiting for that email (the trial found Better Auth missed this).
- The security reviewer attacks `src/auth/` line by line in stage 2 and again in stage 7. A serious finding is fixed and re-checked by the same reviewer.
- Passkeys are ES256 only with no attestation. Some hardware keys that offer only other algorithms will not work; email or Google sign-in still does.
- The real processor time is measured at the owner-run test deploy in stage 2.

## Consequences

- No new runtime dependency for sign-in.
- We own every security fix. The release notes and owner's guide must say how owners hear about and install them.
- `src/auth/` exposes a small surface (handle a sign-in request; who is this cookie; end one or all sessions; delete a member's sign-in data), so it could be swapped for a library later without touching the rest.

## Revisit when

- The security review finds the same kind of mistake twice in `src/auth/`.
- Better Auth, or another small library, gains hashed session storage and a build without the parts we do not use.
- We need a sign-in method that is hard to write safely ourselves.
