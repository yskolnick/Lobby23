# 0011 The daily budget, rate limits and big jobs

Status: proposed for Gate 2. Date: 2026-12-28 (revised after the spec check and `research/cloudflare-facts-2.md`).

## Context

On the free plan, passing 100,000 rows written **or 5 million rows read** in a day stops SQLite objects from starting until 00:00 UTC (`research/cloudflare-limits.md` section 5). With one object (0001) the whole site is then down. The processor limit is best read as 10 ms per request, message or alarm, in the object too (`cloudflare-facts-2.md` section 6).

Confirmed since the first draft (`cloudflare-facts-2.md` sections 1, 2, 4): each SQL statement reports `rowsRead` and `rowsWritten`, the same numbers used for billing, index rows included; a call holding several statements reports only the last; `transactionSync` rolls back on error but **not** if its function is `async`; a pending timer keeps the object awake and is billed; memory is lost at sleep.

## Options

1. Do nothing. One bad day takes the site down.
2. Per-member limits only. Many members inside their limits can still pass the total.
3. **Per-member limits, a site-wide meter with cut-offs, and a job runner for big work.** Chosen.
4. Cloudflare's Rate Limiting binding. Free-plan status unconfirmed; not relied on.

## Decision

**Rule 1: a refused request writes nothing.** Every check comes before the first write. People who are not signed in cannot cause a write: `/auth/start` writes nothing; `/auth/callback` reaches the object only with the provider's real answer (a made-up sign-in cookie with matching `state` makes the Worker ask the provider, which refuses the made-up code); a made-up session cookie reaches the object for one row read and no write (0002, 0005).

**Rule 2: all SQL goes through `src/store/db.js`.** One statement per call, so the reported counts are right. Any change of more than one statement runs inside `transactionSync` with a plain (not `async`) function; hashes and other asynchronous work are done first. The old key-value `put` calls are gone from stage 1 (rooms and moderation records move into tables), so nothing writes outside the meter except `setAlarm`, which `db.js` counts as 1 itself.

**Rule 3: per-member limits that survive sleep.**

- Burst limits (5 chat lines per 5 seconds) live on the connection's attachment, as today. Attachments survive sleep.
- Daily limits on **actions that write** are rows: `limits(member, action, day, count)`, one row written per counted action. Every action that writes must be registered with a daily cap; a test lists registered actions and fails if one has none.
- Limits on **actions that only read** (board and list pages) are kept in memory and on the connection, and write nothing. They are forgotten when the object sleeps; that is acceptable because reads are plentiful and the read meter below is the backstop.

| Thing | Limit (proposed; fixed in each stage's spec) |
| --- | --- |
| Chat lines and instant messages | 5 per 5 seconds, 300 characters |
| Incoming chat message, request body | 2 KB, 16 KB; dropped before being read as JSON |
| Connections | 3 per member |
| Sign-ins | 20 a day per member (a stored row, so signing out does not reset it) |
| Setup-code tries | 5 a day per member |
| New accounts on an open site | 20 a day, site-wide |
| Invites | 3 unused at a time for members, 20 for staff; 10 made a day; each works once |
| Reports | 10 a day |
| Votes to kick, host kicks | 30 a day together |
| Removing own posts | 30 a day |
| Staff actions | 200 a day per staff member |
| Rooms made | 5 a day |
| Board posts, topics, edits | 30, 5, 30 a day; one post per 15 seconds; 5,000 characters |
| Board and list pages read | 20 items a page; 1 a second, 600 a day, in memory only |
| Profile saves; buddy changes; block changes | 10; 50; 50 a day. Lists: 100 buddies, 200 blocks |

One ordinary member at every cap writes about 900 rows a day outside chat: 720 for the actions first listed and their limit rows (recomputed in the second spec check), plus about 160 for votes, kicks, own-post removal and setup-code tries.

**Rule 4: the site-wide meter.** `db.js` adds up rows written and rows read per UTC day.

- **Saving the write count.** When unsaved writes pass 200 rows, or 30 seconds after the first unsaved write, whichever is first, the totals are written (1 row). A one-shot 30-second timer guarantees the object never sleeps with unsaved writes. **The save's own row is added to the saved total directly and does not count as unsaved, so a save never starts another timer.** After a save there is no timer, and the object sleeps after 10 idle seconds; a test waits 45 seconds after one write and checks it slept. On waking, the saved total is read; nothing is guessed. Only a crash loses counts, at most 200 rows' worth each time.
- **Saving the read count: an estimate with a known worst case.** Reads are saved along with every write save, and also when unsaved reads pass 100 (which starts the same timer). Fewer than 100 unsaved reads can be lost at each sleep. The object cannot sleep more than 8,640 times a day (10 seconds each), so the count can be low by at most 864,000, about 17% of 5 million. The read cut-offs below are set low enough that the true figure cannot pass 92% before the last one acts. Saving every read exactly would cost a row on almost every wake, which spends the scarce limit to protect the plentiful one.
- **Cost:** at most one timed save per 30 seconds (2,880) plus one per 200 rows written (500 at the full 100,000), so at most 3,380 rows a day; about 1,500 on the sample day. The timer is billed awake time, up to 30 seconds after a burst of writes; with one object the day cannot pass 11,059 GB-s (0001).
- **Cut-offs for writes**, as a share of `limits.dailyRowWrites`:

| Level | What happens |
| --- | --- |
| 60% | Staff see a notice |
| 80% "saving" | Refused with a plain message: new accounts, invites, board posts and edits, profile and buddy changes, new rooms. Chat, sign-in, reports and staff actions go on |
| "resting": when what is left falls to the reserve | Chat and instant messages pause (unless the hold time is 0, when chat writes nothing and carries on). Still allowed: sign-in and sign-out, reports, staff actions, account deletion, **erasing held chat, the daily clean-up and deletion jobs** |
| last 1,000 rows | Only sign-out, the first step of account deletion, and erasing held chat. Job slices wait for midnight UTC |

- **The reserve** is 5,000 rows plus one for every held-chat row waiting to be erased (at most about 1,440, 0008). So erasing always has room. The reserve is at most 6,500 rows, and `limits.dailyRowWrites` may not be set below 40,000 (0006), so "saving" at 80% always comes before "resting".
- **Cut-offs for reads**, as a share of `limits.dailyRowsRead` by our (possibly low) count: at 60% board and list pages are refused with the same message; at 75% only sign-in, chat already connected, reports and staff actions read. With the worst-case 17% undercount these act at no more than 77% and 92% of the true figure.
- The message to members: "This site has reached today's free limit. It will be back after midnight UTC."

**Rule 5: big work runs as jobs, in slices.** Anything that could touch more than about 200 rows or take more than a few milliseconds (wiping a deleted member's posts and held lines, clean-up of many lapsed rows, a large upgrade step) is recorded as a row in `jobs` and done a slice at a time by the alarm, each slice in its own transaction. The part that matters to the person happens in the first transaction, which is itself bounded: it deletes only rows keyed by the member (a few hundred at most, by the list caps) and never walks reports, logs or posts. A deleted member's identity is gone at once and anything still pointing at their ID is shown as "former member". The rest (blanking IDs in reports and logs, wiping posts and held lines) is the job. **Deletion jobs keep running while the site is resting**; they stop only in the last 1,000 rows of the day and pick up after midnight UTC. A member with thousands of posts can therefore take until the next day to be fully wiped, though nothing of theirs is shown meanwhile.

**One alarm.** The object has a single alarm (measured). `src/store/schedule.js` keeps it set to whichever is due first: a job slice, the held-chat sweep, or the daily clean-up. On every start it checks an alarm is set if anything is due.

**Requests.** Counted per day and shown to staff. No cut-off: a refused request still counts. The browser's retry rule (0005) keeps our own pages from being the flood.

## Consequences

- The site slows in steps instead of vanishing; safety actions and erasing go last.
- The meter cannot see other Workers in the same Cloudflare account. Owners who run other things must lower the two `limits` settings.
- An attacker with enough machines can still spend the 100,000 requests a day. Nothing in our code prevents that on the free plan; THREATS.md says so.
- If Cloudflare's real limit is passed anyway, the object cannot start until midnight UTC, and until then nothing can be erased or deleted.

## Not confirmed, and how

| Fact | How |
| --- | --- |
| Our totals match Cloudflare's dashboard | Stage 2 test deploy |
| Whether the object gets 10 ms or 30 s | Stage 2 test deploy, measured for a request and for a chat message; we design for 10 ms either way |
| 20-to-1 counting of chat messages | Needs a real deploy with traffic: stage 7, if the owner agrees to a second deploy |

## Revisit when

- Stage 7 shows the cut-offs in the wrong places.
- Cloudflare changes the limits or the counting.
