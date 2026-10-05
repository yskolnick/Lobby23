# How Jschmooze works

Five files do all the work. Nothing else is required.

```
public/index.html   the page
public/style.css    the Windows-95-ish look
public/app.js       browser side: draws rooms, sends/receives messages over a WebSocket
src/worker.js       server side: one Cloudflare Worker + one Durable Object ("ChatHub")
src/badwords.js     the swear-word list and masking function
test/worker.test.js automated checks that start the real server locally and talk to it
wrangler.jsonc      Cloudflare settings (name, bindings)
```

## The shape of it

```
 browser ──HTTP──▶ Worker ──▶ static files (public/)
 browser ──WS /ws─▶ Worker ──▶ ChatHub Durable Object (exactly one, named "main")
```

- The **Worker** is a tiny router: `/ws` goes to the chat hub, everything else
  is a static file.
- The **ChatHub** is a single object that holds every room and every open
  connection. Cloudflare guarantees there's only one of it, running in one
  place, so "who's in which room" is never out of sync. One object is plenty
  for thousands of simultaneous people; this is a chat, not a video service.
- The **browser** keeps one WebSocket open and sends small JSON messages like
  `{"type":"join","roomId":"music"}`. Replies with the same `id` are "acks".

## Protocol (browser ⇄ server)

Browser sends `{ id, type, ...fields }`, server answers `{ type: "ack", id, ok, ... }`.

| type | fields | what happens |
| --- | --- | --- |
| `join` | `roomId` | join a room (leaves the current one) |
| `joinRandom` | | join a random open room |
| `leave` | | leave the current room |
| `createRoom` | `name`, `topic` | make a room and join it; you become its host |
| `setName` | `name` | change screen name |
| `message` | `text` | say something in the room |
| `im` | `to`, `text` | private message to anyone online |
| `report` | `name` | report someone in your room |
| `kick` | `name` | hosts only: kick someone from your room |

Server pushes without being asked: `welcome` (your name), `rooms` (the room
list, sent to everyone whenever it changes), `roster` (who's in your room),
`system` ("X has entered the room"), `message`, `im`, `kicked`, `banned`, `error`.

## Why Durable Objects, and why hibernation

A normal server for this would need to stay running 24/7, which costs money.
Durable Objects with the **WebSocket Hibernation API** let the object go to
sleep between messages while the connections stay open. When a message
arrives, Cloudflare wakes it up, hands it the socket, and it carries on.
That's why an idle day is effectively free.

The catch: anything only in memory is lost during a nap. So:

- Per-connection state (screen name, which room, recent message times) is
  stored *on the socket* with `serializeAttachment`, and rebuilt on wake-up.
- User-made rooms and the moderation ledger (kicks, strikes, bans, pending
  reports) are in the object's built-in storage — a few KB.
- Messages are **never** stored. That's a product decision, not a limitation.

## Where the people-limits live

Everything tunable is a constant at the top of `src/worker.js`. The swear list
is `src/badwords.js`. The nine official rooms are `OFFICIAL_ROOMS`.

## Testing

`npm test` starts the real Worker locally (`wrangler dev`), opens real
WebSockets to it, and checks joins, chat, room lifecycle, rate limits, names,
the swear filter, IMs, report-to-kick, host kicks, bans and the connection
cap. In tests each fake person gets its own pretend IP via `?ip=`; that's
only honoured when the dev flag `TRUST_TEST_IP` is set, never in production.
