# 0005 How live chat knows who someone is

Status: proposed for Gate 2. Date: 2026-12-28 (revised after the spec check).

## Context

Today anyone can open the chat connection (`/ws`). People are told apart by network address; there is no `Origin` check. From stage 2 every connection must belong to a signed-in member, and must stop when that member signs out, is suspended or deletes their account.

Browsers do not apply the same-origin rule to WebSockets, but they always send `Origin` on the handshake, and it can be the word `null` (`research/cloudflare-facts-2.md` section 7). A page cannot read the status code of a refused handshake, so a reason given that way never reaches our script.

## Options

1. **Cookie plus `Origin` check at the handshake.** Nothing secret in the address.
2. **A short-lived ticket in the address.** One more request per connection; addresses end up in logs.
3. **Token as the first chat message.** Needs a token page script can read, which 0004 forbids.

## Decision

Option 1.

**At the handshake**

1. `Origin` missing, `null`, or failing the rule in 0006: the Worker answers `403`. Our own pages never cause this, so no reason is needed. The object is not woken.
2. No session cookie: the Worker itself accepts the connection, sends `{ "type": "signedOut" }`, and closes with code 4001. The object is not woken.
3. Otherwise the object looks up the session hash. Unknown or lapsed: accept, send `signedOut`, close 4001.
4. Good session: accept, and attach only member ID, session ID, room with the time joined, recent send times, and the last three rooms left with join and leave times. Screen name and role are read from the member's row.

A suspended member has no session (suspension deletes them), so they see "signed out"; when they sign in again the provider callback shows the suspension notice (0002).

**Identity inside chat**

- The screen name is the one on the account. No guest names.
- Up to 3 connections per member. A member counts once towards a room's 23 places however many connections they have in it. A kick or lock-out applies to the member, so to all their connections.
- Room hosts, kicks and strikes are tied to the member. **Network addresses are not used or stored by our code at all from stage 2** (DATA.md says what Cloudflare itself may keep).
- Every action checks on the server who is asking and whether they may (0010).

**When things change mid-connection** (one object holds accounts and connections, so it acts at once)

| Event | What the object does |
| --- | --- |
| Sign out (one session) | Closes connections opened with that session, code 4001 |
| Sign out everywhere, account deleted | Closes all the member's connections, code 4001 |
| Suspended | Sends the reason and end date, closes all the member's connections with 4003, deletes their sessions |
| Session reaches 30 days | The daily clean-up deletes it and closes its connections, 4001 |
| Timed out for 24 hours (three kicks; stage 2) | Stays signed in and connected; every room and instant-message action is refused with the end time; account page and deletion still work. An owner can lift it |
| Role changed | Nothing to close; the next action reads the new role |
| Screen name changed | The room is told; lists refresh |

**The browser:** 4001 means show the sign-in screen; 4003 means show the notice; neither is retried. Any other close is retried after 2 seconds, doubling to at most 5 minutes, with some randomness; after a "resting" message (0011) every 15 minutes. One tab left open and failing all day makes about 290 requests, not today's 8,640.

**After the object sleeps:** attachments survive. On wake each connection is checked against the sessions table (one read each) and closed if its session has gone.

## Consequences

- A script on another site cannot open a member's chat: the cookie is not sent and the `Origin` check fails.
- A program that is not a browser can send any `Origin` but has no victim's cookie.
- Tests send `Origin` and `Cookie` headers from Node. Node 22's `WebSocket` sent both in the spec-checker's probe (measured, `reviews/phase-b-spec-check-2.md`). From stage 1 all existing tests connect through one helper (0009).
- The "recently left rooms" list lives on the connection, so the right to report a room after leaving it (0008) lasts only while that connection stays open. Closing the tab ends it. Stated as a limit; storing visits would cost a row per join.
- "5 connections per network address" goes in stage 2; "3 per member" replaces it.

## Revisit when

- More than one object is used (0001).
- Members need more than 3 connections.
