# 0008 Held chat lines for reports

Status: the holding itself was decided at Gate 1 (decision 3). This record sets how. Date: 2026-12-28 (revised after the spec check and `research/cloudflare-facts-2.md`).

## Context

Room chat and instant messages are held in the database for a short time (default 15 minutes) so a report can carry real lines, then erased unless a report copied them. The owner left the storage details to us.

Facts (`research/cloudflare-limits.md` section 2, `cloudflare-facts-2.md` sections 1, 4, 5, 6):

- 100,000 rows written a day; a delete counts 1; each `setAlarm()` counts 1; an insert into a table whose only key is an `INTEGER PRIMARY KEY` counts 1 (measured by probe); a text key costs 2 unless the table is `WITHOUT ROWID`.
- A pending `setTimeout` keeps the object awake **and that time is billed** (measured). A pending alarm does not.
- Memory is discarded when the object sleeps, after 10 idle seconds.
- Design for 10 ms of processor time per request, message or alarm.
- Cloudflare can restore the database to any point in the last 30 days.

## Options

| Option | Rows written for 5,000 lines | Problem |
| --- | --- | --- |
| A. One row per line, one index | 15,000 to 20,000 | Cost grows with every line |
| B. Memory only | 0 | Lost at every sleep |
| C. The reporter's own copy | 0 | Can be faked; the owner chose verified lines |
| **D. Batches: many lines in one row, on a 5-second one-shot timer** | at most 10,288 | Up to 5 seconds of lines lost on a crash; timer time is billed |
| E. An alarm every 5 seconds instead of a timer | same plus 17,280 alarm rows | Spends rows, the scarce thing, to save awake time, the plentiful thing |

## Decision

Option D.

- **Buffer.** Each delivered line goes into one in-memory list for the whole site: time, kind (room or instant message), the room or the two members, sender ID, sender name as shown, text as delivered (after the word filter).
- **Timer.** When the buffer goes from empty to non-empty, one 5-second `setTimeout` starts. When it fires the buffer is written and emptied. No repeating timer.
- **Row.** `held_lines(id INTEGER PRIMARY KEY, members, places, lines)`. `id` is the flush time in milliseconds, raised by one if it would not be greater than the last `id` used, so two flushes can never collide. `members` and `places` are short lists of the member IDs and room or pair keys inside, so SQL can pick rows without our code opening every one. `lines` is the JSON list. No index. One insert = 1 row written.
- **Size cap.** A buffer that reaches 200 lines is written at once (about 80 KB, quick to build and to read back).
- **Nothing else flushes.** A report or a deletion reads and edits the in-memory buffer directly as well as the stored rows.
- **Erase.** Rows older than the hold time are deleted by `id` range (reads only what it deletes): at each flush, and by an alarm at most once every 5 minutes while rows remain. So a line leaves the live database between `hold` and `hold + 5` minutes after it was said. Every time the object starts it checks that an alarm is set if rows remain, so a lost alarm cannot leave lines behind for good.
- **Hold time:** `chat.holdMinutes`, 0 to **120**, default 15. 0 switches all of this off. Gate 1 allowed up to 24 hours; we propose 2 hours as the most, because a report only looks back over the hold time, and a longer hold makes every deletion, sweep and report bigger for evidence few reports would use *(Gate 2 question)*.
- **Reading.** No route returns held lines. The only reader is the report action (stage 3): up to 50 lines, newest first, from one room or one two-person conversation, picked by `places`. A room report needs the reporter to be in the room now or to have left it (or been kicked) within the hold time, and copies only lines from while they were there. A conversation report needs the reporter to be one of the two. If nothing is held (hold 0, or too late) the report is still filed and says "no lines were held".
- **Account deletion.** From the moment of deletion the member's lines are never copied into a report. Rows naming the member in `members` are rewritten without their lines, 50 rows per step, by the job runner (0011). At a 15-minute hold that is at most about 180 rows, done in seconds.

## The sums

- **Timed flushes:** at most one per 5 seconds = 17,280 a day. **Size flushes:** one per 200 lines. Each row is deleted once. Alarms at most 288.
- **Ceiling:** 2 × (17,280 + lines ÷ 200) + 288. For 5,000 lines: 34,898. For 100,000 lines: 35,848. A site would need 2 million lines in a day for size flushes to add 20,000. So held chat stays near 35% of the daily writes whatever is said; it is not an absolute cap, and the meter (0011) is the backstop.
- **Sample site, worst case** (every line alone in its own flush): 5,000 + 5,000 + 288 = 10,288, about 10%.
- **Sample site, likely** (5 lines per flush): about 2,300, about 2%.
- **Rows waiting to be erased:** at most 180 at a 15-minute hold, 1,440 at 2 hours (plus size flushes). 0011 keeps that many writes in reserve.
- **Rows read:** a report scans at most the rows in the hold time (1,440 at 2 hours); 500 reports a day would be 720,000 of 5 million.
- **Billed awake time.** The timer does add billed time: up to 5 seconds per flush. Worst case for the sample day, 5,000 separate flushes: 5,000 × 5 s × 0.128 GB = 3,200 GB-s, a quarter of the 13,000 allowance. With one object the day's total can never pass 11,059 (0001), so this fits; it does mean a chatty site's object is awake most of the time.

## What "erased" means

Erased means deleted from the live database. Cloudflare's recovery feature can rebuild a database as it was at any moment in the past 30 days (whether this applies on the free plan is unclear; assume yes). Our code never calls it, and a test fails if the code mentions the recovery calls. An owner with the Cloudflare account could use it, or export a past copy with Cloudflare's tools. DATA.md and the README say this in plain words. We do not promise more than we control.

## Consequences

- Rule 5 and the "messages are not saved" promise change. README and on-screen text use the site's real hold time.
- Held lines arrive in **stage 3**, in the same pull request as the reports page, erasing, and the deletion test (rule 3). Stages 1 and 2 store no chat.
- A crash, deploy or platform update can lose up to 5 seconds of lines. The object cannot know this happened, so no message is shown; it is a stated limit.
- If the site passes Cloudflare's real daily limit the object cannot start, and nothing is erased until it can, at the latest just after midnight UTC.

## Revisit when

- The stage 7 measurement shows held lines above 15% of daily writes on the scripted small site.
- Owners need more than 2 hours.
- Cloudflare changes how deletes, alarms or timers are counted.
