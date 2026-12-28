# 0008 Held chat lines for reports

Status: the holding itself was decided at Gate 1 (decision 3). This record sets how. Date: 2026-12-28.

## Context

Room chat and instant messages are to be held in the database for a short time (default 15 minutes, owner may set 0 to 24 hours) so a report can carry real lines. After that they are erased unless a report copied them. The owner left the storage details to us.

Limits (`research/cloudflare-limits.md` §2): 100,000 rows written a day; a delete counts as a write; each `setAlarm()` counts as one; each index adds a written row; passing the limit stops the object starting until midnight UTC. A timer keeps the object awake; an idle object sleeps after 10 seconds. One row may hold up to 8 MB. (all measured from the docs)

## Options

| Option | Rows written for 5,000 lines | Problem |
| --- | --- | --- |
| A. One row per line, one index | 5,000 inserts + 5,000 index rows + deletes ≈ 15,000 to 20,000 | Cost grows with every line; a busy day or a flooder can eat the budget |
| B. Memory only | 0 | Lost whenever the object sleeps (10 seconds of quiet), so mostly useless |
| C. Accept the reporter's copy | 0 | Can be faked; the owner chose verified lines |
| **D. Batches: many lines in one row** | at most 10,000, usually far fewer | Up to 5 seconds of lines can be lost if the object crashes |
| E. A fixed ring of rows overwritten in turn | about half of D | Harder to get right when the hold time changes; little gain |

## Decision

Option D.

- **Buffer.** Each delivered line (room or instant message) is added to one in-memory list for the whole site: time, kind, room or the pair of members, sender ID, sender name as shown, text as delivered (after the word filter).
- **Flush.** 5 seconds after the first line enters an empty buffer, or at 500 lines, the whole buffer is written as **one row**: `held_lines(ts, lines)`, where `ts` is the flush time and the table's key, and `lines` is the JSON list. No other index. The 5-second timer ends inside the 10 seconds the object stays awake anyway, so it adds no billed time. (inferred)
- **A report flushes first,** so the reporter's last lines are never missing.
- **Erase.** Rows older than the hold time are deleted by key range. A sweep runs when a flush happens and by an alarm set for the oldest row's time, at most once every 5 minutes. So a line is erased between `hold` and `hold + 5` minutes after it was said; the on-screen text says "within 5 minutes after".
- **Hold time 0** turns the whole thing off: nothing is buffered or written.
- **Reading.** No request returns held lines. The only reader is the report action (stage 3), which copies up to 50 lines from one room or one two-person conversation, newest first, reading at most 500 rows. A member can only report a room they are in or a conversation they are part of.
- **Account deletion** flushes, then rewrites every held row containing that member's lines without them, in the same transaction as the rest of the deletion. Lines other people wrote stay until they lapse; where they were in a two-person conversation with the deleted member, the member's ID is blanked.
- **One alarm.** An object has one alarm at a time (measured). A small scheduler in `src/store/` keeps it set to whichever is due first: this sweep or the daily clean-up (0011).

## The sums

- **Hard ceiling.** One flush per 5 seconds at most = 17,280 rows a day. Each is deleted once = 17,280. Alarms: at most 288. **Total at most 34,848 rows a day, however much is said.** That is under 35% of the limit and cannot be pushed higher by flooding.
- **Sample site, worst case.** 5,000 lines, each alone in its own flush: 5,000 + 5,000 + 288 = 10,288 rows, about 10% of the limit.
- **Sample site, likely.** Chat comes in bursts. At an average of 5 lines per flush: 1,000 + 1,000 + 288 ≈ 2,300 rows, about 2%.
- **Rows read.** Sweeps read only what they delete (key range). A report reads at most 500 rows. Even 500 reports a day is 250,000 of 5 million.
- **Size.** A line is under 500 bytes stored. 24 hours at the sample rate is about 2.5 MB. Not a concern.

## Consequences

- Rule 5 and the "messages are not saved" promise change. README, on-screen text and DATA.md say exactly what is held and for how long, using the site's real setting.
- Held lines arrive in **stage 3**, together with the reports page, removal and the deletion test, never before (rule 3). Through stages 1 and 2 chat stays unsaved.
- If the object crashes or a deploy lands, up to 5 seconds of lines are missing from evidence. A report made then says "some lines may be missing".
- The site owner, through their Cloudflare account, could read held rows directly. We say so in "What is stored". Short hold times are the real protection.
- When the day's write budget is nearly gone (0011), chat pauses rather than run with no evidence.

## Revisit when

- The stage 7 measurement shows held lines above 15% of daily writes on the scripted small site.
- The 5-second loss on crash proves to matter in a real report.
- Cloudflare changes how deletes or alarms are counted.
