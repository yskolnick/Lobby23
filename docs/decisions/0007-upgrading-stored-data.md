# 0007 How stored data is upgraded between versions

Status: proposed for Gate 2. Date: 2026-12-28 (revised after the spec check).

## Context

Each stage changes what is stored. Build rules section 7: "an upgrade from the previous stage keeps existing data". Owners upgrade by pulling new code and deploying; nobody runs commands against the database. Today's storage is two key-value entries, `userRooms` and `mod`, both keyed by network address (`src/worker.js`).

The object's SQL refuses `BEGIN`; `transactionSync` rolls back fully when its function throws, but not when that function is `async` (`research/cloudflare-facts-2.md` section 2, measured locally).

## Options

1. **Numbered steps run by the object when it starts.**
2. Hand-run scripts. Owners would forget, or run them twice.
3. Create whatever is missing on every start. Cannot change or move data.
4. A migration tool as a dependency. Not needed for one SQLite file.

## Decision

Option 1.

- `src/store/migrations.js` holds an ordered list of steps. A `meta` table holds `schema_version`. At start-up the object runs each missing step in order, each inside one `transactionSync` (plain function, never `async`) together with its version bump. A step that fails rolls back; the object then answers every request with a plain "upgrade failed" error rather than running on half-changed data.
- **A shipped step is never edited.** A test keeps a fingerprint of each shipped step.
- **No going back.** If the stored number is higher than the code knows, the object refuses to work and says so.
- A step that would write more than a few hundred rows becomes a job run in slices (0011). None planned for 1.0 does.
- Cloudflare's own `migrations` list in `wrangler.jsonc` names object classes and stays at `v1`.

**What each early step does**

- **Step 1 (stage 1):** creates `meta`, `counters`, `jobs`, and tables for member-made rooms and moderation marks; copies today's `userRooms` and `mod` entries into them unchanged (still keyed by network address); deletes the two old entries. From then on nothing uses key-value storage, so every write is metered (0011).
- **Step 2 (stage 2):** creates the account tables, and **deletes all rows keyed by network address**: rooms' host addresses, kicks, strikes, bans and report-votes. This is deliberate data loss, listed in PLAN.md's changes: bans and kicks in force at the upgrade are forgotten, and member-made rooms close.

**Tests.** `test/fixtures/` keeps a small database as each previous stage left it. For every stage a test starts the new code on it and checks a **named list of what must survive** (for stage 2 that list is empty except the settings-driven rooms; from stage 3 on it is everything). A second test starts twice to prove steps do not repeat. Tests read the old key-value entries through the test harness, not through SQL, which cannot see them.

**Recovery and backups.** Cloudflare can restore an object's database to any moment in the past 30 days, and since 2026-12-22 offers an export of the whole database to a file, with no import (`cloudflare-facts-2.md` section 5, read from the docs; free-plan availability unclear). The upgrade guide (stage 7) tells owners to export before upgrading. Both features also mean deleted data can be brought back by the owner for 30 days; DATA.md says so.

## Consequences

- An upgrade happens on the first request after a deploy and adds a moment to it.
- The stage 2 upgrade forgets bans, kicks and member-made rooms. The stage 2 upgrade notes say so.

## Not confirmed

Whether restore and export work on a free account: checked at the stage 2 test deploy.

## Revisit when

- A step needs more rows written than a day allows.
- Data moves to a second store (0001).
