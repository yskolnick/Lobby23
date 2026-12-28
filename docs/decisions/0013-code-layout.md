# 0013 What runs where, and how the code is split

Status: proposed for Gate 2. Date: 2026-12-28.

## Context

All server code is one 470-line file, `src/worker.js`, and all browser code is one file, `public/app.js`. Up to four builders will work at once, each in its own worktree, one owner per file. Two builders in one file is how work gets lost. There is no build step for the front end (rule 8); the Worker is already bundled by wrangler.

The processor limit is 10 ms per request in the Worker; whether the object gets 10 ms or 30 s on the free plan is not confirmed (`research/cloudflare-limits.md` §2). The object handles one thing at a time.

## Options

1. **Keep single files, take turns.** Safe but removes all side-by-side work.
2. **Split by feature folder, with one small joining file on each side that only the lead edits.** Chosen.
3. **A framework or router library.** A dependency for a few dozen routes.

## Decision

**What runs where**

- **Worker** (`src/worker.js`): serves nothing itself; routes. It checks `Origin`, method, body size and cookie presence; calls outside services (Resend, Google) so the object never waits on them; adds headers to replies. It holds no state.
- **Object** (`ChatHub`): everything that reads or writes stored data, every rights check, all live connections.
- **Static files** stay as plain files, so page loads never run the Worker.
- Nothing slow runs anywhere: no hashing loops, no large sorts. Each request should use well under 5 ms; the stage 2 test deploy measures it.

**Server layout**

```
src/worker.js            routes only                           lead joins
src/hub.js               the ChatHub class: start-up, wiring   lead joins
src/settings.js          load and check public/site.json
src/http/                origin, cookies, replies, headers     (Worker side)
src/outbound/            resend.js, google.js                  (Worker side)
src/store/               db.js (all SQL goes through it, write meter),
                         migrations.js, schedule.js (the one alarm)
src/lib/                 clock.js, text.js, ids.js, limits.js, rights.js, log.js
src/chat/                rooms.js, lines.js, im.js, kicks.js   (today's code, moved)
src/auth/                stage 2: sessions, links, Google, passkeys, invites, deletion
src/staff/               stage 3: reports, held lines, suspensions, roles, activity log
src/buddies/             stage 4
src/boards/              stage 5
src/profiles/            stage 6
```

Each feature folder has an `index.js` that hands the hub four things: its chat message handlers, its HTTP routes, a "delete this member's data" function, and a "clean up what has lapsed" function. Adding a feature is a new folder plus one line in `src/hub.js`. Account deletion calls every folder's delete function in one transaction, so a new feature cannot be forgotten: the delete-account test (0009) searches every table.

`src/store/migrations.js` is appended to by one builder per stage, named in PLAN.md.

**Browser layout** (plain ES modules, loaded with `<script type="module">`, no build step)

```
public/index.html        the one page; windows are shown and hidden   lead joins
public/signin.html, join.html    small static pages for emailed links and invites
public/site.json         settings (0006)                               lead joins
public/_headers          safety headers (0012)
public/css/              base.css, theme.css, one file per feature
public/js/main.js        start-up and wiring                           lead joins
public/js/               socket.js, api.js, dom.js, site.js, sounds.js,
                         rooms.js, im.js, account.js, staff.js,
                         buddies.js, boards.js, profile.js
```

One page keeps the chat connection open while a member reads boards. Board topics get addresses after a `#` so links work without running the Worker.

**Tests** mirror this: `test/server/<feature>.test.js`, `test/browser/<feature>.test.js`, `test/helpers/`.

## Consequences

- Stage 1 does the split with no change in behaviour; the existing 11 tests must pass before and after.
- The three joining files (`worker.js`, `hub.js`, `main.js`) stay tiny, and with `wrangler.jsonc`, `package.json`, `site.json` and `index.html` are joined by the lead only.
- Calls from Worker to object each count as an object request. One per page action is planned, never several.

## Revisit when

- A joining file grows past about 150 lines; then the wiring pattern needs another look.
- The stage 2 test deploy shows the object has only 10 ms and some action needs more.
