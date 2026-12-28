# Lobby23: everything that is stored

Covers all seven stages. Retention times are the owner's Gate 1 decisions (`DECISIONS-GATE1.md` 6 and 6a). Storage is the one object's SQLite database (decision record 0001). Any change here must change the README section "What is stored" and matching on-screen text in the same pull request (rule 4).

**Read this first**

- "Who can see" means through the site. The person who runs a site controls its Cloudflare account and could read the database directly. Members are told this.
- "Staff" means moderators and owners. "Owner" means owners only.
- "Lapsed" rows are removed by the daily clean-up, so they can outlive their time by up to 24 hours. Held chat lines are the exception: they go within 5 minutes (0008).
- "On deletion" means when the member deletes their account, or an owner removes it. Deletion is one transaction and happens at once.
- Sign-in is our own code (0003), so the sign-in tables hold exactly what is listed here and nothing a library adds.
- Table and field names are for builders; the stage specs fix the final names.
- Times not set at Gate 1 are proposals for Gate 2: sign-in link 15 minutes, passkey challenge 5 minutes, invites good for 7 days and their record removed 30 days later, daily totals 30 days, one screen-name change per 30 days, an unhandled report closing itself after 90 days.

## Today (before stage 1)

| Key | Field | Why | Who can see | Kept | What becomes of it |
| --- | --- | --- | --- | --- | --- |
| `userRooms` | room ID, name, topic, **host's network address** | Member-made rooms; host may kick | Name and topic: everyone. Address: nobody | Until the room empties | Stage 2: value deleted; replaced by `user_rooms` tied to a member, no address |
| `mod` | **network addresses** with kick times per room, strike times, ban end times; reports: room, reported screen name, reporter's address, time | Report-to-kick, lock-outs, 24-hour bans | Nobody | 10 min (reports), 15 min (kicks), 24 h (strikes, bans); cleared on next save | Stage 2: value deleted; replaced by `room_marks` tied to members |
| On each connection | screen name, room, network address, recent send times | Run the chat; survive sleep | Name: everyone | Until disconnect | Stage 2: holds member ID, session ID, room, send times. No address |
| Browser `localStorage` | `lobby23-sound` on/off | Remember the sound choice | That browser | Until cleared | Stays. Stage 1 adds a copy of the public settings; stage 4 adds per-buddy sound choices |

Chat lines and instant messages are not stored today.

## Stage 1: Kit

| Table | Field | Why | Who can see | Kept | On deletion |
| --- | --- | --- | --- | --- | --- |
| `meta` | `schema_version` | Upgrades (0007) | Nobody | Always | Not personal |
| `counters` | day, name, number (rows written, requests, chat messages; from stage 2 emails sent, new accounts) | Stay inside the free plan (0011) | Staff, as totals | 30 days | Not personal |

## Stage 2: Accounts

| Table | Field | Why | Who can see | Kept | On deletion |
| --- | --- | --- | --- | --- | --- |
| `meta` | a random site key | Scramble network addresses and emails used in limits so they are not stored readable | Nobody | Always | Not personal |
| `members` | member ID (random) | Tie everything together | Nobody (internal) | Until deletion | Row deleted |
| | email, lower case | Sign-in and recovery; the proof Gate 1 requires | The member; owner. Not moderators | Until deletion | Deleted |
| | Google user ID, if Google was used | Recognise the same Google account if its email changes | Nobody | Until deletion | Deleted |
| | screen name, and its lower-case form | Shown in rooms; must be unique | Everyone signed in | Until deletion or change | Deleted; name goes to `held_names` |
| | date the name last changed | Allow one change every 30 days | The member | Until deletion | Deleted |
| | role: member or owner (moderator from stage 3) | Rights (0010) | Everyone signed in sees staff badges | Until deletion | Deleted |
| | date joined | Staff judgement of new accounts | The member; staff | Until deletion | Deleted |
| | date "I am 18 or older" was ticked, if the site asks | Show the box was ticked | The member; owner | Until deletion | Deleted |
| | date rules were accepted | Show the rules were accepted | The member; owner | Until deletion | Deleted |
| | invited by (member ID) | Trace invite abuse | Staff | Until deletion of either member | Deleted; on the inviter's deletion this is blanked on those they invited |
| `held_names` | lower-case screen name, until-date | Stop someone posing as a member who just left or renamed | Nobody; the name simply cannot be taken | 30 days | This is the one trace a deletion leaves on purpose |
| `sessions` | hash of the session token | Know the browser is signed in (0004) | Nobody | 30 days after last use | Deleted |
| | member ID, date made, day last used, how they signed in (link, Google, passkey) | Expiry; sign out everywhere | The member sees a count | Same | Deleted |
| `sign_in_links` | hash of the link token | One-time emailed link | Nobody | 15 minutes, or until used | Deleted |
| | email typed, invite used (if any), expiry | Know whom the link is for | Nobody | Same | Deleted (matched by email) |
| `passkeys` | credential ID, public key, use counter, backed-up flag, transports | Check a passkey sign-in | Nobody | Until the member removes it | Deleted |
| | name the member gave it, date added, day last used | Let the member tell passkeys apart | The member | Same | Deleted |
| `passkey_challenges` | hash of a random challenge, member ID if known, expiry | A challenge must work once | Nobody | 5 minutes | Deleted |
| `invites` | hash of the invite code | The invite link | Nobody | 30 days after it is used up, revoked or lapsed | Unused ones deleted; used ones keep no link to the maker |
| | made by, date made, expiry (7 days), uses allowed and used, revoked date | Limits, tracing, revoking | The maker; staff | Same | As above |
| `limits` | scrambled network address or scrambled email, kind, count or blocked-until | Limits on sign-in tries, links and sign-ups | Nobody | 24 hours | Lapses; cannot be traced to the member without the site key |
| `user_rooms` | room ID, name, topic, host member ID | Member-made rooms | Name, topic, host name: everyone signed in | Until the room empties | Host blanked; the room closes when empty as usual |
| `room_marks` | member ID, room, kind (kick, strike, report-vote with the reporter's member ID), time | Report-to-kick and lock-outs, as today but per member | Nobody | 10 min, 15 min, 24 h as today | Deleted, both as target and as reporter |
| Cookie `__Host-lobby23` (browser) | session token | Stay signed in | Only sent to the site; scripts cannot read it | 30 days after last use | Removed on sign-out and deletion |
| Cookie `__Host-lobby23-g` (browser) | random values for a Google sign-in | Check the return from Google | Same | 10 minutes | Lapses |

Not stored in stage 2: network addresses in readable form, browser details, chat lines, instant messages, last-seen times.

## Stage 3: Owner tools

| Table | Field | Why | Who can see | Kept | On deletion |
| --- | --- | --- | --- | --- | --- |
| `held_lines` | flush time; a list of lines, each with: time, kind (room or instant message), room ID or the two member IDs, sender's member ID, sender's name as shown, text as delivered | So a report can carry real lines (Gate 1 decision 3; 0008) | **Nobody.** No screen or request shows them. Only the report action copies from them | `chat.holdMinutes` (default 15, at most 1,440), erased within 5 minutes after. 0 means never written | The member's own lines are cut out at once. In two-person conversations with them, their ID is blanked on the other person's lines, which lapse as usual |
| `reports` | report ID, date, kind (room, instant message; later away message, post, profile), where (room or topic) | The report itself | Staff. A moderator cannot open a report about themselves | 90 days after closing. One left open 90 days closes itself as "not reviewed" | See the note below |
| | reporter's member ID and name | Follow up; spot false reporting | Staff | Same | Reporter deletes: blanked to "former member" |
| | reported member's ID and name | Act on it | Staff | Same | Reported deletes: ID blanked, name becomes "former member" |
| | reason picked, and a note of up to 500 characters | Tell staff what happened | Staff | Same | Kept with the report |
| | evidence: up to 50 copied lines (time, name as shown, text) or the copied post, profile or away text | Verified evidence | Staff; each opening is logged | Same | **Kept until the report lapses**, names changed to "former member" (Gate 2 question 1) |
| | status, outcome, who handled it, date closed | Track the work | Staff | Same | Handler deletes: name kept as text (see `activity_log`) |
| `suspensions` | member ID, scrambled email, who set it, reason picked and note, start, end (or "until lifted"), lifted date and by whom, report ID | Enforce it; stop the same email rejoining | The member sees reason and end date; staff see all | 90 days after it ends or is lifted | Account data goes; **the scrambled email, reason and dates stay** for the time left, so deleting and rejoining does not undo a suspension |
| `activity_log` | date, action, staff member's ID and screen name, target's ID and name, report ID, short detail (never message text) | Owner oversight; answer to a rogue moderator | Staff | 180 days | Target deletes: target blanked to "former member". Staff member deletes: ID blanked, **screen name kept** until the line lapses (Gate 2 question 1) |
| `members` | role may now be moderator | Rights | Everyone signed in sees badges | Until deletion | Deleted |

**Carve-outs when an account is deleted.** Three things outlive the account, each for a safety reason: text the member wrote that was already copied into a report (up to 90 days after the report closes), the scrambled email on a suspension (up to 90 days after it ends), and a staff member's screen name on their own log lines (up to 180 days). The delete-account screen and the README say so. If the owner says no at Gate 2, these are erased at deletion instead and THREATS.md notes the gap.

## Stage 4: Buddies

| Table | Field | Why | Who can see | Kept | On deletion |
| --- | --- | --- | --- | --- | --- |
| `buddies` | owner member ID, buddy member ID, date added | The buddy list | Only the list's owner. Being on someone's list is not shown to you | Until removed | Deleted in both directions |
| `blocks` | blocker member ID, blocked member ID, date | Stop messages and hide presence | Only the blocker. The blocked person is not told | Until removed | Deleted in both directions |
| `members` | who may see that I am online: everyone, only people on my list, nobody | Limit watching | The member | Until deletion | Deleted |
| On the connection only | online, away flag, away message (up to 200 characters) | Presence | Those allowed to see the member online | Until disconnect; never in the database | Gone when the connection closes |
| Browser `localStorage` | sound choices | Door sounds | That browser | Until cleared | Not on the server |

An away message can be reported; the report copies it into `reports` evidence at that moment.

## Stage 5: Boards

| Table | Field | Why | Who can see | Kept | On deletion |
| --- | --- | --- | --- | --- | --- |
| `topics` | topic ID, board ID, title (up to 100 characters), author member ID, date, date of last reply, reply count, locked flag | Lists of topics | Everyone signed in | Until removed | Member chooses (Gate 1 decision 6a): **keep**: author blanked, shown as "former member"; **delete**: see `posts` |
| `posts` | post ID, topic ID, author member ID, text (up to 5,000 characters), date | The post | Everyone signed in | Until removed by the author or staff | **Keep**: author blanked, shown as "former member". **Delete**: text erased and row removed; a topic they started that has other people's replies stays with its first post shown as "removed" |
| | date edited | Show "edited" | Everyone signed in | With the post | With the post |
| | removed date, removed by (author or staff) | Show "removed"; oversight | Everyone sees "removed"; who did it: staff | Marker stays while the topic does | Marker stays; names blanked |

Earlier versions of an edited post are not kept. When a post is removed its text is erased at once; a copy exists only if a report had already copied it.

## Stage 6: Profiles

| Table | Field | Why | Who can see | Kept | On deletion |
| --- | --- | --- | --- | --- | --- |
| `profiles` | member ID; picks from fixed lists (layout, colour set, pattern, badges) stored as IDs | The profile and personal page | Everyone signed in | Until changed | Deleted |
| | short text boxes (for example "about me", up to 500 characters; a few one-line favourites) | Same | Everyone signed in | Until changed or cleared by staff | Deleted |
| | date last changed | Limit how often it changes | The member; staff | Same | Deleted |

A profile can be reported (copied into the report) and cleared by staff.

## Stage 7

No new stored data. The owner export (if built) is a file the owner downloads; the site keeps no copy.

## What account deletion does, in one list

Deleted at once: member row, sessions, passkeys and challenges, sign-in links for that email, unused invites, buddy and block rows in both directions, room marks, profile, own lines in held chat, board posts if the member chose that. Blanked to "former member": kept posts, hosted rooms, reports, log lines about them, "invited by" on others. Left on purpose: the held screen name (30 days) and the three carve-outs above. The test in each stage deletes an account and then searches every table for the member's ID, screen name and email.

## README "What is stored" wording

Stage 1 changes nothing members can see; the section stays as it is today except that "AOL" wording elsewhere in the README goes. From stage 2 it reads as below. `{hold}` is replaced on screen by the site's real setting; the README of the kit says "15 minutes unless the site's owner changed it".

### After stage 2

> ## What is stored
>
> Lobby23 keeps as little as it can. The person who runs a site controls the Cloudflare account it runs on and could read anything listed here.
>
> **Room chat and instant messages are not saved.** They exist only on the screens of the people present.
>
> - **Your account:** your email address, your screen name, whether you are a member or the owner, the date you joined, the date you accepted the rules, the date you ticked "I am 18 or older" if the site asks, and who invited you. Other members see only your screen name. The owner can see your email address.
> - **Signing in:** a record for each browser you are signed in on, removed 30 days after you last used it. An emailed sign-in link is remembered for 15 minutes. If you use Google, the ID Google gives us for you. If you add a passkey, its public half and the name you gave it. We keep fingerprints (hashes) of links and sign-in records, not the real things, and we never see a password because there are none.
> - **Invites:** who made each one, when, and whether it was used. Removed 30 days after it is used or runs out.
> - **Limits:** to slow down abuse we count sign-in tries by network address and email for 24 hours. These are scrambled before they are stored; your network address is not kept in readable form.
> - **Rooms people make:** the name, the topic and who the host is, until the room empties.
> - **Kicks and strikes:** who was reported or kicked from which room, and by whom, for between 10 minutes and 24 hours.
> - **Daily totals:** how many emails and database writes the site used each day, for 30 days. No names.
> - **In your browser:** one sign-in cookie, and your sound setting.
>
> **Deleting your account** removes all of this at once. One thing stays: your screen name is held for 30 days so nobody can pretend to be you, and then it is free again.

### After stage 3

Replace the "Room chat and instant messages are not saved" paragraph with:

> **Room chat and instant messages are held for {hold}, then erased.** They are held for one reason: so that a report can include the real lines. Nobody can browse them, not members, not moderators, and not the owner through the site. They are erased within 5 minutes after the time is up.
>
> **If someone files a report,** up to 50 recent lines from that one room, or from that one conversation between the two of you, are copied into the report. Only someone who was in the room or the conversation can do this. Moderators and the owner can read reports. A report is removed 90 days after it is closed.

In "Your account", change "a member or the owner" to "a member, a moderator or the owner". Add these bullets:

> - **Reports:** who reported whom, the reason, a short note, the copied lines, what was decided and by whom. Removed 90 days after closing.
> - **Suspensions:** who was suspended, why, from when to when, and by whom. Removed 90 days after the suspension ends.
> - **Activity log:** each thing a moderator or owner does (for example "closed a report", "suspended a member"), without message text. Removed after 180 days.

Replace the "Deleting your account" paragraph with:

> **Deleting your account** removes all of this at once, including your lines in held chat. These things stay, for safety: your screen name is held for 30 days so nobody can pretend to be you; lines you wrote that were already copied into a report stay with that report, marked "former member", until it is removed; if you were suspended, a scrambled form of your email stays until 90 days after the suspension ends, so that deleting and rejoining does not undo it; and if you were a moderator, your screen name stays on the log of what you did for up to 180 days.

### After stage 4

Add these bullets:

> - **Buddy list and block list:** who is on yours, and when you added them. Only you can see your lists. People are not told when you add or block them.
> - **Who can see you online:** your choice of everyone, only people on your buddy list, or nobody.
> - **Away messages are not saved.** They last only while you are connected. If someone reports one, it is copied into the report.

### After stage 5

Add this bullet:

> - **Board posts:** the title, the text, who wrote it and when, and whether it was edited or removed. Posts stay until you or a moderator remove them. Old versions of an edited post are not kept, and a removed post's text is erased. If someone reports a post, it is copied into the report.

In the "Deleting your account" paragraph, after the first sentence add:

> You choose what happens to your board posts: they stay, marked "former member", or they are deleted too.

### After stage 6

Add this bullet:

> - **Your profile and personal page:** the choices you made (layout, colours, badges) and the short texts you wrote. Everyone signed in can see them. If someone reports your profile, it is copied into the report.
