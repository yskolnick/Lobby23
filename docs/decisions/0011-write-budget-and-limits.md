# 0011 The daily write budget and rate limits

Status: proposed for Gate 2. Date: 2026-12-28.

## Context

On the free plan, passing 100,000 rows written in a day stops SQLite objects from starting until 00:00 UTC (`research/cloudflare-limits.md` §5, measured). With one object (0001) that means the whole site is down, including sign-in and moderation. So the site must slow itself down before Cloudflare stops it. The same care is needed for the 100,000 requests a day and for Resend's 100 emails a day (`research/email-services.md`).

Whether Cloudflare's Rate Limiting binding is on the free plan is not confirmed, and its counts are approximate per location. We do not rely on it.

## Options

1. **Do nothing and hope.** One bad day takes the site down.
2. **Per-member limits only.** Helps, but many members each inside their limit can still pass the total.
3. **Per-member limits plus a site-wide meter with cut-offs.** Chosen.
4. **Cloudflare's Rate Limiting binding or firewall rules.** May help an owner with their own domain; not something the kit can count on.

## Decision

**Rule 1: a refused request writes nothing.** Every check (signed in, allowed, inside limits, valid input) happens before the first write. So people who are not signed in can cause writes only by being sent an email, and that is capped.

**Rule 2: per-member limits.** Kept in memory while the object is awake and on the connection's attachment, as today; written to the database only when someone is blocked (one row, 24 hours). Proposed starting values, fixed in each stage's spec:

| Thing | Limit |
| --- | --- |
| Chat lines and instant messages | 5 per 5 seconds (today's value), 300 characters |
| Incoming chat message size, request body size | 2 KB, 16 KB; larger is dropped before it is read as JSON |
| Connections | 3 per member |
| Sign-in links | 3 an hour and 5 a day per email; 5 an hour per network address |
| Sign-in emails, whole site | `signIn.emailsPerDay` (100); the last 20 only for emails that already have an account |
| New accounts on an open site | 20 a day, site-wide |
| Unused invites | 3 per member at a time |
| Reports | 10 a day per member |
| Rooms made | 5 a day per member |
| Board posts, new topics, edits | 30, 5 and 30 a day per member; one post per 15 seconds; 5,000 characters |
| Profile saves, buddy changes | 10 and 50 a day; buddy list 100, block list 200 |

At these values one member doing the most of everything writes about 500 rows a day outside chat, and chat is capped site-wide by 0008.

**Rule 3: a site-wide meter.** `src/store/db.js` is the only code that runs SQL. It adds up rows written (from the count the database reports for each statement) into a per-day counter. The counter is saved every 200 rows and at each alarm; after a crash it assumes 200 more than last saved. The day is the UTC day, like Cloudflare's.

| Share of `limits.dailyRowWrites` used | What happens |
| --- | --- |
| 60% | Staff see a notice on the owner page |
| 80% "saving" | Refused with a plain message: new accounts, invites, board posts and edits, profile and buddy changes, new rooms. Chat, sign-in, reports and staff actions go on |
| 95% "resting" | Chat and instant messages pause. Only these still write: sign-in and sign-out for existing members, reports, staff actions, account deletion |

Every action is registered in one of the three classes when its module is added. The message to members is: "This site has reached today's free limit. It will be back after midnight UTC."

**Requests and storage.** The same counter table counts Worker-to-object calls and incoming chat messages per day, and the owner page shows them with database size. At 80% of 1 GB stored, staff see a notice. There is no automatic cut-off for requests: a refused request still counts as a request, so refusing does not save any.

**Clean-up.** One daily alarm deletes what has lapsed (sessions, used links, limit rows, old reports and log lines, and so on; times in DATA.md). The object has a single alarm, shared with the held-lines sweep (0008).

## Consequences

- The site degrades in steps instead of vanishing, and safety actions are the last to go.
- The meter cannot see writes by other Workers in the same Cloudflare account. Owners who run other things must lower `limits.dailyRowWrites`. The setup guide says so.
- An attacker with enough machines can still use up the 100,000 requests a day. On the free plan nothing in our code can prevent that. THREATS.md says so plainly and the owner's guide lists what an owner with their own domain can switch on in Cloudflare.
- Limits held in memory are forgotten when the object sleeps (10 seconds of quiet). Someone flooding keeps it awake, so the limit holds when it matters; a slow trickle is bounded by the per-day rows that are saved.

## Not confirmed, and how we confirm

| Fact | How |
| --- | --- |
| That each SQL statement reports its rows written, and that the number matches Cloudflare's billing count | Not in our research. Stage 1: a server test reads the count locally; a scout checks the SQL API page. If it is not there, the meter counts statements using a table of known costs. Stage 2 test deploy: compare our counter with the dashboard |
| Whether deleting an indexed row also counts index rows | Same comparison at the test deploy |
| Whether the 20-to-1 ratio applies to free-plan chat messages | Read the dashboard after the stage 7 scripted day. Sums in PLAN.md are shown both ways |
| What open connections see when a real limit is hit | Not safely testable; the browser treats any failure as "resting" and retries slowly |

## Revisit when

- The stage 7 measurement shows the cut-offs in the wrong places.
- Cloudflare changes the limits or how they are counted.
