# Which sign-in methods fit the Workers Free plan?

Checked 2026-12-28. Labels:

- **measured**: run for this note, on one machine, against local `wrangler dev`.
- **inferred**: read in the linked source, or reasoned from it. Not tested here.

## Answer

Use **passkeys**, verified with Web Crypto and no library, plus **one-time recovery codes**.
Do not use passwords on the Free plan. Leave emailed links as an optional extra for operators
who have their own domain and an outside mail provider.

| | Emailed link | Passkey | Password |
| --- | --- | --- | --- |
| Server crypto | Random token, SHA-256 | Random challenge, SHA-256, one ECDSA P-256 verify | Slow, salted hash on each sign-in |
| Crypto time, local | 0.003 ms | 0.09 ms | 94–341 ms at OWASP settings |
| Fits 10 ms CPU | Yes | Yes | No |
| Storage | Email, token hash, expiry | Credential ID, public key, counter, flags; short-lived challenge | Salt, hash, parameters |
| Outside service | Mail provider and own domain | None | None (email if resets are wanted) |
| Works on `*.workers.dev` alone | No, not for the public | Yes | CPU limit rules it out |
| Personal data held | Email address | None required | None required |
| Recovery | Access to the mailbox | Synced passkey, second passkey, recovery code | Needs email or an admin |

All three also need rate limiting and a session: a random token in an `HttpOnly; Secure; SameSite`
cookie, with only its SHA-256 stored. (inferred)

## The CPU limit

- Workers Free allows **10 ms CPU per HTTP request**. Waiting on network or storage does not count.
  (inferred, [Workers limits](https://developers.cloudflare.com/workers/platform/limits/#cpu-time))
- It is not a hard cut at 10 ms. Isolates have "some built-in flexibility" for a Worker that
  "infrequently runs over"; one that does so consistently is terminated with Error 1102. A slow hash may
  therefore pass a quick test and fail under use. (inferred, same page)
- **Unclear: the limit inside a Durable Object on Free.** The Durable Objects page lists 30 seconds CPU per
  request with no Free/Paid split, but also says objects have "the same per invocation CPU limits as any
  Workers do" and links to the plan table (10 ms on Free). If 30 seconds does apply on Free, hashing inside
  the object could work. Do not rely on it without a deployed test.
  (inferred, [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits/))
- Hashing in the object would also hold up its single thread, delaying chat for everyone. (inferred)

## Timings

Setup: wrangler 4.147.0, workerd 1.20261001.1, Intel Xeon 2.10 GHz, 4 cores. "CPU" is process CPU time of
workerd from `/proc`, less a no-op request. Slow hashes: 20 requests each, one hash per request. Fast
operations: 20 requests, each looping 500 times (2,000 for SHA-256).

| Operation (all **measured**) | Wall, median ms | CPU, ms |
| --- | --- | --- |
| PBKDF2-SHA256, 100,000 iterations | 17.3 | 17.1 |
| PBKDF2-SHA256, 210,000 | 34.3 | 35.1 |
| PBKDF2-SHA256, 600,000 (OWASP) | 94.2 | 96.1 |
| scrypt N=2^14 r=8 p=1 (below OWASP) | 41.4 | 41.6 |
| scrypt N=2^14 r=8 p=5 (OWASP) | 187.8 | 188.6 |
| scrypt N=2^15 r=8 p=3 (OWASP) | 245.5 | 245.1 |
| scrypt N=2^17 r=8 p=1 (OWASP) | 340.7 | 344.1 |
| ECDSA P-256: import key and verify | 0.085 | 0.085 |
| Same, plus JSON parse and SHA-256 of client data | 0.092 | 0.094 |
| Ed25519: import key and verify | 0.062 | 0.066 |
| SHA-256 of 32 bytes | 0.0025 | 0.0028 |

A complete passkey sign-in request (JSON body, all checks, DER conversion, verify) used 0.12–0.32 ms more
CPU than a no-op request, over three runs of 500. (**measured**) It excludes storage and session creation.

**Local `wrangler dev` does not enforce the production CPU limit**: the 344 ms scrypt request succeeded.
(**measured**) These figures are therefore estimates of production CPU time; Cloudflare's hardware and load
differ. Production would have to be about 10 times faster than this machine to fit 600,000 PBKDF2
iterations in 10 ms. (inferred)

To measure for real, someone must deploy a test Worker to a Free account, send repeated requests, and read
`CPU time` and `Exceeded CPU limit` in Workers Logs. In-Worker timers will not do it: once deployed they
advance only after I/O. ([Performance docs](https://developers.cloudflare.com/workers/runtime-apis/performance/))
A deploy was not allowed for this task.

## Passwords

OWASP minimums, any one of ([cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)) (inferred):

- Argon2id: 19 MiB, 2 iterations, parallelism 1. This is the first choice.
- scrypt, r=8: N=2^17 p=1, 2^16 p=2, 2^15 p=3, 2^14 p=5, or 2^13 p=10.
- PBKDF2-HMAC-SHA256: 600,000 iterations. The older 210,000 figure is no longer the SHA-256 or SHA-512 minimum.

What the runtime offers:

- **PBKDF2 is capped at 100,000 iterations** by default in workerd source, whose own comment calls that far
  below the recommended minimum. (inferred,
  [limit-enforcer.h](https://github.com/cloudflare/workerd/blob/main/src/workerd/io/limit-enforcer.h))
- The cap does not show up locally: 100,001 via Web Crypto and 600,000 via both APIs succeeded.
  (**measured**) Code can thus work in dev and fail when deployed. Production's exact setting was not tested.
- `node:crypto` `scrypt` works. (**measured** with `nodejs_compat`) Node compatibility is on by default from
  compatibility date 2026-08-04, and the repo uses 2026-10-01.
  (inferred, [node:crypto docs](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/))
- workerd source also caps scrypt at N·r·p ≤ 2^20. OWASP's settings fit; CPU is the obstacle. N=2^17 also
  needs 128 MiB, the whole isolate memory allowance. (inferred)
- `argon2Sync` is missing: importing it stops the Worker starting. (**measured**) The docs also list `argon2`
  as unsupported. A WASM build would add a dependency and still be slow by design. (inferred)

Even PBKDF2 at the 100,000 cap, one sixth of OWASP's figure, took 17 ms here. So passwords
fail on both strength and CPU.

## Emailed link

- Server work is trivial: generate 32 random bytes, store their SHA-256 with a short expiry, email the
  token, then delete the row on use. A fast hash is fine because the token is random, not guessable. (inferred)
- **Cloudflare's own Email Sending does not solve this on Free.** Free accounts can send only to verified
  destination addresses in the account; other recipients need Workers Paid. Sending from a `workers.dev`
  subdomain reaches only verified addresses on any plan. (inferred,
  [pricing](https://developers.cloudflare.com/email-service/platform/pricing/),
  [limits](https://developers.cloudflare.com/email-service/platform/limits/))
- An outside provider is needed. Example: Resend's free tier is 3,000 emails a month and 100 a day, and
  requires a domain you own. (inferred, [pricing](https://resend.com/pricing),
  [domains](https://resend.com/docs/dashboard/domains/introduction))
- Costs: an API secret, DNS setup, a daily cap an attacker can burn through, spam-folder failures, and a
  store of email addresses for a site that is currently anonymous. (inferred)
- Mail scanners may open links. The link should show a page with a button that POSTs the token, not sign in
  on GET. (inferred)

## Passkeys

### What the server does

- Web Crypto in Workers supports ECDSA on P-256, P-384 and P-521, and Ed25519. (inferred,
  [Web Crypto docs](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/); P-256 and Ed25519
  **measured**)
- Register: store the credential ID, public key, signature counter, transports and backup flags. Sign in:
  check the challenge, origin, RP ID hash and flags, then verify the signature.
  (inferred, [WebAuthn §7](https://www.w3.org/TR/webauthn-3/#sctn-rp-operations))
- Challenges should be at least 16 random bytes, held on the server, and used once. (inferred, same spec)

### No library is needed

**Measured**: a small Worker with no dependencies verified a real registration and sign-in from Chromium 159
with a virtual authenticator on `http://localhost:8801`. It rejected a tampered signature, a wrong challenge
and a wrong origin.

- With `attestation: "none"`, the server need not parse CBOR or COSE. The browser provides
  `getAuthenticatorData()` and `getPublicKey()`, the latter as SPKI, which Web Crypto imports directly.
  The spec offers these for sites that do not use attestation.
  (inferred, [§5.2.1.1](https://www.w3.org/TR/webauthn-3/#sctn-public-key-easy))
- Read flags, counter and credential ID from fixed offsets in the authenticator data.
- Assertion signatures are ASN.1 DER; Web Crypto wants raw `r‖s`. This takes a short strict converter.
- Offer ES256 (`alg: -7`) only at first. `getPublicKey()` can return null for algorithms the browser does not
  understand. ES256-only may exclude some authenticators that support only RS256. (inferred)

The risk is ours: hand-written security code needs negative tests for every check. The test Worker
does not cover one-time challenges, counters or sessions.

### Libraries, if preferred

Sizes are **measured** esbuild bundles, minified; the licence was read from each package.

| Package | Licence | Bundle / gzip | Dependencies | Workers |
| --- | --- | --- | --- | --- |
| `@simplewebauthn/server` 14.2.1 | MIT | 322 KB / 91 KB | 10 direct | Bundles; not run here |
| `@passwordless-id/webauthn` 2.5.0 | MIT | 34 KB / 15 KB | none | README lists Cloudflare Workers; not run here |
| `@oslojs/webauthn` 1.0.0 (parsing), with `@oslojs/crypto` ECDSA | MIT | 56 KB / 16 KB | 5 direct | Bundles; not run here |

If the team does not want to own the verifier, `@passwordless-id/webauthn` best fits the few-dependencies rule.

### Lost devices

- The spec defines no key backup. Losing an authenticator can lock out a user with only one credential, and
  sites should encourage registering several.
  (inferred, [§13.4.6](https://www.w3.org/TR/webauthn-3/#sctn-credential-loss-key-mobility))
- Many passkeys sync through a platform or password manager. Backup flags show which can and do.
  They do not guarantee the user can recover them. (inferred)
- Plan without email: (1) at sign-up, show several random one-time recovery codes of at least 128 bits and
  store only their SHA-256; (2) prompt for a second passkey, more firmly when the first is not backed up;
  (3) using a code opens a session that can add a new passkey, and spends the code.
- Someone who loses every passkey and every code loses the account. Say so at sign-up. An admin reset is
  possible but invites impersonation.

### Localhost and `workers.dev`

- `http://localhost` works, with RP ID `localhost`. `http://127.0.0.1` failed with `SecurityError`.
  (**measured** in Chromium only) Wrangler users must open the `localhost` URL.
- `workers.dev` is on the [Public Suffix List](https://publicsuffix.org/list/public_suffix_list.dat), so it
  cannot be an RP ID, and other accounts' sites cannot use ours. **Measured** in Chromium from a simulated
  `https://lobby23.acct.workers.dev` page: the full host was accepted, `acct.workers.dev` was accepted,
  `workers.dev` was refused.
- Use the **full host** as RP ID. `acct.workers.dev` would share passkeys with every Worker on the account.
- Passkeys are tied to the RP ID. Moving from `workers.dev` to a custom domain orphans them unless
  users add new ones or browsers honour Related Origin Requests. **Choose the final hostname before launch**,
  and keep RP ID and origin in config. Preview URLs are separate hosts and need their own passkeys. (inferred)

## Still uncertain

1. Production CPU time, and how much overrun Free tolerates.
2. Whether a Durable Object on Free gets 10 ms or 30 seconds of CPU.
3. Whether production enforces the PBKDF2 and scrypt caps exactly as in the public source.
4. Behaviour on Safari, Firefox and physical authenticators; only Chromium with a virtual one was tested.
5. Whether Lobby23's audience will accept passkeys. This is a user question that these tests cannot answer.
