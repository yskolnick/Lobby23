# 0001 Where accounts, boards and profiles are stored

Status: proposed for Gate 2. Date: 2026-12-28 (revised after the spec check).

## Context

Today one Durable Object, `ChatHub`, holds every room and connection, with two small stored values. Stages 2 to 6 add accounts, sessions, reports, held chat lines, buddy lists, boards and profiles. All of it must fit the Cloudflare free plan.

Facts this rests on (all from `docs/build/research/cloudflare-limits.md`):

- Row limits per day: 5 million read, 100,000 written. Deletes count as writes; each index adds at least one written row; a text key costs an extra row unless the table is `WITHOUT ROWID` (`research/cloudflare-facts-2.md` section 1, measured by probe).
- If either Durable Object row limit is passed, SQLite objects in the account **cannot start** until 00:00 UTC. That would stop chat and sign-in, not only posting. (measured)
- One object awake all day uses 11,059 of the 13,000 GB-seconds allowed. Two always-awake objects (22,118) do not fit. (inferred from measured numbers)
- D1 has its own 5 million / 100,000 row limits, probably counted apart from Durable Objects. (inferred) Going over makes D1 queries fail until midnight; stored data is unaffected. A D1 database holds 500 MB. (measured)
- Storage per object on free: the docs say both 1 GB and 10 GB. We plan for 1 GB. (not confirmed)

## Options

1. **One object, one SQLite database.** Everything in the `ChatHub` object's own SQLite.
   - For: one place to check a session when a chat connection opens, with no network hop. Account deletion is one transaction. One upgrade path (0007). One write counter (0011). Only one object is ever awake, so duration always fits.
   - Against: one daily row budget for everything. Every page request that needs data wakes the object. One object is one failure point.
2. **A second object** for accounts and boards.
   - For: chat keeps running if board code breaks.
   - Against: shares the same account-wide row limits, so no extra room. Two objects awake together can pass the duration limit. Every chat connection needs a call between objects to check the session. Deletion spans two stores.
3. **D1 for accounts, boards and profiles; the object for live chat.**
   - For: probably a second 100,000-row budget. Board pages would not wake the object. Going over the D1 limit does not stop the object starting.
   - Against: two stores, two upgrade systems, no single transaction for deletion or suspension. The object must call D1 on every connection. The "separate budget" is not confirmed. A second thing for site owners to create and bind.

## Decision

Option 1. All stored data lives in the one `ChatHub` object's SQLite database, in tables listed in `docs/build/DATA.md`. The class name and the `CHAT` binding stay as they are, so no class rename is needed.

The sample small site (50 members, 5,000 chat lines, 100 board posts in a day) uses about 14% of the daily row writes and 3% of rows read; see the sums in `docs/build/PLAN.md`.

## Consequences

- The write budget is a design rule, not an afterthought: see 0008 and 0011.
- Hot tables get no extra indexes unless a query needs one; each index is a written row.
- Each feature keeps its SQL in its own module (`src/boards/` and so on), so one feature could move to D1 later without touching the rest.
- Accounts and sessions live in this same database. The sign-in provider (0002) holds its own copy of each member's email outside it.
- "One transaction" in these records means `transactionSync` with a plain function; it rolls back on error, but not if the function is `async` (`cloudflare-facts-2.md` section 2, measured locally).
- Tables with a text key are made `WITHOUT ROWID`, and every index is counted in the sums.
- Design for 10 ms of processor time per request, message or alarm inside the object (`cloudflare-facts-2.md` section 6); work on many rows is sliced (0011).
- **"Deleted" means deleted from the live database.** Cloudflare can restore an object's database to any moment in the past 30 days and can export past copies (`cloudflare-facts-2.md` section 5). We never call restore, but an owner could. DATA.md and the README say so.
- Other Workers in the same Cloudflare account share the same daily limits. The setup guide must say so.

## Revisit when

- The stage 7 scripted small site shows more than half the daily row writes used.
- Cloudflare confirms D1 rows are counted apart and boards have become the largest writer. Then move boards (not accounts) to D1.
- The per-object storage cap turns out to be a problem (a year of the sample site is about 75 MB of board text, so not soon).
