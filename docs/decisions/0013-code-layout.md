# 0013 What runs where, and how the code is split

Status: proposed for Gate 2. Date: 2026-12-28 (revised after the owner's sign-in ruling and the spec check).

## Context

All server code is one 470-line file, `src/worker.js`, and all browser code is one file, `public/app.js`. Up to four builders work at once, each in its own worktree, one owner per file. There is no build step for the front end (rule 8); the Worker is already bundled by wrangler. We design for 10 ms of processor time everywhere (`research/cloudflare-facts-2.md` section 6). The object handles one thing at a time.

## Options

1. Keep single files, take turns. Removes side-by-side work.
2. **Split by feature folder, with a few small joining files only the lead edits.** Chosen.
3. A framework or router library. A dependency for a few dozen routes.

## Decision

**What runs where**

- **Worker** (`src/worker.js` and `src/http/`): routes; checks `Origin`, method, body size and cookie presence; runs the two sign-in routes with `openid-client` (0002), so the object never waits on a provider; sets its own safety headers on every reply (the `_headers` file covers static files only). It keeps nothing between requests except the provider's public details and keys, which the library holds in memory.
- **Object** (`ChatHub`): everything that reads or writes stored data, every rights check, all live connections.
- **Static files** are served without running the Worker. A `favicon.ico` is included so that request does not fall through to it.
- **10 ms everywhere.** No handler loops over an unbounded number of rows or lines; big work is sliced by the job runner (0011). No hashing loops: our only hash is one SHA-256 of 32 bytes.

**Server layout**

```
src/worker.js            routes only                                    lead joins
src/hub.js               the ChatHub class: start-up, wiring, events     lead joins
src/*/index.js           each folder's list of handlers and routes       lead joins
src/settings.js          load and check site.json
src/http/                origin rule, cookies, replies, headers          (Worker side)
src/signin/              start.js, callback.js: calls into openid-client (Worker side)
src/store/               db.js (all SQL, the meter), migrations.js,
                         schedule.js (the one alarm), jobs.js
src/lib/                 clock.js, text.js, ids.js, limits.js, rights.js, log.js
src/chat/                rooms.js, lines.js, im.js, kicks.js             (today's code, moved)
src/accounts/            stage 2: members, sessions, invites, joining, setup code, deletion
src/staff/               stage 2: reports (names, rooms); stage 3: held lines, suspensions, roles, log
src/buddies/             stage 4
src/boards/              stage 5
src/profiles/            stage 6
```

- Each feature folder's `index.js` hands the hub: its chat message handlers, its routes, a "delete this member's data" function and a "clean up what has lapsed" function. Adding a feature is a new folder plus one line in `src/hub.js`.
- **Events instead of edits.** The hub announces things that happen (`line delivered`, `member signed in`, `member suspended`, `member deleted`, `name changed`, `room closed`). A feature that needs to react (held lines to chat lines; presence to sign-in) listens, and does not edit another folder's files. Where a task truly must change another folder's file, PLAN.md lists that file in the task.
- `src/store/migrations.js` has one named owner per stage.

**Browser layout** (plain ES modules, no build step)

```
public/index.html, public/js/main.js   the one page and its wiring     web-builder (only one works at a time)
public/notice.html                     the one static page the sign-in callback lands on (0002)
public/site.json                       settings (0006)                 lead joins
public/_headers, favicon.ico
public/css/                            base.css, theme.css, one file per feature
public/js/                             socket.js, api.js, dom.js, site.js, sounds.js,
                                       rooms.js, im.js, account.js, staff.js,
                                       buddies.js, boards.js, profile.js
```

One page keeps the chat connection open while a member reads boards. Board topics get addresses after a `#`.

**Tests** mirror this: `test/server/<feature>.test.js`, `test/browser/<feature>.test.js`, `test/helpers/`, `test/site.json`.

## Consequences

- Stage 1 does the split. The existing 11 tests keep checking the same things, connecting through a helper that sends `Origin` (0009).
- The lead's joining files hold wiring lines only, which the build rules allow the lead to write. Feature code never goes in them.
- Each Worker-to-object call is one object request; one per page action.

## Revisit when

- A joining file grows past about 150 lines.
- The test deploy shows an action that cannot fit in 10 ms even when sliced.
