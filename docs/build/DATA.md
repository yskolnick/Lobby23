# Lobby23: everything that is stored

Covers all seven stages. Retention times are the owner's Gate 1 decisions (`DECISIONS-GATE1.md` 6 and 6a) unless marked "proposed". Our storage is the one object's SQLite database (decision record 0001). Any change here must change the README section "What is stored" and matching on-screen text in the same pull request (rule 4).

## Read this first: what the words mean, and what we do not control

- **"Who can see" means through the site.** The person who runs a site controls its Cloudflare account and could read the database directly or export it.
- **"Deleted", "erased" and "removed" mean gone from the live database.** Cloudflare can restore a database to any moment in the past 30 days, and can export past copies (`research/cloudflare-facts-2.md` section 5; free-plan availability unclear, so we assume it applies). Our code never does this and a test fails if it mentions the restore calls, but the owner could. We therefore never say "gone for good" before 30 days have passed.
- **The sign-in provider holds data outside the site** (table below). Its storage and backups follow that company's rules, not our times.
- **Cloudflare itself** carries every request and sees visitors' network addresses, like any host. Lobby23's code does not store or use network addresses from stage 2 on. From stage 1 the shipped settings turn Cloudflare's per-request logs off; if an owner turns them on, request headers including network addresses are kept for up to 7 days (0012).
- "Staff" means moderators and owners. "Lapsed" rows are removed by the daily clean-up, so can outlive their time by up to a day; held chat goes within 5 minutes (0008). If the site passes Cloudflare's daily limit, nothing can be erased until it is back, at the latest just after midnight UTC.
- "Fingerprint" means a SHA-256 hash. Someone holding the database who already guesses an email could confirm it against a fingerprint.
- Table and field names are for builders; stage specs fix the final names. Text keys use `WITHOUT ROWID` tables (0001).
- Emails are stored lower-cased and trimmed, and fingerprints are made from that form.
- Proposed times not set at Gate 1: invites good for 7 days and their record removed 30 days later; daily totals 30 days; one screen-name change per 30 days; an unhandled report closes itself after 90 days; the owner's "remove at the provider" list 30 days; chat hold at most 2 hours.

## What the sign-in provider holds (outside the site)

From `research/provider-sign-in.md` and `hosted-sign-in.md` where they cover it; anything marked "not checked" must be confirmed by the docs-writer against the provider's own privacy page before the stage 2 setup guide ships.

| Site's provider | Which company holds what | Removing it |
| --- | --- | --- |
| Google | Google already holds the member's Google account. We expect, but have not checked, that Google records the sign-in to this site against that account and lets the member remove the site there. The site receives Google's ID for the member and their email | Nothing of the site's is stored at Google for the owner to delete; the member manages their own Google account |
| Kinde | Kinde, in the site owner's Kinde account and chosen region: at least the member's email and a user record; what else (such as sign-in history) was not checked. Kinde sends the sign-in code emails | The owner deletes the user in Kinde. How long Kinde's backups keep it is not known |
| Logto Cloud | Logto, in the owner's tenant and chosen region: the same kinds of data. Logto sends the code emails | The owner deletes the user in Logto. Backup time not known |
| Any other provider | Whatever that provider keeps. The owner must say so in the site's privacy text | As that provider allows |

## Today (before stage 1)

| Key | Field | Why | Who can see | Kept | What becomes of it |
| --- | --- | --- | --- | --- | --- |
| `userRooms` | room ID, name, topic, **host's network address** | Member-made rooms; host may kick | Name, topic: everyone | Until the room empties | Stage 1: moved into a table unchanged. Stage 2: address rows deleted; host becomes a member |
| `mod` | **network addresses** with kick, strike and ban times; report-votes with reported name and reporter's address | Vote-kick, lock-outs, 24-hour bans | Nobody | 10 min, 15 min, 24 h | Stage 1: moved into a table unchanged. Stage 2: all deleted (0007) |
| On each connection | screen name, room, network address, recent send times | Run the chat | Name: everyone | Until disconnect | Stage 2: member ID, session ID, room and time joined, send times, the last three rooms left with join and leave times, page-read counts. No address |
| Cloudflare request logs (on today) | request headers, which can include the network address | Cloudflare's default | The owner, in Cloudflare | 7 days | Stage 1: turned off |
| Browser `localStorage` | `lobby23-sound` | Remember the sound choice | That browser | Until cleared | Stays |

## Stage 1: Kit

| Table | Field | Why | Who can see | Kept | On deletion |
| --- | --- | --- | --- | --- | --- |
| `meta` | `schema_version` | Upgrades (0007) | Nobody | Always | Not personal |
| `counters` | day; rows written, rows read, requests, chat messages (from stage 2 also new accounts) | Stay inside the free plan (0011) | Staff, as totals | 30 days | Not personal |
| `jobs` | kind, progress, an internal ID where needed | Big work done in slices (0011) | Nobody | Until the job ends | See stage 2 |
| `user_rooms`, `room_marks` | Exactly what `userRooms` and `mod` hold today, addresses included | So every write is counted | As today | As today | No accounts yet |
| Browser `localStorage` | a copy of the public settings | Paint the right colours at once | That browser | Until cleared | Not on the server |

## Stage 2: Accounts

| Table | Field | Why | Who can see | Kept | On deletion |
| --- | --- | --- | --- | --- | --- |
| `members` | member ID (random) | Tie things together | Nobody | Until deletion | Row deleted |
| | provider's issuer and its ID for the person (subject) | Recognise the person at sign-in; the account's key (0002) | Nobody | Until deletion | Deleted (see `provider_removals`) |
| | email, as the provider last reported it verified | The owner's way to reach a member. It grants nothing and is never used to find an account | The member; owners. Not moderators | Until deletion | Deleted |
| | screen name and its lower-case form | Shown everywhere; unique | Everyone signed in | Until deletion or change | Deleted; goes to `held_names` |
| | date the name last changed | One change per 30 days | The member | Until deletion | Deleted |
| | role | Rights (0010) | Everyone signed in sees a staff badge | Until deletion | Deleted |
| | date joined | Staff judgement of new accounts | The member; staff | Until deletion | Deleted |
| | date "I am 18 or older" was ticked, if the site asks | Show it was ticked | The member; owners | Until deletion | Deleted |
| | rules version accepted and date | Show the rules were accepted; ask again when they change | The member; owners | Until deletion | Deleted |
| | invited by (member ID) | Trace invite abuse | Staff | Until either is deleted | Deleted; blanked on those they invited |
| `held_names` | lower-case screen name, until-date | Stop someone posing as a member who left or renamed | Nobody | 30 days | **Stays** (allowed leftover 1) |
| `meta` | SHA-256 of each setup code already used | A setup code must work once (0002) | Nobody | Always | Not personal |
| `sessions` | SHA-256 of the session token, member ID, date made, end date | Know the browser is signed in (0004) | The member sees a count | 30 days from sign-in | Deleted |
| `invites` | SHA-256 of the code, made by, date, expiry (7 days), date used, revoked date | Invite links; tracing | The maker; staff | 30 days after used, revoked or lapsed | Unused ones deleted; used ones lose the maker |
| `limits` | member ID, action, day, count | Daily limits that survive sleep (0011) | Nobody | Until the day after | Deleted |
| `user_rooms` | room ID, name, topic, host member ID | Member-made rooms | Everyone signed in | Until the room empties or staff close it | Host blanked; room closes when empty |
| `room_marks` | member ID, room, kind (kick, strike, vote with the voter's member ID, time-out with end time), time | Vote-kick, lock-outs, 24-hour time-outs, per member | Nobody | 10 min, 15 min, 24 h as today | Deleted, as target and as voter |
| `reports` (first, simple form) | date; kind (screen name, room name); reporter's member ID and name; reported member or room; **a copy of the name or room name and topic reported**; status; who handled it; date closed | Give stored names a report path (rule 3) | Owners | 90 days after closing; closes itself after 90 days open | Reporter or reported deletes: ID blanked, name shown as "former member"; the copied text stays (allowed leftover 2) |
| `provider_removals` | issuer and the provider's ID for a deleted member, date | So the owner can delete the person's record at Kinde, Logto or another provider. Not written on Google sites | Owners | Until the owner ticks it off, at most 30 days | **Written at deletion** (allowed leftover 5; Gate 2 question) |
| `jobs` | member's internal ID, what is left to wipe | Finish a deletion in slices | Nobody | Usually minutes; runs while the site is resting; at most until just after the next midnight UTC | Allowed leftover 6 |
| Cookie `__Host-lobby23` | session token | Stay signed in | Sent only to the site; scripts cannot read it | 30 days | Removed at sign-out and deletion |
| Cookie `__Host-lobby23-signin` | the sign-in library's one-time values; what the person is doing; their answers (screen name, 18+ tick, rules version, invite or setup code; for deletion the posts choice and member ID) | Carry a sign-in through the trip to the provider without writing rows | Same | 10 minutes | Lapses |

Not stored by us from stage 2: network addresses in any form, browser details, chat lines, instant messages, last-seen times, passwords, sign-in codes or links.

## Stage 3: Owner tools

| Table | Field | Why | Who can see | Kept | On deletion |
| --- | --- | --- | --- | --- | --- |
| `held_lines` | flush time; lists of member IDs and rooms or pairs inside; the lines, each with time, kind, room or the two member IDs, sender's ID, sender's name as shown, text as delivered | So a report can carry real lines (0008) | **Nobody.** No screen or route shows them; only the report action copies from them | `chat.holdMinutes` (default 15, at most 120), erased within 5 minutes after. 0 means never written | Never copied into a report from that moment; the member's own lines are cut out within minutes (job). Other people's lines stay until they lapse, with the member's ID blanked |
| `reports` (full form) | adds kinds: room chat, instant messages (later: away message, post, topic, profile); where; reason picked | The report | Staff. Reports about staff: owners only | 90 days after closing | As stage 2 |
| | reporter's note (up to 500 characters) | Tell staff what happened | Same | Same | Reporter deletes: **note erased** |
| | evidence: up to 50 copied lines (time, name as shown, text), or the copied text of whatever was reported | Verified evidence | Same; each opening is logged | Same | **Stays until the report lapses**, names shown as "former member" (allowed leftover 2) |
| | status, outcome, who handled it (ID and name), date closed | Track the work | Same | Same | Handler deletes: ID and name blanked to "former staff" |
| `suspensions` | member ID; fingerprints of the provider ID and of the email; who set it (ID and name, or "the site" for automatic 24-hour ones); reason picked and staff note; start; end or "until lifted"; lifted date and by whom; report ID | Enforce it; stop the same person rejoining | The member sees reason and end date; staff see all | 90 days after it ends or is lifted. **One set "until lifted" and never lifted is kept without end** | Member ID deleted; **fingerprints, reason, note and dates stay** for the time left (allowed leftover 3). Staff who set it deletes: ID and name blanked to "former staff" |
| `activity_log` | date, action, staff member's ID and name, target's ID and name, report ID, short fixed detail (never message text) | Owner oversight | Staff; lines about staff: owners only | 180 days | Target deletes: blanked to "former member". Staff member deletes: ID blanked, **name stays** (4) |
| `members` | role may be moderator | Rights | Badge: everyone signed in | Until deletion | Deleted |

The stage 2 time-out rows become automatic 24-hour suspensions here.

## Stage 4: Buddies

| Table | Field | Why | Who can see | Kept | On deletion |
| --- | --- | --- | --- | --- | --- |
| `buddies` | list owner's member ID, buddy's member ID, date | The buddy list | Only the list's owner | Until removed | Deleted in both directions |
| `blocks` | blocker's member ID, blocked member ID, date | Stop messages, hide presence | Only the blocker | Until removed | Deleted in both directions |
| `members` | who may see that I am online: everyone, only my list, nobody | Limit watching | The member | Until deletion | Deleted |
| On the connection only | online, away flag, away message (up to 200 characters) | Presence | Those allowed to see the member online | Until disconnect; never in the database | Gone when the connection closes |

An away message can be reported (copied into the report) and cleared by staff.

## Stage 5: Boards

| Table | Field | Why | Who can see | Kept | On deletion |
| --- | --- | --- | --- | --- | --- |
| `topics` | topic ID, board, **title** (up to 100 characters), author member ID, date, date of last reply, reply count, locked flag, removed marker | Lists of topics | Everyone signed in | Until removed by its author (if nobody replied) or by staff | **Keep:** author blanked, shown as "former member"; title stays. **Delete:** topic deleted if nobody else replied; otherwise the **title is replaced by "(removed)"** and the topic stays for the others' replies |
| `posts` | post ID, topic, author member ID, text (up to 5,000 characters), date, edited date, removed date and by whom | The post | Everyone signed in; who removed it: staff | Until removed by the author or staff | **Keep:** author blanked. **Delete:** hidden at once, text erased and row removed within minutes (job) |

A post or a topic title can be reported (copied into the report) and removed by staff; a removed title reads "(removed)". Earlier versions of an edited post or title are not kept. Removed text is erased from the live database at once; a copy exists only if a report had copied it.

## Stage 6: Profiles

| Table | Field | Why | Who can see | Kept | On deletion |
| --- | --- | --- | --- | --- | --- |
| `profiles` | member ID; picks from fixed lists stored as IDs; short text boxes ("about me" up to 500 characters, a few one-line favourites); date changed | The profile and personal page | Everyone signed in | Until changed, or cleared by staff | Deleted |

A profile can be reported (copied into the report) and cleared by staff.

## Stage 7

No new stored data. The upgrade guide tells owners how to export with Cloudflare's tool; such a file holds everything above and is the owner's to protect.

## Account deletion: what happens, and the allowed leftovers

**At once, in one transaction** (bounded: only rows keyed by the member): member row (provider ID, email, name, dates, role), sessions, invites not yet used, limits, buddy and block rows both ways, room marks, profile; the name goes to `held_names`. From that moment anything still pointing at the member's internal ID shows "former member", their posts (if they chose deletion) are not shown, and their held chat lines cannot be copied.

**Then, by a job in slices:** the internal ID is blanked in reports, log lines, rooms and "invited by"; held chat lines are cut out; posts are blanked or erased by their choice. Usually minutes. The job keeps running while the site is "resting" and waits only if the day's last 1,000 rows are reached, so at the latest it finishes just after the next midnight UTC.

**Allowed leftovers** (the delete-account test, 0009, passes only if nothing else remains):

1. The screen name in `held_names`, 30 days.
2. Text of theirs already copied into a report, shown as from "former member", until the report lapses (up to 90 days after closing).
3. If they were suspended: fingerprints of their provider ID and email, with the reason, staff note and dates, until 90 days after the suspension ends. **If the suspension was "until lifted" and is never lifted, these stay for as long as the site runs.**
4. If they were staff: their screen name (not ID) on their own activity-log lines, for at most 180 days. On reports and suspensions they handled, their name becomes "former staff".
5. On sites not using Google: the provider's ID for them on the owner's "remove at the provider" list, at most 30 days.
6. Their internal ID in a `jobs` row until the wipe finishes.

**Outside our control:** the provider's own record and backups; Cloudflare's 30-day recovery.

Leftovers 2 to 5 go beyond Gate 1's "removed at once; screen name held 30 days" and are a Gate 2 question. If the owner says no to any, it is erased at deletion and THREATS.md notes the gap.

## README "What is stored" wording

`{provider}` and `{hold}` are filled in on screen from the site's settings. The kit's README says "the sign-in service the site's owner chose" and "15 minutes unless the owner changed it".

### After stage 1

> ## What is stored
>
> Chat messages and IMs are never written to storage. These are:
>
> - **Rooms people make:** the name, topic and the host's network address, until the room empties.
> - **Moderation records:** network addresses tied to reports, kicks, strikes and bans, with times. Reports also include the reported screen name. Reports count for 10 minutes, kicks for 15 minutes, strikes and bans for 24 hours, and are removed within a day after that.
> - **Daily totals:** how many requests and database reads and writes the site used each day, for 30 days. No names or addresses.
> - **In your browser:** your sound setting and a copy of the site's public settings (name, colours, rooms).
>
> Lobby23 runs on Cloudflare, which carries every request. As shipped, Cloudflare's per-request logs are turned off. Cloudflare can restore a site's database to any moment in the past 30 days, so "removed" here means removed from the live site.

### After stage 2

> ## What is stored
>
> Lobby23 keeps as little as it can. Three parties hold something: this site, the sign-in service ({provider}), and Cloudflare, which the site runs on. The person who runs the site controls its Cloudflare account and could read anything the site stores.
>
> **Room chat and instant messages are not saved.** They exist only on the screens of the people present.
>
> **What this site stores**
>
> - **Your account:** the ID {provider} gives us for you, your email address as {provider} reports it, your screen name, whether you are a member or an owner, the date you joined, the date you accepted the rules, the date you ticked "I am 18 or older" if the site asks, and who invited you. Other members see your screen name and, for owners, a badge. Owners can see your email address.
> - **Signing in:** a record for each browser you are signed in on, removed after 30 days. We keep a fingerprint of it, not the real thing. There are no passwords here.
> - **Invites:** who made each one, when, and whether it was used. Removed 30 days after it is used or runs out.
> - **Limits:** how many times today you did things that are limited (for example making rooms). Removed the next day.
> - **Rooms people make:** the name, the topic and who the host is, until the room empties or is closed.
> - **Kicks and time-outs:** who was voted out or kicked from which room, and who voted, for between 10 minutes and 24 hours.
> - **Reports about names:** if someone reports a screen name or a room name, a copy of the name, who reported it and what the owner decided. Removed 90 days after it is closed.
> - **Daily totals:** how much the site used each day, for 30 days. No names.
> - **In your browser:** a sign-in cookie, a short-lived cookie while you are signing in, your sound setting and a copy of the site's public settings.
>
> We do not store your network address.
>
> **What {provider} holds.** You sign in through {provider}, a separate service. It holds your email address and its own record of your sign-ins, under its own rules. [On Kinde and Logto sites: it also sends you the sign-in code emails.] Signing out here does not sign you out there.
>
> **What Cloudflare holds.** Cloudflare carries every request to the site. As shipped, its per-request logs are off. Cloudflare can restore the site's database to any moment in the past 30 days, and the owner could ask it to. So when this page says "removed", it means removed from the live site; a recoverable copy can exist for up to 30 days more.
>
> **Deleting your account** removes everything in "What this site stores" from the live site: your account, email and lists at once, and the rest within minutes (at the latest the next day if the site has hit its daily limit; nothing of yours is shown meanwhile). What stays: your screen name is held for 30 days so nobody can pretend to be you; a name of yours that someone reported stays in that report until it is removed. Your record at {provider} is separate: [Google sites: remove this site under "connected apps" in your Google account.] [Other sites: the owner is shown your {provider} ID for up to 30 days so they can delete your record there; you can also ask them at {contact}.]

### After stage 3

Replace the "Room chat and instant messages are not saved" paragraph with:

> **Room chat and instant messages are held for {hold}, then erased.** They are held for one reason: so that a report can include the real lines. Nobody can browse them: not members, not moderators, and not the owner through the site. They are erased from the live site within 5 minutes after the time is up. (If the site hits its daily free limit, erasing waits until it is back, at the latest just after midnight UTC.)
>
> **If someone files a report,** up to 50 recent lines from that one room, or from that one conversation between the two of you, are copied into the report. Only someone who was in the room, or is one of the two people in the conversation, can do this. Moderators and owners can read reports. A report is removed 90 days after it is closed.

In "Your account" change "a member or an owner" to "a member, a moderator or an owner", and add: "Moderators can see the date you joined and who invited you, but not your email address." Replace the "Reports about names" bullet and add:

> - **Reports:** who reported whom, the reason, a short note, the copied lines or text, what was decided and by whom. Removed 90 days after closing.
> - **Suspensions:** who was suspended, why, from when to when, and by whom. Removed 90 days after the suspension ends. A suspension with no end date is kept until it is lifted.
> - **Activity log:** each thing a moderator or owner does (for example "closed a report"), without message text. Removed after 180 days.

Replace "What stays: …" in the "Deleting your account" paragraph with:

> Your lines in held chat are cut out within minutes. These things stay, for safety: your screen name, held for 30 days; anything of yours already copied into a report, marked "former member", until that report is removed (your own note on a report you filed is erased); if you were suspended, fingerprints of your {provider} ID and email with the reason and dates, until 90 days after the suspension ends (for a suspension with no end date that is never lifted, for as long as the site runs), so that deleting and rejoining does not undo it; and if you were a moderator or owner, your screen name on the activity log of what you did, for at most 180 days.

### After stage 4

Add:

> - **Buddy list and block list:** who is on yours, and when you added them. Only you can see your lists. People are not told when you add or block them.
> - **Who can see you online:** your choice of everyone, only people on your buddy list, or nobody.
> - **Away messages are not saved.** They last only while you are connected. If someone reports one, it is copied into the report.

### After stage 5

Add:

> - **Board posts and topics:** the title, the text, who wrote it and when, and whether it was edited or removed. They stay until you or a moderator remove them. Old versions are not kept. If someone reports a post or a title, it is copied into the report.

In the "Deleting your account" paragraph add after the first sentence:

> You choose what happens to your board posts: they stay, marked "former member", or they are deleted too (a topic you started that others replied to stays, with its title replaced by "(removed)").

### After stage 6

Add:

> - **Your profile and personal page:** the choices you made (layout, colours, badges) and the short texts you wrote. Everyone signed in can see them. If someone reports your profile, it is copied into the report.
