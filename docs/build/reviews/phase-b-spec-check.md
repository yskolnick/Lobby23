# Phase B spec check

By the spec-checker, 2026-12-28. Reviewed: `docs/build/PLAN.md`, `docs/build/DATA.md`, `docs/build/THREATS.md`, `docs/decisions/0001` to `0013`. Checked against `BUILD_RULES.md`, `DECISIONS-GATE1.md`, `docs/build/research/`, and the code.

**Labels.** **measured**: opened, run or recomputed. **inferred**: reasoned from what was read. When a contradiction is measured, both texts were read; its effect on a build is still inferred.

**Count:** 16 serious, 23 moderate, 14 minor.

**Late arrival.** `docs/build/research/cloudflare-facts-2.md` appeared in the working tree, uncommitted, during this check. Someone else wrote it. It agrees with my probes and is cited where it adds something. The reviewed documents were written without it.

**Local probe.** A throwaway Worker outside the repo (wrangler 4.147.0, `wrangler dev`). "Docs" means a developers.cloudflare.com page read today through a tool that summarises pages, so quotes should be checked by a scout before they go into a research file. Nothing ran on a real Cloudflare account.

## Serious

### 1. "Erased" and "removed at once" may be untrue for 30 days
- **Where:** DATA.md (whole file, README wording); 0007 "Not confirmed"; 0008 "Erase"; PLAN section 3.
- **Wrong:** Cloudflare's SQLite storage has point-in-time recovery. The docs say a database can be restored "to any point in time in the past 30 days", including data saved with `put()`. The plan treats this only as a stage 7 backup question. It also means an owner could restore erased chat, instant messages and deleted accounts.
- **Evidence:** docs, `durable-objects/api/sqlite-storage-api/`. DATA.md: "held for {hold}, then erased"; "removes all of this at once". The page does not say whether it applies on the free plan or can be turned off.
- **Also:** `cloudflare-facts-2.md` section 5 finds a new official export of the whole database, including held chat and emails, with a timestamp option reaching 30 days back. It rates recovery on the free plan "unclear, probably yes".
- **Label:** docs text measured; free-plan effect inferred.
- **Needs:** changed wording before Gate 2 and a THREATS row. A restore would also bring back deleted accounts.

### 2. Cloudflare's own logs can keep readable network addresses
- **Where:** DATA.md "Not stored in stage 2: network addresses in readable form"; README wording "your network address is not kept in readable form"; PLAN section 8 item 8; 0012 "Logs"; THREATS 5.9.
- **Wrong:** `wrangler.jsonc` has `"observability": { "enabled": true }`. Docs: each invocation is logged with request headers by default, and logs "can retain client IP addresses in headers such as `cf-connecting-ip`", for up to 7 days. The plan controls only our own log calls.
- **Evidence:** `wrangler.jsonc`; `research/cloudflare-limits.md` section 1 (logs on, 7 days); docs, `workers/observability/logs/workers-logs/`, which also gives the switch `invocation_logs = false`.
- **Label:** measured (config and docs); not seen in a live log.
- **Needs:** a stage 1 task to turn invocation logs off or to declare them. Turning them off may affect reading `CPU time` at the test deploy; check.

### 3. The 24-hour sign-up block after a suspension has no data to work from
- **Where:** THREATS 3.3; PLAN 3.4 and section 8 item 8; against DATA.md and 0004, 0005.
- **Wrong:** the defence blocks "the suspended member's last network address". No table or connection field ties an address to a member.
- **Evidence:** DATA.md, connection row: "Stage 2: holds member ID, session ID, room, send times. No address". 0004: "Nothing about the browser or network address is stored with a session." `limits` holds a scrambled address with no member ID.
- **Label:** measured.
- **Needs:** a declared field (what, how long, how deleted) or drop the defence.

### 4. The write meter does not survive normal sleep
- **Where:** 0011 rule 3; THREATS 5.2; PLAN risk 1.
- **Wrong:** the counter is saved "every 200 rows and at each alarm; after a crash it assumes 200 more". The object sleeps after 10 idle seconds and loses memory. On waking, it cannot tell sleep from a crash.
  - If it adds 200 on each wake, 400 wakes read as 80,000 rows ("saving") and 475 as 95,000 ("resting"). A quiet site would pause its own chat.
  - If it adds nothing, a site that writes under 200 rows per waking spell undercounts all day.
- **Evidence:** 80,000 / 200 = 400; 95,000 / 200 = 475. Sleep after 10 s: `cloudflare-limits.md` section 2.
- **Label:** arithmetic measured; behaviour inferred.
- **Needs:** a save rule that covers sleep, its write cost in the sums, and a test that sleeps the object many times.

### 5. Email limits are forgotten after 10 quiet seconds
- **Where:** 0011 rule 2; THREATS 5.7 and 1.1; DATA.md `limits`.
- **Wrong:** limits are "kept in memory while the object is awake and on the connection's attachment" and saved "only when someone is blocked". Sign-in requests have no connection. A stranger asking for a link every 15 seconds on a quiet site never reaches "3 an hour", so one victim could receive most of the day's emails. Daily limits on rooms, edits and buddy changes have the same hole when a member reconnects.
- **Evidence:** 0011 also says a slow trickle is "bounded by the per-day rows that are saved", but names no such rows. DATA.md says `limits` holds a "count", which conflicts with 0011.
- **Label:** contradiction measured; attack inferred.
- **Needs:** counts saved for sign-in limits, with their writes in the sums, and a test that sleeps the object between tries.

### 6. A stranger can write rows without limit through passkey sign-in
- **Where:** 0011 rule 1; THREATS 5.1; DATA.md `passkey_challenges`; 0002.
- **Wrong:** THREATS says "the only write a stranger can cause is a sent sign-in email". Starting a passkey sign-in stores a challenge, before anyone is known. 0011 sets no limit for it.
- **Evidence:** DATA.md: "member ID if known". `better-auth-trial.md`: own code wrote 1 row for passkey options. Adding its later delete makes at least 2, so about 50,000 requests use the whole day's writes, half the request allowance.
- **Label:** measured (rows, texts); attack inferred.
- **Needs:** a challenge that needs no row (for example a signed one, with only used ones stored), or a limit plus a site cap. Add this route to the 5.1 test.

### 7. As written, the first owner cannot join a fresh site
- **Where:** 0002 "Joining"; 0006 default `join.mode: invite`; THREATS 5.7, 1.12, 4.4; 0010.
- **Wrong:**
  - "A new email needs a valid invite unless the site is set to open", and on invite-only sites "an unknown email with no invite is sent nothing". A new site has no invites and no accounts, and no text exempts `OWNER_EMAIL`.
  - 0010 says after the first owner "roles change only through the site". THREATS 4.4 says changing the secret makes a new owner.
  - Nothing says whether an owner who stepped down becomes owner again at next sign-in while the secret still names them.
- **Label:** measured.
- **Needs:** an explicit exemption, one rule for when the secret grants ownership, and tests for both.

### 8. The one test deploy cannot check what depends on it, and stage 7 needs a second
- **Where:** PLAN section 5 (after 2.10), section 3; 0002, 0008, 0009, 0011; Gate 1 decision 8 ("Yes, once, in stage 2").
- **Wrong:**
  - The deploy is "after 2a", but Google (2.8) and passkeys (2.9) are built in 2b. The Google address check, the real Google sign-in (0009) and passkey processor time cannot happen then.
  - After 2a a deployed site has only Resend, because `test` is refused off localhost. An owner without a domain cannot sign in, so there is no sign-in to time.
  - PLAN section 3, 0008 and 0011 use the "dashboard after the stage 7 scripted day" for three facts. That is another real deploy. Nobody has agreed to it, it falls under rule 11, and sections 8 and 11 do not ask for it.
- **Label:** measured.
- **Needs:** move the deploy after 2b, state what it needs, and ask at Gate 2 about a stage 7 deploy or mark those facts as never confirmed.

### 9. Google and Resend on one email: the documents disagree on a takeover rule
- **Where:** 0002 ("Both ways lead to the same account, keyed by the email"; match "on email second"); PLAN section 11 question 3; against THREATS 1.8.
- **Wrong:** THREATS joins by email only for Gmail addresses or accounts that already used Google. A builder following 0002 opens the hole THREATS 1.8 closes, and the owner is asked to approve the wrong behaviour. Also unsettled:
  - THREATS 1.8 says Google vouches for Workspace addresses too, then does not allow them.
  - On a Google-only site, a member whose Google ID changed is told to prove the email by link, which does not exist there.
  - A non-Gmail `OWNER_EMAIL` on a Google-only site relies on the weaker check.
  - DATA.md stores the Google ID for when "its email changes", but nothing says what happens to our stored email.
- **Label:** measured.

### 10. Rule 3 is not met for room names, and barely for screen names, in stage 2
- **Where:** PLAN stage 2: "both can be reported as today, removed (owner removes the member; rooms close when empty)"; 0010; DATA.md `reports`.
- **Wrong:**
  - Today's report names a person in your current room. It cannot name a room, and nobody reads it: three votes cause a kick (`src/worker.js` 440-457).
  - Removing the host does not remove a room name or topic. DATA.md: "Host blanked; the room closes when empty as usual".
  - No later stage fixes this. The rights table has no "close or rename a room", and the report kinds do not include a room's name.
- **Label:** measured.
- **Needs:** a room-name report and a staff "close room" action. In stage 2, either something the owner can see, or an honest exception agreed at Gate 2.

### 11. A board topic's title survives "delete my posts" and has no report or removal path
- **Where:** DATA.md `topics` and `posts`; 0010; PLAN 5.1, 5.2.
- **Wrong:** a topic with other people's replies "stays with its first post shown as 'removed'". Its title (up to 100 characters of member text) is not mentioned. Gate 1 decision 6a allows only "former member" or "deleted too". 0010 lists "Remove a post", and reports cover a "post", never a title.
- **Label:** measured.

### 12. Three kicks suspend anyone, including the owner, and THREATS says they cannot
- **Where:** THREATS 3.5; PLAN 3.4; 0010; DATA.md `room_marks`.
- **Wrong:**
  - THREATS: the automatic kick "only locks someone out of one room for 15 minutes". In the code, three kicks in 24 hours is a 24-hour site ban (`src/worker.js` 335-346), and PLAN 3.4 turns that into a logged suspension.
  - Three accounts voting in three rooms could therefore suspend anyone. No text exempts staff, so the last owner could be locked out for a day despite 0010's "anyone but the last owner".
  - In stage 2 the ban has nowhere to live. `room_marks` kinds are "kick, strike, report-vote". Working it out from strikes ends it early, because the first strike lapses before 24 hours have passed since the third.
- **Label:** measured (code and texts); owner lock-out inferred.

### 13. At 95% of writes the erasing of held chat is not on the allowed list
- **Where:** 0011 table, "Only these still write: sign-in and sign-out ..., reports, staff actions, account deletion"; 0008.
- **Wrong:** the sweep and daily clean-up write rows but are not listed. If they stop, the "erased within 5 minutes" promise breaks. If they run, the reserve may be too small.
- **Evidence:** 5% is 5,000 rows. At the 24-hour hold up to 17,280 held rows can be waiting. At 15 minutes about 240, which fits. Also, if the real limit is passed the object cannot start, so nothing is erased until midnight UTC; no text says so.
- **Label:** measured.

### 14. The delete-account test cannot pass as written, and more is kept than declared
- **Where:** DATA.md "What account deletion does"; 0009; README wording "One thing stays".
- **The test:** it "searches every table for the member's ID, screen name and email". `held_names` keeps the screen name on purpose, as do a staff member's log lines. Other people's posts, held lines and evidence may contain the name as typed text. The test also cannot read the old key-value table by SQL.
- **Kept but not among the three carve-outs Gate 2 is asked about:**
  - the note a reporter wrote ("Kept with the report")
  - scrambled email and address in `limits`, for up to 24 hours; the key sits in the same database
  - the staff note on a suspension (only "email, reason and dates" are said to stay)
  - staff IDs on suspensions ("who set it", "by whom") when that staff member deletes: no rule given
  - a suspension "until lifted" never ends, so its scrambled email is kept for ever
- **Evidence:** Gate 1: "Deleted accounts: removed at once; screen name held 30 days". Probe: reading `_cf_KV` gave `SQLITE_AUTH`.
- **Label:** measured.
- **Needs:** a full list for the owner, and a test with a named list of allowed leftovers.

### 15. Filling in `address` breaks the site on the owner's own computer
- **Where:** 0006 (`address`, `signIn.methods`); 0004, 0005; PLAN stage 1 "done when".
- **Wrong:** `Origin` must equal `address`. With `https://chat.example.com` set, a page at `http://localhost:8787` is refused at `/ws` and every change. `test` sign-in must be "alone", so an owner who has set `resend` or `google` has no local sign-in. The stage 1 check fails for anyone who fills in the address.
- **Also:** the tests use room IDs such as `music` and `sports`. Once rooms come from `site.json`, an owner's own rooms fail `npm test`, which SETUP tells them to run.
- **Label:** measured (texts, tests); failure inferred.
- **Needs:** a localhost rule, and tests that use their own settings file.

### 16. A stolen session can leave a lasting way in
- **Where:** THREATS 1.5: "A thief's use ends at 'sign out everywhere', suspension or 30 idle days"; 0002.
- **Wrong:** a thief with a session can add their own passkey. "Sign out everywhere" deletes sessions, not passkeys. Neither adding a passkey nor deleting the account asks for fresh proof, and the member is not told.
- **Label:** inferred from texts read.
- **Needs:** recent proof of email before adding a passkey or deleting the account, a passkey step in "sign out everywhere", and a test.

## Moderate

17. **The held-chat ceiling is not a ceiling.** 0008: "at most 34,848 rows a day, however much is said". The sum is right for timed flushes: 17,280 x 2 + 288. But 0008 also flushes at 500 lines, on every report and on account deletion. 100 members at 5 lines per 5 seconds reach 500 lines in one window. PLAN section 2 and THREATS 5.2 repeat the claim. **measured**

18. **Deleting an account can cost more than the reserve.** Every held row with the member's lines is rewritten (up to 17,280 at a 24-hour hold), and all held rows must be read and parsed in one go. Posts add more: 2,000 posts at 3 rows each is 6,000, above the 5,000 reserve. "One transaction" conflicts with working "in slices" (0007, 0011). No sum covers this. `cloudflare-facts-2.md` section 6 says to design for 10 ms of processor time in the object, which makes one big rewrite riskier. **measured (sums)**

19. **The 5-second timer does add billed time.** 0008 says it "adds no billed time" because the object stays awake 10 seconds anyway. `cloudflare-limits.md` says an idle object able to hibernate "is not billed, even before it is evicted", and that `setTimeout` blocks hibernation. Worst case for the sample day: 5,000 flushes x 5 s x 0.128 = 3,200 GB-s, a quarter of the allowance. The 11,059 cap still holds, so the design stands; only the claim is wrong. `cloudflare-facts-2.md` section 4 confirms it. **measured**

20. **Two flushes can collide.** `ts` is the key. A report's flush in the same millisecond as another fails: the probe gave `UNIQUE constraint failed`. A `ts` key that is not an integer primary key also costs 2 rows per insert, not 1, which breaks the sums. **measured**

21. **A long hold gives little extra evidence on a busy site.** A report reads "at most 500 rows", newest first. At one flush per 5 seconds that is 42 minutes, even with a 24-hour hold. Owners are not told. **measured**

22. **No defence against using up rows read.** `cloudflare-limits.md` section 5: passing rows read *or* written stops the object starting. The meter counts writes only, no read limits are set, and THREATS section 5 has no row for it. At 60 rows a page, 83,333 board page views reach 5 million. **measured**

23. **Several member actions have no daily limit.** Not in 0011: revoking and remaking invites, blocks, adding and removing passkeys, passkey sign-in and sign-out. "One member at every limit writes about 500 rows a day" is therefore not a bound. **measured**

24. **Retries can use up the request limit.** 0011 says the browser "retries slowly" with no number. Today's code retries every 10 seconds at most (`public/app.js` 21-22): 8,640 a day per tab, so 12 open tabs pass 100,000. **measured**

25. **Refusing the handshake hides the reason.** 0005 answers `401`/`403` or "refused with a plain reason, no connection kept". A page cannot read the status of a failed WebSocket, so codes 4001 and 4003 never arrive and it keeps retrying. Today's code accepts, sends the reason, then closes. Also, suspension deletes sessions, so the handshake cannot recognise a suspended member. **inferred**

26. **No place for someone who has proven an email but not finished joining.** The link row is deleted on use, then the person picks a name, ticks the box and accepts the rules. DATA.md has no pending state. Unsettled: where the email is kept and for how long, when an invite counts as used, and what two people racing for one invite see. **measured (absence)**

27. **"3 unused invites per member" also binds the owner.** Filling the 50-member sample site would take many rounds of three. No exemption is given. Also `invites` stores "uses allowed" while THREATS 3.1 says one use. **measured**

28. **A suspended member cannot delete their account.** They cannot sign in, and deletion needs sign-in. No route is given. **measured**

29. **When an owner removes an account, who chooses about its posts?** DATA.md treats both kinds of deletion alike, but Gate 1 decision 6a gives the choice to the member. **measured**

30. **You cannot report someone after leaving the room, or after they leave.** 0008 needs the reporter in the room "now"; today's code also needs the target there. A kicked or driven-out victim cannot report lines that are still held. A report filed after the hold ends has no described state. **measured**

31. **A reported moderator can learn of it from the log.** Moderators read the activity log, which holds target name and report ID. 0010 only stops them opening the report. **measured**

32. **Stage 1 breaks rule 4.** DATA.md adds daily counters and a browser copy of the settings in stage 1, yet says the README section "stays as it is today". The later README text also omits the settings copy, the Google cookie and staff badges, and says "Other members see only your screen name". Moderators seeing the join date and who invited someone is not stated either. **measured**

33. **Resend's copy is not declared.** Each email, with the address and a working link, passes through Resend. DATA.md, the README text and THREATS do not say so, nor what Resend keeps. **measured (absence)**; what Resend keeps was not checked.

34. **The object's old key-value writes escape the meter.** 0011 counts SQL only. Today's object calls `storage.put` each time it wakes (`src/worker.js` 107) and on each report or kick, and stage 1 keeps that. Docs: `put()` is billed as rows written on SQLite objects. **measured (code, docs)**

35. **`rights.js` arrives too late.** PLAN section 6 says `can()` is among the things "built first", and THREATS 2.3 needs it from stage 2. The only task that creates it is 3.2. Stage 2 has an owner power. **measured**

36. **File ownership gaps and clashes.** **measured**
    - `index.js` in each feature folder is in no task. `src/auth/index.js` is needed by 2.8 and 2.9 side by side, `src/staff/index.js` by 3.2 and 3.3, `src/buddies/index.js` by 4.1 and 4.2.
    - 3.3 must hook `src/chat/lines.js`, `im.js` and `src/store/schedule.js`; none is listed. It also needs 3.2's log and rights but lists only 3.1.
    - 3.4 must change the sign-in files so suspended emails are refused; not listed.
    - 2.4 (name change, server B) touches names in `src/chat/`, which server A holds in 2.3.
    - 4.2 needs `src/staff/reports.js`; not listed. 5.2 (removal, lock) needs `src/boards/`, owned by 5.1.
    - In stage 1 nobody owns making `src/chat/` read rooms from settings, or the tests for 1.4 (`test/**` belongs to server B).
    - `index.html` and `main.js` are lead-only, yet 1.5 is mostly changes to them. The lead may not write feature code (BUILD_RULES).

37. **Stage 1's `Origin` check breaks the 11 tests that must pass "before and after".** The tests send no `Origin`; the probe received `null` from Node's `WebSocket`. Also, 0009 drops `TRUST_TEST_IP`, but none of its three replacement doors fakes a network address. Two present tests and the per-address limit tests need that. **measured**

38. **A lost alarm stops erasing.** Alarms retry up to 6 times (`cloudflare-limits.md`). Nothing says the object sets the alarm again when it starts. If a sweep fails for good on a quiet site, held chat stays. **inferred**

39. **Stage 7 has no "done when".** PLAN's stage 7 omits BUILD_RULES' "Every item in the release checklist has evidence beside it". Weak checks elsewhere: "a small fixed number" (THREATS 5.1), bare "Test" (2.5, 3.7), and "a member makes a page without writing code", which does not say what failure looks like. **measured**

## Minor

40. **Three "unconfirmed" facts can be closed.** Not backed by a research file, as the architect said, but: **measured**
    - **Rows written:** the probe reported 3 for an insert with two indexes and 1 for the delete, so index rows were not counted on delete locally. Docs: the value "is used for SQL billing". 0011 says "Not in our research", yet `own-sign-in-probe.js` already reads `rowsWritten`.
    - **`_headers`:** applied to static pages in `wrangler dev`. Docs: applied to static files, not to Worker replies.
    - **`transactionSync`:** a failed step left no row and no table. Docs say it rolls back.
    - `cloudflare-facts-2.md` now records all three; the records should cite it. Production is still unchecked.
    - It adds two traps for the specs: a call holding several SQL statements reports only the last one's rows, and an `async` function inside `transactionSync` is **not** rolled back. Web Crypto is async, so hashes must be made before a transaction starts.
41. **Resend's monthly cap is ignored.** 100 a day for 31 days is 3,100, above 3,000 a month (`email-services.md`). **measured**
42. **"Sessions: 30 days" became "30 days after last use",** which can go on for ever. It is not in PLAN section 8. Renewing the browser cookie is not described. **measured**
43. **Dropping bans at the stage 2 upgrade** is in 0007 but not in PLAN section 8, though section 7 says an upgrade "keeps existing data". The upgrade test ("old data is still there") would fail there. **measured**
44. **"Some lines may be missing"** (0008): after a crash the object has no way to know, so the message cannot be triggered or tested as written. **inferred**
45. **"Page loads never run the Worker"** (0013) is not quite true. There is no `favicon.ico`, and the probe showed that request reaching the Worker. **measured**
46. **"Setup refuses to deploy without" a contact** (0006): no setup step or task does this. An empty `address` on a deployed site is not refused either. **measured**
47. **Large text is not tested.** Section 7 asks for it. PLAN 1.6 and 0009 list 360 px, keyboard, reduced motion and axe only. A screen-reader pass is not named in any task. **measured**
48. **Two addresses for one site.** If a custom domain is added and `workers.dev` still answers, pages load there but every action is refused. No message is described. **inferred**
49. **0009 cites a two-job workflow** in `research/testing.md` section 4. That file shows one job, `server`. **measured**
50. **Passkey checks lost one item.** The scratch code requires the user-verified flag; 0002 and THREATS 1.9 require only user-present. The counter is stored but no check is described. **measured**
51. **Passkey timing:** 0002 says "under 1 ms", the trial measured 2.8 ms for a whole request. **measured**
52. **Hold time 0 still pauses chat at 95%,** though chat then writes nothing. **measured**
53. **Not described:** 3 connections per member against the 23-person cap and kicks; existing members when the owner later turns on adults-only or changes the rules; a member who needs to change their email; what a member sees when an email could not be sent. **measured (absence)**

## The sums, redone (measured)

| Figure | Plan | Mine | Note |
| --- | --- | --- | --- |
| Worker requests | about 2,300 | 2,310 | Agrees; leaves out favicon and retries |
| Object requests, each message counts | 22,600 | 22,599 | Agrees |
| Object requests, 20 to 1 | 3,600 | 3,599 | Agrees |
| Rows written, sample day | 11,600 | 11,558 | Agrees; leaves out meter saves needed for sleep (4), saved limits (5), and `put` on each wake until stage 2 (34) |
| Rows read | 100,000 | 101,000 | Agrees; leaves out the session check of each connection on wake (0005) |
| Awake time, one object | 11,059 | 11,059 | Agrees; the "no billed time" reason is wrong (19) |
| Held chat ceiling | 34,848 | 34,848 from timed flushes | Not a true ceiling (17) |
| Storage after a year | 75 MB | 73 MB | Agrees |
| Agent runs; tokens | 112-178; 23-46 M | Same | Agrees |

## Rule 3, by kind of text

| Text | Reported | Removed | Deleted | Verdict |
| --- | --- | --- | --- | --- |
| Screen name (stage 2) | Kick vote only; nobody reads it | Owner removes the member | Yes | Weak (10) |
| Room name, topic (stage 2) | No | Only when empty | Host blanked, text stays | **Fails** (10) |
| Held chat and instant messages (3) | Yes | Sweep | Yes | Holds, subject to 1, 13, 30 |
| Report note (3) | Staff only | After 90 days | **Kept when its writer deletes** | Undeclared (14) |
| Away message (4) | Yes | Yes | Not stored | Holds |
| Board post (5) | Yes | Yes | Yes | Holds |
| Topic title (5) | No | Not stated | **Not stated** | **Fails** (11) |
| Profile (6) | Yes | Yes | In DATA.md, but not named in task 6.1 | Holds |

## Checked and found sound

- Every existing file the documents name is there. The rest are files to be built. `LATER.md` does not exist yet, as PLAN says. There are no web links in the reviewed files.
- Retention times match Gate 1, apart from 14 and 42.
- BUILD_RULES section 5: every required attack and decision record is present.
- Better Auth figures in 0003 match the trial report.
- The first-owner race, invite reuse, sessions ending on suspension, and the last owner deleting their account each have a rule and a test. Eviction mid-batch is stated as up to 5 seconds of loss.
- Present tests: 11 of 11 pass on a copy of the repo.

## Not checked

- Anything on a real Cloudflare account, GitHub Actions, Resend or Google.
- Whether 30-day recovery applies on the free plan or can be turned off.
- Whether real logs show `cf-connecting-ip` for this Worker.
- How a browser reports a refused WebSocket (25): reasoned, not run.
- LOOK.md was read for context only; it was not in scope.
