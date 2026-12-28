# 0007 How stored data is upgraded between versions

Status: proposed for Gate 2. Date: 2026-12-28.

## Context

Each stage changes what is stored. Build rules section 7: "an upgrade from the previous stage keeps existing data". Site owners upgrade by pulling the new code and deploying; nobody runs commands against the database. Today's storage is two values, `userRooms` and `mod`, both keyed by network address (`src/worker.js`).

## Options

1. **Numbered steps run by the object when it starts.** The database remembers the number of the last step done.
2. **Hand-run scripts.** Owners would forget, or run them twice.
3. **Check on every start and create whatever is missing.** Works for new tables, not for changing or moving data.
4. **A migration tool as a dependency.** Not needed for one SQLite file.

## Decision

Option 1.

- `src/store/migrations.js` holds an ordered list of steps: `1`, `2`, `3`… Each is a function that takes the database.
- A `meta` table holds `schema_version`. When the object starts, inside the same start-up block that blocks other work today, it runs each step above that number in order, each in one transaction with the version bump. A step that fails rolls back and the object refuses to start, with a plain error in the log.
- **A shipped step is never edited.** Fixes are new steps. A test keeps a fingerprint of each shipped step and fails if one changes.
- **No going back.** If the stored number is higher than the code knows, the object refuses to start and says "this data was written by a newer Lobby23". The upgrade guide tells owners to take an export first (stage 7).
- **Step 1** (stage 1) creates `meta` and the counters table and changes nothing else.
- **Step 2** (stage 2) creates the account tables, moves nothing from `userRooms` (a deploy empties member-made rooms anyway) and **deletes the old `userRooms` and `mod` values**, because they hold network addresses and the new records are tied to members.
- A step that would write many rows must do it in slices under the write budget (0011). None planned for 1.0 does.
- Cloudflare's own `migrations` list in `wrangler.jsonc` is a different thing (it names object classes). It stays at `v1`; the class is not renamed.

**Tests.** For every stage, `test/fixtures/` keeps a small database as the previous stage left it. A test starts the new code on it and checks the old data is still there and readable. A second test starts twice to prove steps do not run twice.

## Consequences

- An upgrade happens on the first request after a deploy and adds a moment to that request.
- Kicks and 24-hour bans in force at the stage 2 upgrade are forgotten. This is said in the stage 2 upgrade notes.
- Upgrades must be done in order of releases unless a later release says otherwise; steps make skipping releases safe anyway, since all missing steps run.

## Not confirmed

Whether Durable Object SQLite offers restore-to-a-point-in-time on the free plan was not researched. Stage 7's backup guide needs a scout to check before it promises anything; until then the only backup we plan is an owner export.

## Revisit when

- A step needs more rows written than a day allows.
- Data moves to a second store (0001).
