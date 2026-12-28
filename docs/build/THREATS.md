# Lobby23: likely attacks and planned defences

For each attack: what we do about it, which stage builds it, and how it is tested. Decision records are cited as 0001 to 0013. The security reviewer tests each stage against its rows, and the whole table in stage 7.

"Test" means an automated test unless it says "review" (the security reviewer tries it by hand) or "owner guide" (we can only advise).

Sign-in is our own code on Web Crypto (0003): sessions, emailed links, passkeys and the Google ID-token check. No library stands between us and a mistake, so every row in section 1 names the refusals that must be proven.

## 1. Getting into someone else's account

| # | Attack | Defence | Stage | How tested |
| --- | --- | --- | --- | --- |
| 1.1 | **Account takeover by guessing** | Nothing to guess: no passwords. Links and sessions are 32 random bytes, stored as hashes (0002, 0004). Sign-in tries are limited (0011) | 2 | Test: wrong, used, lapsed and altered tokens are refused; the database holds no token in readable form |
| 1.2 | **Emailed link read by someone else** (shared mailbox, forwarded mail, mail provider) | Link works once and for 15 minutes; the member can "sign out everywhere". Residual: whoever controls the mailbox controls the account. Members are told | 2 | Test: second use refused, also when five arrive at once; lapsed link refused. Stated in sign-up text |
| 1.3 | **Mail scanners opening links** before the member does | The link opens a static page with the token after `#`; nobody is signed in until a person presses Continue, which sends a POST (0002). No GET signs anyone in. Fetching the link does not even run the Worker | 2 | Test: a GET of the link address, and a GET of the sign-in route with the token, change nothing; the link still works afterwards |
| 1.4 | **Link built for the wrong site address** (attacker tricks the server into linking to another host) | Links are built from `address` in settings, never from request headers, once `address` is set (0006) | 2 | Test: a request with a false `Host` gets a link to the configured address |
| 1.5 | **Session theft** (stolen cookie) | Cookie is HttpOnly, Secure, SameSite=Strict, `__Host-` (0004); no script from other sites can run (0012); tokens never appear in addresses, replies or logs. A thief's use ends at "sign out everywhere", suspension or 30 idle days | 2 | Test: cookie flags; token absent from logs, addresses and JSON replies; sign out everywhere kills other sessions and their chat connections |
| 1.6 | **Session fixing** (attacker plants their own token in the victim's browser) | A fresh token on every sign-in; tokens are only accepted from the cookie; `__Host-` stops other hosts setting it | 2 | Test: token changes at sign-in; a token in the address or body is ignored |
| 1.7 | **Google sign-in mistakes** | Check signature against Google's keys, issuer, audience equal to our client ID, expiry, `nonce`, `state` tied to a short-lived cookie, PKCE; require `email_verified` true; match on Google's user ID first; code exchanged server-side with the client secret (0002) | 2 | Test against a fake Google: wrong audience, wrong issuer, expired, bad signature, unsigned token, missing or wrong `nonce`, wrong `state`, replayed code, `email_verified` false: each refused |
| 1.8 | **Google says an email is verified but the mailbox is someone else's** (Google vouches fully only for Gmail and Workspace addresses) | A Google sign-in may join an existing account by email only if that account has used Google before, or the address is a Gmail one; otherwise the member must first prove the email by link, or (Google-only sites) no account by that email exists yet | 2 | Test: Google sign-in for a non-Gmail address that already has a link-made account does not sign in to it |
| 1.9 | **Passkey origin problems** (a look-alike site relays a passkey; wrong site address) | Check exact origin and the hash of the full host; one-time server-side challenge, 5 minutes; user-present flag; ES256 signature; full host as the passkey's home, never the shared `workers.dev` parent (0002) | 2 | Test: wrong origin, wrong host hash, replayed challenge, lapsed challenge, altered signature, another member's credential: each refused |
| 1.10 | **Owner changes the site's address** and every passkey stops working | Email or Google sign-in still works; setup guide says to set the address before launch; the account page says "passkeys work only at this address" | 2, 7 | Owner guide; test that sign-in by link works with no usable passkey |
| 1.11 | **Account enumeration** (learning whether an email has an account) | Same reply and same timing for every email on sign-in and join pages (mail is sent after the reply); invite pages say nothing about emails; suspended status is shown only after the email is proven | 2 | Test: replies for known and unknown emails are identical byte for byte; review checks timing |
| 1.12 | **Becoming owner of a fresh site** before the real owner | The first owner is whoever proves the `OWNER_EMAIL` secret's address; there is no "first to arrive" rule (0002) | 2 | Test: no account can become owner without that email |
| 1.13 | **Test sign-in left on in a live site** | `test` mode is refused unless the host is `localhost`; test-only doors need both a variable and `localhost` (0006, 0009) | 2 | Test: with a non-local host, test mode and test doors answer "not found" |
| 1.14 | **A deleted account coming back** through a link asked for before deletion | Deletion removes waiting sign-in links for that email (0003) | 2 | Test: ask for a link, delete the account, use the link: refused |

## 2. Forged requests and reading other people's data

| # | Attack | Defence | Stage | How tested |
| --- | --- | --- | --- | --- |
| 2.1 | **Forged requests from other sites** | Changes need POST, JSON body and an `Origin` equal to the site's address; SameSite=Strict cookie (0004) | 2 (the check itself in 1) | Test: each changing route refuses a missing or foreign `Origin`, a GET, and a form-encoded body |
| 2.2 | **Cross-site WebSocket** (another site opens our chat as the visitor) | `Origin` must match at the handshake or `403` before the object wakes; the cookie is not sent cross-site (0005) | 1 (Origin), 2 (cookie) | Test: handshake with foreign or missing `Origin` refused; with no cookie refused |
| 2.3 | **Reading someone else's data** by changing an ID in a request | Every route and chat handler calls `can()` with the real session's member (0010); IDs in requests are never trusted for ownership; emails only to self and owner | 2 to 6 | Test per stage: for each action, a different member, a moderator where not allowed, and a signed-out visitor are refused |
| 2.4 | **Reading held instant messages** | No request or screen returns held lines. The only way out is a report, and only a participant can report a conversation (the server uses the reporter's own ID as one side); staff cannot ask for anyone's lines (0008) | 3 | Test: no route returns held lines for any role; a report naming a conversation the reporter is not in copies nothing. Review searches the code for any other reader of `held_lines` |
| 2.5 | **Using a report to peek at a room** you are not in | A room report needs the reporter to be in that room now; the reporter never sees the copied lines | 3 | Test |
| 2.6 | **Watching someone through the buddy list** | "Who can see me online" choice; blocking hides presence and stops messages | 4 | Test: a blocked or not-allowed member gets no presence events and cannot message |
| 2.7 | **Framing the site inside another page** to trick clicks | `frame-ancestors 'none'` (0012) | 1 | Test reads the header |

## 3. Abuse by members

| # | Attack | Defence | Stage | How tested |
| --- | --- | --- | --- | --- |
| 3.1 | **Invite abuse** (mass invites, selling invites, inviting back a banned friend) | Codes are random, hashed, good for 7 days and one use; 3 unused per member; the owner sets who may invite; "invited by" is kept so staff can see a pattern and revoke a member's unused invites; a suspended member's invites stop working | 2 (staff view in 3) | Test: over-limit refused; used, lapsed and revoked codes refused; suspending the maker kills unused invites |
| 3.2 | **Spam** in chat, messages, boards, profiles | Per-member limits on everything (0011); web addresses are not clickable (0012); new accounts need an invite by default; report, remove, suspend | 1 (chat, as today), 2, 3, 5, 6 | Test: each limit refuses the next action and writes nothing |
| 3.3 | **Harassment after a ban** (comes back under a new account) | Suspension blocks the email (scrambled copy kept even if the account is deleted) and ends sessions; the old screen name is held 30 days; new sign-ups from the suspended member's last network address are refused for 24 hours (scrambled address); invite-only by default, and staff see who invited the newcomer; victims can block | 3 (blocking in 4) | Test: suspended email cannot sign in or rejoin, before and after deleting the account; same-address sign-up refused inside 24 hours. Residual: a new email plus a new invite gets back in; the invite trail is the answer |
| 3.4 | **Deleting an account to destroy evidence** | Lines already copied into a report stay until the report lapses; the suspension record stays (DATA.md carve-outs). Residual: lines not yet reported go with the account | 3 | Test: delete a reported account; the report still shows the lines as "former member" |
| 3.5 | **False or mass reporting** | 10 reports a day per member; reporter is recorded; evidence is the server's copy, not the reporter's; staff decide. The old automatic kick after 3 reports stays but only locks someone out of one room for 15 minutes | 3 | Test: limits; evidence cannot be supplied by the reporter |
| 3.6 | **Pasted code in profiles and boards** (and names, rooms, chat, report notes) | Plain text only, added to the page as text; no HTML or markup is ever parsed; profile looks are picks from fixed lists stored as IDs; strict Content-Security-Policy with no inline script or style (0012) | 1 (headers, chat), 5, 6 | Test: a set of hostile strings (script tags, event attributes, `javascript:` addresses, style text, odd Unicode) is saved in every text field and shown in a real browser; no script runs and no element is created. A test fails if the front end uses `innerHTML` and its kin |
| 3.7 | **Posing as staff or another member** by screen name | Names unique without regard to case; look-alikes of staff words refused; staff badges come from the role, not the name; deleted and changed names held 30 days | 2 | Test |
| 3.8 | **Oversized or broken messages** to crash or slow the object | Size checked before parsing (2 KB chat, 16 KB requests); unknown message types ignored | 1 | Test: oversize and malformed input is dropped and the object keeps serving others |

## 4. People with power

| # | Attack | Defence | Stage | How tested |
| --- | --- | --- | --- | --- |
| 4.1 | **A rogue moderator** (reads private data, punishes unfairly, covers tracks, promotes themselves) | Moderators cannot see emails, cannot browse chat or messages, cannot handle reports about themselves, cannot suspend staff or for more than 7 days, cannot change roles (0010). Every action and every opening of evidence is logged in the same transaction; the log cannot be edited in the site; the owner can lift anything and remove the role at once | 3 | Test: each forbidden action refused for the moderator role; each allowed action leaves a log line; no route edits or deletes log lines; removal of the role takes effect on the next action |
| 4.2 | **A rogue owner** | Cannot be prevented: the owner runs the site and the Cloudflare account, and could read the database directly. What we do: store little and briefly (short chat hold, hashed tokens so sessions cannot be taken over from a database copy, no readable network addresses); never show held lines through the site; log owner actions too; tell members plainly in "What is stored" | 2, 3 | Review: a database copy contains no usable token; README and sign-up text say it |
| 4.3 | **A careless owner** (commits a secret, deploys test mode, sets chat to be held for ever, deletes themselves, changes the address, runs other Workers on the same account) | Secrets live only in Worker secrets and a git-ignored `.dev.vars`; the settings check refuses unknown keys, secret-shaped values, a hold over 24 hours and `test` mode off localhost (0006); the last owner cannot step down or delete their account (0010); the setup guide covers the address and shared limits; stage 1 gives the steps to turn on GitHub secret scanning and push protection | 1, 2, 3, 7 | Test: settings check cases; last-owner cases. Stage 7: full git history searched for secrets |
| 4.4 | **Lost owner** (the only owner loses their mailbox) | Whoever holds the Cloudflare account sets `OWNER_EMAIL` to a new address and signs in with it to be made owner | 2 | Test: changing the secret lets the new address claim the owner role |

## 5. Flooding the free plan until the site stops

Limits are from `research/cloudflare-limits.md`. Passing the daily row limits stops the object starting until midnight UTC (measured), so this is the most damaging attack on a free site.

| # | Attack | Defence | Stage | How tested |
| --- | --- | --- | --- | --- |
| 5.1 | **Row writes** (100,000 a day) by people not signed in | A refused request writes nothing; the only write a stranger can cause is a sent sign-in email, capped per email, per address and per day (0011) | 2 | Test: 1,000 bad sign-in, join and chat-handshake requests move the write counter by a small fixed number |
| 5.2 | **Row writes by members** | Per-member limits; held chat cannot pass about 35,000 rows a day whatever is said (0008); the site-wide meter stops optional writes at 80% and chat at 95%, keeping the rest for sign-in, reports, staff actions and deletion (0011) | 1 (meter), 3 (held lines); each stage registers its actions | Test: with the ceiling set low, actions are refused in the planned order and safety actions still work |
| 5.3 | **Requests** (100,000 a day to the Worker; the same to the object) | Pages are static files and cost nothing; foreign-origin and cookie-less requests are refused in the Worker without waking the object; chat is one long connection. **Residual: enough machines can still spend 100,000 requests, and nothing in our code can stop that on the free plan.** The owner guide lists Cloudflare's own protections an owner can turn on | 1, 2, 7 | Test: refused requests do not reach the object. Owner guide |
| 5.4 | **Chat messages as requests** (each incoming message may count) | 5 lines per 5 seconds per member, 3 connections per member; keep-alive pings answered by the platform's automatic reply so they do not wake the object | 1, 2 | Test: limits; a ping does not run our code |
| 5.5 | **Object awake time** (13,000 GB-seconds a day) | One object only, so even awake all day it uses 11,059 (0001); no timer longer than 5 seconds | 1 | Test: after 15 idle seconds locally the object has slept (catches a stray timer) |
| 5.6 | **Storage** (plan for 1 GB) | Length limits on every field; per-day post limits; held chat lapses; lapsed rows cleaned daily; staff notice at 80% | 3, 5 | Test: limits; clean-up removes lapsed rows |
| 5.7 | **Email quota** (Resend: 100 a day) and **email bombing** a victim | 3 links an hour and 5 a day per email; 5 an hour per network address; site cap with the last 20 kept for existing members; on invite-only sites an unknown email with no invite is sent nothing; passkeys and existing sessions keep working when email runs out. Residual: on an open site a spread-out attacker can use up the day's emails; the owner guide suggests invite-only or Google for open sites | 2 | Test: caps hold; the reserve is kept; nothing is sent to unknown emails on invite-only sites |
| 5.8 | **A slow upgrade or clean-up** that itself passes the limit | Steps and clean-ups that touch many rows work in slices under the budget (0007, 0011) | 2 onward | Review of each new step |
| 5.9 | **Logs filling** (0.5 GB a day) or leaking | Logs hold fixed words and counts only: no text, emails, tokens (0012) | 1 | Test greps for logging outside the one log module |

## 6. The supply chain and the repo

| # | Attack | Defence | Stage | How tested |
| --- | --- | --- | --- | --- |
| 6.1 | A bad or hijacked dependency | No runtime dependencies planned (sign-in is our own, 0003); dev tools only, each with a reason and licence check; lockfile; Dependabot; nothing from other sites loaded in the page | 1, every stage | Review of `package.json` changes each stage |
| 6.2 | A pull request from a stranger stealing secrets in CI | Workflow runs on `pull_request` with read-only permission and no secrets; actions pinned to commit IDs (0009) | 1 | Review of the workflow file |
| 6.3 | Private details in the public repo | `example.com` only; no secrets, account IDs or session links; history check before release | every stage, 7 | Stage 7 history search |
| 6.4 | A mistake in our own sign-in code that nobody outside reviews | A refusal test for every check; security reviewer reads `src/auth/` line by line in stages 2 and 7; fallback to a small passkey library if the same kind of mistake is found twice (0003) | 2, 7 | Review reports in `docs/build/evidence/` |

## What we do not defend against in 1.0

- A person who controls a member's mailbox or Google account.
- The site owner reading the database through Cloudflare.
- A request flood from many machines on a free plan site.
- A determined banned person with fresh emails and a willing inviter.
- Screenshots: anything shown to a member can be copied by that member.
- A false tick in "I am 18 or older": the box proves nothing, and the owner guide says so.
