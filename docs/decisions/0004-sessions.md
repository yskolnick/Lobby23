# 0004 Sessions

Status: proposed for Gate 2. Date: 2026-12-28 (revised after the owner's sign-in ruling and the spec check).

## Context

After the provider has proven who someone is (0002), the site must remember them in that browser. Build rules section 7 asks for HttpOnly, Secure, SameSite cookies and tokens that are random, expire and are stored only as hashes. Gate 1 set session life at 30 days. No library fits (0003), so this is ours to specify carefully. It uses two platform calls and nothing else: random bytes and SHA-256.

## Options

1. **A random token in a cookie, looked up in the database.** Can be ended at once. One row read per request.
2. **A signed or encrypted cookie that carries the member's details** (as `iron-session` does). Cannot be ended early without a table, which removes the point.
3. **Token in browser storage, sent by script.** Page scripts can read it.

## Decision

Option 1.

- **Token:** 32 bytes from the platform's `crypto.getRandomValues`. The database keeps only its SHA-256 (from `crypto.subtle.digest`). The hash is made before any database transaction starts, because hashing is asynchronous and a transaction's function must not be (`research/cloudflare-facts-2.md` section 2).
- **Cookie:** `__Host-lobby23`, with `HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000`. No `Domain`.
- **Life: 30 days from sign-in, fixed.** It is not extended by use, so a session costs one row written when made and none afterwards. After 30 days the member signs in again through the provider, usually one click.
- **Sign out** deletes that session's row. **Sign out everywhere** deletes all of the member's rows and closes all their chat connections (0005). Suspension and account deletion do the same.
- **A new token at every sign-in.** A token is only ever accepted from the cookie, never from an address or a request body, and never appears in a reply.
- At most 20 sign-ins per member per day, counted in a stored limit row like every other daily cap (0011), so signing out and in again cannot dodge it. The check comes before the write.
- **Forged requests from other sites:** every request that changes anything must be a POST with a JSON body and an `Origin` header that passes the rule in 0006. With SameSite=Strict this makes separate anti-forgery tokens unnecessary. **One exception:** `GET /auth/callback`, which is guarded instead by the sign-in cookie and matching `state` (0002). The "refuses a GET" test covers every other changing route and names this one.
- **Why Strict works:** every page is a static file; the cookie is only needed on requests the page's own script makes, which are same-site. Coming back from the provider still works because that page load needs no session cookie. Chrome sends a Strict `__Host-` cookie on a same-site WebSocket handshake (measured, `cloudflare-facts-2.md` section 7).
- **The sign-in cookie:** `__Host-lobby23-signin`, `HttpOnly; Secure; SameSite=Lax; Max-Age=600`, holds the library's `state`, `nonce` and PKCE value plus what the person is doing and their answers: screen name, 18+ tick, rules version, invite or setup code, and for deletion the posts choice and member ID (0002). Lax, because the return from the provider is a cross-site visit. It is cleared at the callback. It is not signed: nothing in it is trusted, and every answer is checked again at the callback.
- Nothing about the browser or network address is stored with a session.

## Consequences

- One row read per signed-in request and per chat connection: about 6,000 a day on the sample site, of 5 million.
- A stolen cookie works until the member signs out everywhere, is suspended, or 30 days pass. Deleting the account also needs the provider (0002); on providers that can be made to ask for a fresh sign-in that stops a thief, on Google it does not.
- Members see a count of their sessions and "sign out everywhere", not a list of devices.
- Signing out here does not sign the member out of the provider. The sign-out screen says so.

## Not confirmed

`__Host-` and `Secure` cookies on `http://localhost` were measured in Chrome only. Browser tests run in Chromium; Firefox and Safari on localhost are tried by hand in stage 2 and noted. A deployed site is always HTTPS.

## Revisit when

- Members ask to see and end single sessions.
- 30 fixed days proves annoying; a sliding life costs a row a day per member.
