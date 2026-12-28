# 0005 How live chat knows who someone is

Status: proposed for Gate 2. Date: 2026-12-28.

## Context

Today anyone can open the chat connection (`/ws`). People are told apart by network address; there is no `Origin` check (`docs/build/STATUS.md`, read from the code). From stage 2 every connection must belong to a signed-in member, and must stop when that member signs out, is suspended or deletes their account.

Browsers do not apply the same-origin rule to WebSockets. A page on another site can open a connection to ours, and the browser will attach our cookies unless SameSite stops it. So the server must check where the connection comes from.

## Options

1. **Cookie plus `Origin` check at the handshake.** The browser sends the session cookie by itself. Nothing secret in the address.
2. **A short-lived ticket in the address** (`/ws?ticket=…`), fetched first over HTTP. One more request per connection, and addresses end up in logs.
3. **Send the token as the first chat message.** Needs the token to be readable by page script, which 0004 forbids.

## Decision

Option 1.

**At the handshake**

1. The Worker refuses the upgrade unless the `Origin` header is exactly the site's address (0006). No header, or any other value: `403`, and the object is never woken.
2. No session cookie: `401`, object not woken.
3. The object looks up the session hash (0004). Unknown, lapsed or suspended: refused with a plain reason, no connection kept.
4. The object accepts the connection and attaches only: member ID, session ID, and which room the connection is in. Screen name and role are read from the member's row, which is the one true copy.

**Identity inside chat**

- A member's screen name is the one on their account. There are no guest names.
- A member may have up to 3 connections (tabs or devices). They are "online" while any is open.
- Room hosts, kicks and strikes are tied to the member, not the network address. Network addresses are no longer stored in readable form (DATA.md).
- Every action checks, on the server, who is asking and whether they may (0010). The attached data is never trusted for rights.

**When things change mid-connection**

The same object holds both the accounts and the open connections, so it can act at once:

| Event | What the object does |
| --- | --- |
| Sign out (one session) | Closes connections opened with that session, code 4001 |
| Sign out everywhere, account deleted | Closes all the member's connections, code 4001 |
| Suspended | Sends one message with the reason and end date, closes all the member's connections with code 4003, deletes their sessions |
| Session lapses | The daily clean-up deletes it and closes any connection still using it, code 4001 |
| Role changed | Nothing to close; the next action reads the new role |
| Screen name changed | The room is told; lists refresh |

The browser treats 4001 as "go to the sign-in screen" and 4003 as "show the suspension notice", and does not retry either.

**After the object sleeps:** attachments survive, so connections are rebuilt as today. Each is checked against the sessions table on wake; any whose session has gone is closed.

## Consequences

- A script on another site cannot open a member's chat: the cookie is not sent (SameSite=Strict) and the `Origin` check fails. Either alone would do; we keep both.
- A program that is not a browser can send any `Origin`, but has no victim's cookie. It is just an ordinary member, held by the usual limits.
- Tests open connections from Node with `Origin` and `Cookie` headers (possible in Node 22, measured in `research/testing.md`).
- The existing rule "5 connections per network address" goes; "3 per member" replaces it.

## Revisit when

- A design with more than one object arrives (0001); then the "act at once" table needs calls between objects.
- Members need more than 3 connections.
