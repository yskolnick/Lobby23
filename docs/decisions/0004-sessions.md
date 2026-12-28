# 0004 Sessions

Status: proposed for Gate 2. Date: 2026-12-28.

## Context

After a member proves who they are (0002), the site must remember them in that browser. Build rules section 7 asks for HttpOnly, Secure, SameSite cookies and tokens that are random, expire and are stored only as hashes. Gate 1 set session life at 30 days. Row writes are scarce (0001).

## Options

1. **A random token in a cookie, looked up in the database.** Can be ended at once. One row read per request.
2. **A signed token that carries the member's details** (no lookup). Saves a row read, but cannot be ended early without a lookup list, which removes the saving. Rows read are plentiful (5 million a day), so nothing is gained.
3. **Token kept in browser storage and sent by script.** Page scripts can read it, so one script flaw leaks sessions.

## Decision

Option 1.

- **Token:** 32 random bytes. The database keeps only its SHA-256 hash. A fast hash is right here because the token is random, not chosen by a person.
- **Cookie:** name `__Host-lobby23`, with `HttpOnly; Secure; SameSite=Strict; Path=/`. No `Domain`.
- **Life:** 30 days after last use. "Last use" is saved at most once per calendar day per session, so a busy member costs one row write a day, not one per request.
- **Sign out:** deletes that session row. **Sign out everywhere:** deletes all of the member's rows and closes all their chat connections (0005).
- Sessions are also deleted on account deletion and on suspension.
- **New token on every sign-in.** A token is never reused or accepted from the address bar.
- **Forged requests from other sites:** every request that changes anything must be a POST with a JSON body and an `Origin` header equal to the site's own address. Anything else is refused before it reaches the database. With SameSite=Strict this makes separate anti-forgery tokens unnecessary.
- **Why Strict works here:** every page is a static file. The cookie is only needed on requests the page's own script makes, and those are same-site. Arriving from an emailed link or from Google still works, because the first page load needs no cookie.
- **Google sign-in** uses one extra cookie for ten minutes (`__Host-lobby23-g`, HttpOnly, Secure, SameSite=Lax) holding the `state`, `nonce` and PKCE value. Lax is needed because the return from Google is a cross-site visit.
- Nothing about the browser or network address is stored with a session.

## Consequences

- One row read per signed-in request and per chat connection. The sample site reads about 6,000 rows a day this way, of 5 million.
- A stolen cookie works until the member signs out everywhere or it lapses. THREATS.md covers this.
- Members cannot see a list of their sessions in 1.0, only a count and "sign out everywhere". A list would need stored browser details.

## Not confirmed

`__Host-` cookies on `http://localhost` were measured working in Chromium only (`research/testing.md`). Stage 2 browser tests run in Chromium; Firefox and Safari on localhost are checked by hand in stage 2 and noted. On a deployed site (always HTTPS) this question does not arise.

## Revisit when

- Members ask to see and end single sessions.
- Row reads ever become the tight limit.
