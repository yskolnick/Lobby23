# 0003 Which code checks a sign-in

Status: **decided: `openid-client`, by the owner's ruling of 2026-12-28.** This record keeps the history, because two earlier answers were tried and dropped the same day.

## Context

Gate 1 decision 1a asked for a trial of Better Auth, with "write our own on Web Crypto" as the fallback. The trial failed, the fallback was proposed, and the owner rejected it: Lobby23 must not hand-write sign-in protocol code.

## Options, in the order they were tried

1. **Better Auth 1.7.32.** Trial report: `research/better-auth-trial.md` (measured locally).
   - It works, and its size fits (the Worker limit is 64 MiB uncompressed, not 3 MiB as an earlier brief said).
   - It stores session tokens readable, with no setting to change that; build rules section 7 requires hashes. A wrapper that hashed them made "sign out that device" report success while the device stayed signed in.
   - 47 packages; passkey check about 7 ms against a 10 ms limit; 8 to 9 rows written per sign-in; stores network address and browser name by default; 39 request paths, one of which let a member store a `javascript:` address.
   - The honest case for it: widely used, bugs found and fixed in public.
2. **Our own code on Web Crypto** (emailed links, Google token check, passkey checker). 0 packages, about 10 KiB, 0.8 to 2.8 ms in the scratch version. **Rejected by the owner**: only our own review would stand behind protocol checks.
3. **`openid-client` 6.9.1** with a provider chosen by each site owner. Research: `research/provider-sign-in.md`.
   - MIT; 3 packages in total (`openid-client`, `oauth4webapi`, `jose`); 35 KiB minified; lists Cloudflare Workers as supported; certified as an OpenID relying party; no advisories in the OSV database; 26 million downloads a week (all measured or read from the packages).
   - In a scratch Worker against a mock provider it refused wrong state, nonce, PKCE value, issuer and audience, an expired token and a missing ID token (measured).
   - **Trap:** with default settings a damaged signature was accepted. With `enableNonRepudiationChecks` it was refused (measured).
   - One main author for all three packages: a single point of failure.
4. `@simplewebauthn/server` for our own passkey step: usable but 25 packages. Left out of 1.0 (0002).

## Decision

Option 3. All sign-in protocol checks are done by `openid-client`. We call it in two routes (0002) and write no check of our own except "is `email_verified` exactly true".

Rules for how we use it:

- `enableNonRepudiationChecks` is always on. A test sends a token with a damaged signature and expects a refusal; that test may never be removed or skipped.
- We always pass `pkceCodeVerifier`, `expectedState`, `expectedNonce` and `idTokenExpected: true`. A test for each proves a wrong value is refused.
- `allowInsecureRequests` only when the issuer's host is `localhost`; a test proves any other `http` issuer is refused.
- We do not call `jose` or `oauth4webapi` directly.
- The version is pinned exactly; Dependabot watches it; the owner's guide says security updates are the site owner's to install.

Sessions are not part of this: no fitting library exists (`research/provider-sign-in.md` section 5). A random token from the platform and its SHA-256 in a row is ordinary application code, specified in 0004 and reviewed by the security reviewer.

## Consequences

- One runtime dependency where there was none. Rule 8's one-line reason: reviewed and certified sign-in checks, so we write none.
- No emailed links, no passkey code, no Resend. `research/own-sign-in-probe.js` and `passkey-probe.js` stay in the repo as research only and are not starting points for anything.
- The local and test provider is `oauth2-mock-server` 9.5.0 (MIT, dev only, 3 packages). It needs Node 22.12 or later, so `package.json` must say so. Keep one mock running for a whole test run: restarting it changes its keys and sign-ins fail for a minute (measured).

## Revisit when

- `openid-client` gets an advisory that is slow to fix, or its author stops.
- The owner wants our own passkey step after all.
