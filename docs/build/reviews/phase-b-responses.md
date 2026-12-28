# Phase B spec check: responses

By the architect, 2026-12-28. One line per finding in `phase-b-spec-check.md`. "Fixed" names where. Records are `docs/decisions/00NN`. The owner's sign-in ruling (no hand-written sign-in code; provider chosen per site; `openid-client`; no email sent by us; no passkeys of ours) changed the shape of findings 5, 6, 7, 9 and 16; each was re-derived, not dropped.

## Serious

1. **Fixed.** "Removed" now means removed from the live site; 30-day recovery and export stated in DATA.md (top, README wording for stages 1 to 3), 0001, 0007, 0008; THREATS 2.8; a test forbids the restore calls. Free-plan status is checked at the stage 2 deploy (PLAN section 4, item 5).
2. **Fixed.** Stage 1 turns Cloudflare's request logs off (0012 "Logs"; PLAN stage 1 lead row); DATA.md and README say what Cloudflare may keep; THREATS 2.9. The throwaway test Worker turns them on to read processor time. The switch's exact spelling is flagged for a scout.
3. **Fixed by dropping the defence.** No address block exists; our code stores and uses no network address from stage 2 (0005, DATA.md, THREATS 3.3, PLAN section 9 item 8). Bans are by provider ID and email fingerprint.
4. **Fixed.** Meter saves at 200 unsaved rows or 30 seconds after the first unsaved write, on a one-shot timer, so the object never sleeps with unsaved counts; nothing is guessed on wake; cost (at most 2,880 rows a day) is in the sums; many-sleeps test added (0011 rule 4; 0009; THREATS 5.2; PLAN section 3).
5. **Fixed (re-derived).** We send no email, so email limits are gone. The general hole remains real: daily limits are now stored rows that survive sleep, with their writes counted, and a test sleeps the object between tries (0011 rule 3; DATA.md `limits`; THREATS 3.2).
6. **Fixed (re-derived).** No passkey challenges exist. The same class of hole was checked for the new flow: starting a sign-in writes nothing (values live in a cookie) and a stranger cannot reach the object; the 5.1 test now expects the counter unchanged on every stranger-reachable route (0002, 0011 rule 1, THREATS 5.1).
7. **Fixed.** `OWNER_EMAIL` exempts from the invite rule; one rule for when the secret grants ownership (at any sign-in with that verified email); that person cannot step down while named; tests for each (0002 "The owner"; 0010; THREATS 1.12, 4.4).
8. **Fixed.** Stage 2 is one pull request again; the deploy comes after all of it, needs a registered provider, and has a numbered list of what it measures; the stage 7 deploy and the provider choice are Gate 2 questions 2 and 3 (PLAN sections 4, 12).
9. **Fixed (re-derived).** One provider per site; accounts keyed on issuer + subject, never joined by email; `email_verified` must be exactly true; the stored email is refreshed from the provider. The only email match left is the owner-switched provider move, a Gate 2 question (0002; THREATS 1.3 to 1.6; PLAN question 7).
10. **Fixed.** Stage 2 gains simple reports for screen names and room names, an owner's list, "close room" and "remove member" (0010 table; DATA.md `reports` stage 2; PLAN 2.5 and rule 3 note; THREATS 3.7).
11. **Fixed.** Topic titles can be reported and removed by staff; "delete my posts" deletes the topic or replaces its title with "(removed)" (DATA.md `topics`; 0010; PLAN 5.2; README stage 5 wording).
12. **Fixed.** Staff cannot be kicked or timed out, so the only owner cannot be locked out; the 24-hour time-out is its own row with an end time in stage 2 and a logged, liftable suspension from stage 3; THREATS 3.5 now states the real rule and its residual (0010; DATA.md `room_marks`; PLAN 3.3).
13. **Fixed.** Erasing held chat, clean-up and jobs are on the always-allowed list; the reserve is 5,000 rows plus the held-chat backlog; the hold cap of 2 hours keeps that backlog near 1,440; "nothing is erased while the object cannot start" is stated (0011 rule 4; 0008; DATA.md).
14. **Fixed.** DATA.md has a numbered list of allowed leftovers and the test passes only against that list, reading key-value storage through the harness (0009). The reporter's note is now erased; limit rows are per member and deleted; staff IDs on suspensions are blanked with the name kept; endless suspensions are declared. Leftovers 2 to 5 are Gate 2 questions 4 and 5.
15. **Fixed.** `Origin` rule has a localhost case; local sign-in uses the mock provider whatever `site.json` names; tests use `test/site.json` (0006; 0009; PLAN 1.2, 1.3).
16. **Fixed (re-derived).** No passkeys, so no lasting credential can be added with a stolen session; account deletion needs a fresh trip through the provider; THREATS 1.7 corrected.

## Moderate

17. **Fixed.** Only the timer and a 200-line cap flush; reports and deletions read the buffer instead. The "ceiling" is now a formula (2 × (17,280 + lines ÷ 200) + 288) and called near-constant, not absolute (0008; PLAN section 3; THREATS 5.2).
18. **Fixed.** Deletion is a first transaction (identity gone, posts hidden) plus a job in slices, allowed when resting; hold cap bounds held rows at about 1,440 (0011 rule 5; 0008; DATA.md; THREATS 5.8 test with 2,000 posts).
19. **Fixed.** 0008 now says the timer is billed and gives the 3,200 GB-s worst case; PLAN section 3 and THREATS 5.6 agree.
20. **Fixed.** Key is `id INTEGER PRIMARY KEY` set to the flush time, bumped past the last used; one row per insert (0008).
21. **Fixed.** Hold capped at 2 hours and a report looks back over the whole hold (0008; 0006; Gate 2 question 6).
22. **Fixed.** The meter counts rows read, with cut-offs at 80% and 95%, page size 20 and 600 pages a day per member (0011; 0006 `limits.dailyRowsRead`; THREATS 5.3).
23. **Fixed.** Every writing action must register a daily cap, a test fails if one has none; invites, blocks and sign-ins have caps (0011 rule 3).
24. **Fixed.** Back-off 2 seconds doubling to 5 minutes, 15 minutes when resting; about 290 requests a day for a failing tab (0005; THREATS 5.4; PLAN 1.6).
25. **Fixed.** The connection is accepted, told why, then closed with 4001; the Worker does this itself when there is no cookie; a suspended member sees "signed out" and gets the notice at sign-in (0005).
26. **Fixed.** No pending state exists: join answers travel in the 10-minute sign-in cookie and the member row is made in one transaction at the callback; the invite counts then; the loser of a race is told (0002 "Joining"; 0004; DATA.md cookie row).
27. **Fixed.** Staff may hold 20 unused invites; every invite is one use; "uses allowed" removed (0011; DATA.md; THREATS 3.1).
28. **Fixed.** The suspension notice has "delete my account", which runs the provider proof again (0002).
29. **Fixed.** Owner removal keeps posts as "former member" unless the owner chooses to delete them; the member's own choice applies only to their own deletion (0010).
30. **Fixed.** A room can be reported by someone in it or who left or was kicked within the hold time; the target need not be present; a late report is filed with "no lines were held" (0008 "Reading"; THREATS 2.5).
31. **Fixed.** Reports and log lines about staff are visible to owners only (0010; DATA.md).
32. **Fixed.** README wording for stage 1 added; later wording now mentions the settings copy, the sign-in cookie, badges and what moderators see (DATA.md).
33. **Fixed (re-derived).** Resend is gone; DATA.md and the README now say which company holds what for each provider preset and that its backups are outside our times.
34. **Fixed.** Stage 1 moves rooms and marks out of key-value storage, so every write goes through the meter; `setAlarm` is counted by hand (0007 step 1; 0011 rule 2; PLAN 1.4).
35. **Fixed.** `rights.js` is created in stage 1 (0010; PLAN 1.4).
36. **Fixed.** `index.js` files are lead-only; hub events replace cross-folder edits; every remaining cross-folder file is named in its task; `index.html` and `main.js` belong to the web-builder; each builder owns its own test files (0013; PLAN sections 5, 6).
37. **Fixed.** The 11 tests keep their checks and connect through a helper that sends `Origin`; `TRUST_TEST_IP` stays through stage 1 and goes in stage 2 with address rules (0009; PLAN 1.2). Whether Node sends a custom `Origin` is flagged, with a fallback.
38. **Fixed.** The object re-arms its alarm on every start if anything is due (0011; 0008; THREATS 5.9).
39. **Fixed.** Every stage, including 7, has a "done when" that says what failing looks like; THREATS 5.1, 2.5 and 3.7 tests are now specific (PLAN section 6; THREATS).

## Minor

40. **Fixed.** 0001, 0007, 0011 and 0012 cite `cloudflare-facts-2.md`; the two traps (one statement per call; no `async` in `transactionSync`) are rules in 0011 and 0004.
41. **Fixed.** No email is sent by us.
42. **Fixed.** Sessions last a fixed 30 days from sign-in; listed in PLAN section 9 (0004).
43. **Fixed.** Listed in PLAN section 9 item 9; the upgrade test uses a named list of what must survive (0007).
44. **Fixed.** The untestable message is removed; the 5-second loss is a stated limit (0008).
45. **Fixed.** A favicon file is added (0013; PLAN 1.6).
46. **Fixed.** No "refuses to deploy": an unfinished setup answers "setup is not finished" on every server route (0006).
47. **Fixed.** 200% text is in browser tests; a screen-reader pass is in each experience review and task 7.3 (0009; PLAN).
48. **Fixed.** A page viewed at the wrong address shows "This site lives at…" (0006; PLAN 1.6).
49. **Fixed.** 0009 now says the research shows one job and we add a second.
50. **Fixed.** No passkey code of ours.
51. **Fixed.** The figure is gone with passkeys; sign-in timing now cites 3.1 to 3.8 ms for start plus callback (0002).
52. **Fixed.** With hold 0 chat does not pause (0011).
53. **Fixed.** Connections against the 23 cap and kicks (0005); adults-only and rules changes (0006 `rulesVersion`, `join.adultsOnly`); email changes follow the provider (0002); "email could not be sent" no longer applies.

## Stands, or only partly closed

- **1, 2, 8:** what Cloudflare really keeps on a free account can only be seen on a real deploy. The wording assumes the worse case until then.
- **3 / THREATS 3.3:** with no addresses, a banned person with a fresh provider account and a willing inviter can return. Stated as a residual; the invite trail is the answer.
- **12 / THREATS 3.5:** three colluding members can still time out an ordinary member for a day. It stands because it is today's behaviour and gives rooms a remedy when no staff are online; staff can lift it and see who voted.
- **9:** the provider move matches on email. It stands as an owner-switched exception and is Gate 2 question 7.
- **37:** depends on Node accepting an `Origin` header; first thing tried in stage 1.

## Second spec check (findings 101 onward)

| # | Answer | Where |
| --- | --- | --- |
| 101 | Fixed. No email grants anything. The owner role is claimed with a one-time setup code (Worker secret `OWNER_SETUP_CODE`), then belongs to the account by issuer + subject; `OWNER_EMAIL` is gone. The provider move is dropped from 1.0. Gate 2 question 7 states the risk; question 8 asks about the setup code | 0002, 0006, 0010, THREATS 1.4, 1.5, 1.12, 4.4, PLAN 12 |
| 102 | Fixed. Sign-in keys and secrets count as unfinished only from stage 2; stage 1 has a test with the default file on a non-local host | 0006, PLAN 1.3, 2.2 |
| 103 | Fixed in design, part open. The deleted account is the one just proven and must equal the session's member; `max_age` of 5 minutes is passed to the library where supported; the posts choice is in the cookie. Google cannot force a fresh sign-in: stated as a residual and told to the owner. Per-preset support is a stage 2 item | 0002, 0004, DATA.md, THREATS 1.7, PLAN 13 |
| 104 | Fixed. Page limits are kept in memory and write nothing. Sample day about 13,500 rows; one member at every cap about 900 | 0011, PLAN 3 |
| 105 | Fixed. The save's own row does not count as unsaved, so no new timer; test that the object sleeps. Reads are an estimate, low by at most 17%, with cut-offs moved to 60% and 75%. Most saves in a day: 3,380 | 0011, THREATS 5.3, PLAN 3 |
| 106 | Fixed. Sign-ins are counted in a stored limit row | 0004, 0011 |
| 107 | Fixed. The callback is the one named GET exception, guarded by the sign-in cookie and matching `state`; the test names it | 0002, 0004, THREATS 2.1 |
| 108 | Fixed in outline: one `notice.html` and a table of cases. Exact codes and wording: stage 2 spec | 0002, 0013, PLAN 13 |
| 109 | Fixed in outline: the mock is started with a hook that sets a chosen pretend person with a verified email; a local "sign in as" list. The mechanism is the first thing stage 2 settles | 0002, 0009, PLAN 2.2, 13 |
| 110 | Fixed. One answer: deletion jobs run while resting and stop only in the day's last 1,000 rows | 0011, DATA.md, THREATS 5.8 |
| 111 | Partly. Join and leave times are now on the connection. Reporting after leaving works only while connected: stated as a limit, to be confirmed in the stage 3 spec | 0005, DATA.md, PLAN 13 |
| 112 | Gone with the provider move | 0002 |
| 113 | Fixed. Staff names stay only on the activity log, at most 180 days; on reports and suspensions they become "former staff". README wording and question 4 give each time, including "as long as the site runs" for an unlifted suspension | DATA.md, PLAN 12 |
| 114 | Fixed. Row for a timed-out member; an owner can lift it in stage 2; the stage 2 rejoin gap is stated. Screens: stage 2 spec | 0005, 0010, THREATS 3.5, PLAN 13 |
| 115 | Fixed. Caps added for votes, kicks, own-post removal, staff actions, setup-code tries; the first server task of each stage owns rights and caps | 0010, 0011, PLAN 2.1, 3.1, 13 |
| 116 | Fixed. The first transaction touches only rows keyed by the member; blanking in reports and logs is in the job | 0011, DATA.md, THREATS 5.8 |
| 117 | Fixed. Wording corrected; both made-up-cookie cases are in the 5.1 test | 0011, THREATS 5.1 |
| 118 | Fixed. The row ceiling may not be set below 40,000 (reads 1,000,000), so the cut-offs keep their order | 0006, 0011 |
| 119 | Fixed. Emails are stored and fingerprinted lower-cased and trimmed; no email comparison grants anything now | 0002, DATA.md |
| 120 | Fixed. "Fewer than 350" | THREATS 5.4 |
| 121 | Fixed. 3% in both; a board post is 4 rows | 0001, PLAN 3 |
| 122 | Fixed. Unsourced claims are reworded as "not checked", for the docs-writer to confirm in stage 2; the 15-minute figure for Google is removed | DATA.md, PLAN 12, 13 |
| 123 | Fixed. Said in 0010 and in the "not defended" list | 0010, THREATS |
| 124 | Fixed. The one-page sentence now says room names have no report until stage 2 | PLAN |
| 125 | Fixed. Both facts are marked closed | 0005, 0009, 0012, PLAN 4 |

Earlier findings that were partly closed: 4 (reads: bounded estimate, see 105), 9 (see 101), 14 (see 113). Also recorded: every join answer in the sign-in cookie is checked again at the callback (0002, 0004).

