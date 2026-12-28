# Better Auth trial

Run on 2026-12-28 with better-auth 1.7.32, @better-auth/passkey 1.7.32, wrangler 4.147.0, Node 22.24 and
Chromium 159, on a 4-core Linux machine. The trial code was throwaway and is not in this repo.

- **measured**: run or counted for this note.
- **inferred**: read in the library's source, its docs or an advisory, or reasoned from those.

## Verdict

**Do not use it for Lobby23. Write our own on Web Crypto.**

It works, and its size and row writes fit the free plan. The reasons against it are:

1. It stores session tokens in plain text and has no setting to change that. Our rules require hashes only.
   The adapter wrapper we tried did hash them, but made "sign out that device" report success while the
   device stayed signed in.
2. It adds 47 packages for a job that took 96 dense lines in a scratch version (no Google sign-in, no limits).
3. Its processor cost is about 2 to 4 times that of our scratch code. A passkey sign-in used about 7 ms
   locally, against a 10 ms limit.
4. We would still write and own the storage driver, limits per email address, invite checks and the
   "press to sign in" page.

The best argument for it is that many people use and review it, while our code would have only our own review.
It also has Google sign-in built in. If the owner prefers it, see "Conditions if we use it anyway".

## Numbers side by side

"Own code" is a scratch Worker with the same emailed-link, session, passkey, sign-out and delete endpoints. It
has no Google sign-in, rate limits, invites or tests, so the real version will be larger.

| All **measured** | Better Auth | Own scratch code |
| --- | --- | --- |
| Packages added | 47 | 0 |
| Bundle, not minified (gzip) | 2,575 KiB (473 KiB) | 10 KiB (3.4 KiB) |
| Bundle, minified (gzip) | 1,170 KiB (327 KiB) | not taken |
| Same, without the passkey plugin | 817 KiB (228 KiB) | not taken |
| Startup work, 3 runs | 99 to 112 ms | 0 to 18 ms |
| Rows written: request a link | 3 | 1 |
| Rows written: open link, new member | 8 | 5 |
| Rows written: open link, returning member | 5 | 3 |
| Rows written: session check / 30-day refresh | 0 / 1 | 0 / not taken |
| Rows written: passkey options + verify | 3 + 6 | 1 + 4 |
| Rows written: add a passkey, options + verify | 3 + 5 | 1 + 3 |

For scale, today's Lobby23 Worker bundles to 19 KiB (5.4 KiB gzip). (**measured**)

**Correction to the brief:** there is no 3 MiB compressed limit now. Cloudflare's
[limits page](https://developers.cloudflare.com/workers/platform/limits/) gives 64 MiB uncompressed and no compressed
limit, on Free and Paid, which matches `cloudflare-limits.md`. It also gives 1 second for startup. Size does not rule
Better Auth out.

## Processor time

Method: processor time of the local `workerd` processes from `/proc`, less a no-op request (about 5 ms, mostly
`wrangler dev` itself). Median of 5 rounds of 200 requests, after a warm-up round. Two Better Auth runs are shown.

| Net ms per request, all **measured** | Better Auth, run 1 / run 2 | Own scratch code |
| --- | --- | --- |
| Session check | 2.2 / 2.4 | 1.2 |
| Request a link | 3.1 / 3.2 | 1.6 |
| Open link, returning member | 5.3 / 5.7 | 1.8 |
| Open link, new member | 5.6 / 5.6 | 1.5 |
| Passkey options | 3.6 / 2.9 | 0.8 |
| Passkey verify | 7.1 / 7.6 | 2.8 |

- These are noisy: rounds varied by 1 to 4 ms. Trust the ratio more than the exact figure.
- **Local `wrangler dev` does not enforce the production limit.** Real cost needs the stage 2 test deploy.
  Whether an object on Free gets 10 ms or 30 s is also unresolved (`cloudflare-limits.md`). (inferred)
- Waking matters because our object sleeps when idle. Restarting the object and checking a session used about
  8 ms more with Better Auth than with own code. (**measured**, 60 restarts per round, median of 3 rounds)
- On its first request after each start, Better Auth also inspects the database schema: 136 rows read. (**measured**)
- No slow password hash runs on these paths. scrypt is in the bundle but is only called for passwords, which were
  switched off. (inferred from source; the timings are far below scrypt's 41 ms minimum in `sign-in.md`)

## Storage

- It runs inside the Durable Object on `ctx.storage.sql`, with no D1. (**measured**)
- There is no built-in support: it recognises D1, node:sqlite, bun and better-sqlite3. (inferred) We wrote a
  28-line Kysely driver, which includes trial counters. (**measured**)
- The driver has no transactions, since the object's SQL API does not accept `BEGIN`. Multi-step writes such as
  "create user, then link Google account" are therefore not atomic as configured. (inferred)
- Its migration tool created the tables from inside the object. (**measured**) Tables and columns:
  - `user`: id, name, email, emailVerified, image, createdAt, updatedAt
  - `session`: id, expiresAt, token, createdAt, updatedAt, ipAddress, userAgent, userId
  - `account`: id, accountId, providerId, userId, accessToken, refreshToken, idToken, accessTokenExpiresAt,
    refreshTokenExpiresAt, scope, password, createdAt, updatedAt
  - `verification`: id, identifier, value, expiresAt, createdAt, updatedAt
  - `passkey`: id, name, publicKey, userId, credentialID, counter, deviceType, backedUp, transports, createdAt, aaguid
  - `rateLimit` (database limits only): id, key, count, lastRequest
- By default `session` keeps the member's network address and browser name, which DATA.md would have to list.
  (**measured**)

## Security fit

| Check | Result |
| --- | --- |
| Cookie, https origin | `__Secure-better-auth.session_token=…; Max-Age=2592000; Path=/; HttpOnly; Secure; SameSite=Lax` (**measured**) |
| Cookie, http localhost | Same, without the `__Secure-` prefix and `Secure` (**measured**) |
| Session token at rest | **Plain text** (**measured**); no option found to hash it (inferred) |
| Does a stolen database row sign someone in? | Not by itself. The cookie also needs a signature made with the site secret; the bare token and a bad signature were both refused (**measured**) |
| Tokens visible to page scripts | Yes: `get-session` and `list-sessions` return them in JSON (**measured**). They lack the signature (inferred) |
| Emailed-link token at rest | Plain by default (inferred); hashed with `storeToken: "hashed"` (**measured**) |
| Link used twice, or 5 times at once | One session issued (**measured**) |
| Reveals whether an email has an account? | Same reply and row writes for new and existing addresses, and the request does not look the member up (**measured**) |
| Request from another site; redirect to another site | Both refused with 403 (**measured**) |
| Passkey replayed or tampered with | Both refused (**measured**) |
| Sign out everywhere (`revoke-sessions`) | Works (**measured**) |
| Delete account | Removes user, sessions and passkeys. An unused emailed link keeps the email address, and opening it creates the account again (**measured**) |
| Extra endpoints | 39 paths with our three features, including password and profile ones. A signed-in member could set `image` to `javascript:alert(1)` through `update-user` (**measured**). `disabledPaths` can close them (inferred) |

### Hashing session tokens

A 23-line wrapper around the database adapter stored only SHA-256. Sign-in, session check, sign-out, sign out everywhere
and deletion still worked. But `revoke-session` (using a token from `list-sessions`) and `revoke-other-sessions` both
answered `{"status":true}` while the other device stayed signed in. Without the wrapper both work. (**measured**)
The library assumes the stored token equals the cookie token, so later versions could break the wrapper again. (inferred)

### Rate limits

- Built in: 5 link requests a minute per network address and path; the sixth got 429. (**measured**)
- Counts live in memory by default, or in the database. Memory counts vanish when the isolate is evicted. (inferred; our
  forced object restart kept the isolate, so the counts survived)
- Database counts write 1 row on nearly every auth request, session checks included, and 3 on the first. (**measured**)
- There is no limit per email address, so someone using many addresses could flood one inbox. We would add that. (inferred)
- Behind Cloudflare it must be told to read `cf-connecting-ip`. (inferred, their Cloudflare guide)

### Published advisories

The OSV database lists 27 for `better-auth` and 1 for the passkey plugin. None affects the tested version according to
`npm audit`. (**measured**) Many concern plugins we would not use, but these two matter:

- [GHSA-965c-763c-88jm](https://osv.dev/vulnerability/GHSA-965c-763c-88jm), critical, published 2026-10-27, fixed in 1.7.7:
  a social sign-in state value could be used as an emailed link to sign in as someone else. It needs emailed links, a
  social provider and database state, which is **our planned setup**. Plain link tokens were affected; hashed ones only
  with another setting. (inferred)
- [GHSA-4vcf-q4xf-f48m](https://osv.dev/vulnerability/GHSA-4vcf-q4xf-f48m): one member could delete another's passkey. (inferred)

This cuts both ways: people are finding and fixing its bugs, and nobody outside would be checking ours. But every site
owner running a copy would have to update promptly.

## Browser side

- No build step or client library is needed. Plain `fetch()` with `PublicKeyCredential.parseCreationOptionsFromJSON`,
  `parseRequestOptionsFromJSON` and `toJSON()` did everything in Chromium with a virtual authenticator. (**measured**)
- Safari, Firefox and real devices were not tested. Older browsers may lack those helpers. (inferred)
- Adding a passkey or deleting an account needs a session less than a day old, by default. (inferred)
- The emailed link signs in on GET, so a mail scanner that opens links could use it up. We would email a link to our own
  page with a button. (inferred)

## Dependencies and flags

- 2 direct packages, 47 added, 31 MB on disk; `npm ls --all` prints 161 lines. (**measured**)
- Both direct packages are MIT. The tree is MIT apart from BSD-3-Clause (asn1js), Apache-2.0 (reflect-metadata) and
  0BSD (tslib). Nothing non-permissive. (**measured**)
- It needs Node compatibility: with a date of 2026-07-01 and no flag it failed on `node:crypto`. Our date, 2026-10-01,
  has it on by default, so no flag is needed. (**measured**)
- Usage reporting is off by default, according to its docs. (inferred)

## Sign in with Google

Configuration only. With dummy credentials it returned a Google address with state and PKCE. (**measured**) No real Google
sign-in was completed, so the callback, account creation and linking are **untested**. Our own version still has to be
written; we guess about 100 lines. (inferred)

## Integration cost

- The first emailed link came about 2 minutes after setup began, and the first full sign-in in the next script. This was
  an agent that had already read the source; expect longer for a person. (**measured**)
- Nothing failed on the way to that first sign-in. The trouble came afterwards, in hashing sessions.

## Conditions if we use it anyway

1. The owner accepts plain session tokens in the database, protected by the cookie signature; or we keep the wrapper,
   disable `revoke-session` and `revoke-other-sessions`, and offer only "sign out everywhere".
2. Set `storeToken: "hashed"`, close unused paths, and add limits per email address and invite checks.
3. Delete pending links when an account is deleted.
4. Pin the version, and tell site owners that security updates are theirs to install.
5. Passkey verify and first-request-after-sleep stay under the limit in the stage 2 test deploy.

## If we write our own

The scratch version did emailed links, hashed sessions, passkeys, sign out everywhere and deletion, and refused a replayed
and a tampered passkey in Chromium. (**measured**) Still to write: Google sign-in, limits, invites, the confirm page,
clean-up of expired rows, and a refusal test for every check. 300 to 500 lines looks realistic. (inferred) Have
`security-reviewer` attack it before release.

## Not done

- No deploy, so no production processor time.
- No real Google sign-in, no real email.
- No Safari, Firefox or physical authenticator.
- No load test, no upgrade test between Better Auth versions, and no trial of the 1.8 beta.
