# Phase B spec check, second round

By the spec-checker, 2026-12-28. Reviewed as revised in commit `35f6dd1`: `PLAN.md`, `DATA.md`, `THREATS.md`, `docs/decisions/0001` to `0013`. Checked against `BUILD_RULES.md`, `DECISIONS-GATE1.md` (including its last section), `docs/build/research/`, `phase-b-responses.md` and the code.

**Labels.** **measured**: opened, run or recomputed. **inferred**: reasoned from what was read.

**Earlier serious findings:** 13 closed, 3 partly closed (4, 9, 14), 0 still open.

**New findings:** 2 serious, 14 moderate, 9 minor.

**Verdict: not ready yet, but close.** Fix 101 and 102, and correct Gate 2 questions 4 and 7, before the owner sees it. The moderate items can be settled in the stage specs if each is written down as open. No redesign is needed.

**Probes.** Run outside the repo: `openid-client` 6.9.1 with `oauth2-mock-server` 9.5.0 on Node 22, and Node's WebSocket. Google's page was read today through a tool that summarises pages.

## The 16 earlier serious findings

| # | Subject | Status | Evidence (all measured by reading the place named) |
| --- | --- | --- | --- |
| 1 | 30-day recovery | Closed | DATA.md "Read this first"; README wording for stages 1 to 3; THREATS 2.8 with a test; 0008 "What erased means" |
| 2 | Cloudflare request logs | Closed | 0012 "Logs"; PLAN stage 1 lead row; THREATS 2.9. The switch is spelled correctly: `invocation_logs` under `observability.logs` is in wrangler 4.147.0's own schema. A real log is still to be looked at in stage 2 |
| 3 | Sign-up block by address | Closed | Dropped in 0005, DATA.md, THREATS 3.3. No stage 2 or later text still uses an address |
| 4 | Meter and sleep | **Partly** | Writes now survive sleep. Rows read do not, and the save may restart its own timer (105) |
| 5 | Email limits lost at sleep | Closed | No email is sent. Daily limits are stored rows (0011 rule 3). See 104 and 106 for new side effects |
| 6 | Strangers writing rows | Closed | `/auth/start` writes nothing (0002). THREATS 5.1 expects the counter unchanged. See 117 |
| 7 | First owner locked out | Closed | 0002 "Joining" and "The owner"; 0010; THREATS 1.12 and 4.4 agree |
| 8 | One test deploy | Closed | It now follows all of stage 2, needs a registered provider, and has a list. The second deploy is question 3 |
| 9 | Joining accounts by email | **Partly** | Issuer + subject is the key everywhere. The point about a non-Gmail `OWNER_EMAIL` on Google was not answered (101) |
| 10 | Room and screen names | Closed | 0010 "Close a room"; DATA.md `reports` in stage 2; PLAN 2.5; THREATS 3.7 |
| 11 | Topic titles | Closed | DATA.md `topics`; 0010; PLAN 5.2 |
| 12 | Three kicks | Closed | Staff exempt; the time-out has its own row and end time. Loose ends in 114 |
| 13 | Erasing at the write limit | Closed | Erasing is on the allowed list and has a reserve. Wording clash in 110 |
| 14 | Delete-account test and leftovers | **Partly** | There is a named list and a test tied to it. The README gives a wrong time for staff names (113) |
| 15 | `address` on localhost | Closed | 0006 localhost case; tests use `test/site.json` |
| 16 | Lasting way in from a stolen session | Closed | We have no credential to add. The new deletion claim needs work (103) |

## Moderate findings spot-checked

| # | Result |
| --- | --- |
| 17 | Closed. 2 x (17,280 + 25) + 288 = 34,898, and 35,848 for 100,000 lines: both agree |
| 18 | Mostly closed. See 110 and 116 |
| 19, 20, 21 | Closed in 0008 |
| 22 | Partly closed: see 105 |
| 24 | Closed. I get 295 retries a day, against "about 290". See 120 |
| 25 | Closed in 0005 |
| 26 | Partly closed: new joiners are covered, two other cases are not (108) |
| 27, 28, 29, 31 | Closed in 0011, 0002, 0010 |
| 30 | Partly closed: see 111 |
| 35, 36 | Mostly closed: see 115 |
| 37 | Closed, and its open question is answered. Node 22's `WebSocket` sent a custom `Origin` and `Cookie` in my probe, so the `ws` fallback is not needed |
| 39, 42, 45, 48, 49 | Closed |

## The sign-in cookie: answers to the questions asked

- **Integrity protected?** No. 0004 says "Nothing in it is trusted without the provider's answer". That is sound for `state`, `nonce` and PKCE.
- **Forged?** A person can only forge their own cookie. Join answers must be checked again at the callback: name rules, 18+ tick, current rules version, invite. The records do not say so. The specs must.
- **Swapped between browsers?** Refused: the other browser has no matching cookie (THREATS 1.9).
- **Replayed?** The cookie alone gains nothing, because the provider's code works once. A replayed code is in the THREATS 1.2 test list.

## Serious

### 101. Owner role and account moves trust emails that Google does not vouch for
- **Where:** 0002 "The owner" and "Changing provider later"; THREATS 1.5, 1.6, 1.12; PLAN question 7.
- **Wrong:** anyone who signs in with a verified email equal to `OWNER_EMAIL` becomes an owner, at any time. A provider move hands over an account on the same test. `research/hosted-sign-in.md` section 4 says Google "is only authoritative for Gmail and Workspace addresses". An old Google account made with someone's former work address could still show it as verified.
- **Effect:** with the Google preset and an `OWNER_EMAIL` at the owner's own non-Google domain, someone else could take the whole site. During a move to Google the same applies to any member. The first draft had a defence for this; the rewrite dropped it.
- **The owner is not told:** question 7 gives only the "cost of no". THREATS 1.6 says email reuse "matters only for `OWNER_EMAIL` and during a move", then offers no defence for either.
- **Severity:** serious. **Label:** texts measured; attack inferred.
- **Needs:** on Google, accept the email match only for Gmail addresses or a Workspace account (Google's `hd` claim); for other providers, say what is being trusted. Consider tying ownership to the provider's ID after the first grant. Put the risk in question 7.

### 102. After stage 1, no deployed site would work
- **Where:** 0006; PLAN 1.3 and stage 1.
- **Wrong:** all keys "exist and are checked from stage 1". Off localhost, "the `mock` provider or a missing secret" counts as unfinished, and then "every server route answers 'setup is not finished'". The default provider is `mock`, and sign-in does not exist until stage 2. A stage 1 deploy would therefore refuse chat, on a new site or an upgraded one, unless the owner registers a provider that nothing uses.
- **Severity:** serious. **Label:** measured.
- **Needs:** sign-in keys and secrets count as unfinished only from stage 2. Add a stage 1 test with a non-local host.

## Moderate

103. **"Deletion needs fresh proof" is not enforced.** 0002 says the provider is "asked to prompt again".
    - Asking is not checking. In my probe the library accepted a reply to `prompt=login` that had no sign-in time, unless `maxAge` was also passed.
    - Google's page lists only `none`, `consent` and `select_account`, so there is no "sign in again". It gives the sign-in time only on special request. Someone at a member's open browser could click through.
    - No text says the account deleted must be the one the provider just proved. The callback cannot see the Strict session cookie, so this must be stated.
    - The member's keep-or-delete choice for posts is missing from the cookie's contents in 0002, 0004 and DATA.md.
    - **measured** (probe, texts)

104. **Reading a board page now costs a written row.** 0011 stores daily limits as rows, "one row written per counted action", and lists "600 pages a day". The sample's 1,000 page views add 1,000 rows: about 14,600, not 13,700. One member at every cap writes about 1,320 rows, not 700. This spends the scarce limit to protect the plentiful one. Count pages in memory and save now and then. **measured**

105. **The meter still has gaps.** **measured** (texts); effect inferred
    - The timer starts at "the first unsaved *write*". Waking only to read loses the read count at sleep, so the 5 million cut-off undercounts.
    - The save is itself a written row. If it counts as unsaved, it starts the next 30-second timer, and the object never sleeps. The text must exclude it.
    - "At most one save per 30 seconds, 2,880" ignores the 200-row trigger, which can add up to 500 a day.

106. **The sign-in cap can be dodged.** 0004 counts "existing rows" in `sessions`. Signing out deletes the row, so signing in and out in a loop never reaches 20. It also contradicts 0011 rule 3, where daily limits are their own rows. **measured**

107. **The callback breaks our own forged-request rule.** 0004 says every request that changes anything is a POST, and THREATS 2.1 tests that "every changing route refuses ... a GET". `GET /auth/callback` creates members and sessions and starts deletions. It needs a named exception, with `state` as the defence. **measured**

108. **Some people reach the callback with nowhere to go.** **measured (absence)**
    - Someone presses "Sign in" but has no account, so the cookie holds no join answers.
    - An existing member must accept new rules or tick 18+ "at next sign-in". That is only known after the provider answers, and there is no pending state.
    - `suspended.html` is a static page and the person has no session. Nothing says how it gets the reason and end date.
    - No landing page is listed for "invite used", "name taken", "email not verified" or "account deleted".

109. **Local sign-in will not work as described.** The mock signs everyone in as the same person (`sub: "johndoe"`, twice in my probe) and sends no email. Our `email_verified` rule would refuse it. Even with that fixed, an owner at home could not be two people, and stage 4 is about two friends. Task 2.2 needs a way to pick a pretend person. **measured**

110. **Do deletion jobs run while the site is "resting"?** 0011's table and THREATS 5.8 say yes. DATA.md (the `jobs` row and "Within minutes") and 0011 rule 5 say the work waits until the site is back. If they run, thousands of posts can use up the 5,000-row reserve. **measured**

111. **Reporting after leaving works only while connected.** The right to report a left room rests on "recently left rooms", kept on the connection (0005, DATA.md). Closing the tab or losing signal erases it. Copying "only lines from while they were there" also needs join and leave times, which are listed nowhere. **measured**

112. **The provider move relies on things that do not exist yet.** It is built in stage 2 (2.4). "Each move is logged" needs the activity log, which arrives in stage 3. "Shown to the member at next sign-in" and "cannot be moved twice" need a stored marker that DATA.md does not list. **measured**

113. **README and question 4 understate how long staff names stay.** README after stage 3: "for up to 180 days". DATA.md leftover 4 says for the life of the records, which includes suspensions "until lifted", so possibly without end. Reports can also last 90 days open plus 90 closed. Question 4 mentions neither, nor that a suspended person's fingerprints can stay for ever. **measured**

114. **Stage 2 time-outs and removals have loose ends.** 0005 has no row for a timed-out member: signed in or not, and what they see. THREATS 3.5 (stages 2 and 3) says staff can lift one, but 0010 has lifting from stage 3 only. A removed member can rejoin at once on an open site, because suspensions arrive in stage 3; PLAN does not say so. **measured**

115. **Rights and caps have no owner after stage 1.** `rights.js` "grows each stage", but only tasks 1.4 and 3.1 list it. Votes, host kicks, staff actions and removing one's own posts all write rows and have no cap in 0011, so its own test would fail. **measured**

116. **The first deletion step is unbounded.** DATA.md blanks references in "reports, logs, rooms and 'invited by'" in one transaction. 0011 rule 5 sends anything over about 200 rows to a job. A long-serving moderator can have thousands of log lines. **measured**

## Minor

117. **"People who are not signed in cannot reach the object at all"** (0011) is too strong. Any made-up `__Host-lobby23` cookie reaches it (0005 step 3). A made-up sign-in cookie with matching `state` also makes the Worker call the provider. No rows are written, so finding 6 stays closed. Add both cases to the 5.1 test. **measured**
118. **The cut-offs swap order on small budgets.** Below about 25,900 rows a day (32,200 with a 2-hour backlog), the reserve is larger than the last 20%, so chat stops before posting does. Owners are told to lower this setting. **measured**
119. **Email matching has no letter-case rule.** `OWNER_EMAIL`, moves and suspension fingerprints compare exactly. The first draft stored lower case; that is gone. **measured**
120. **The retry test is too tight.** It asks for "fewer than 300"; the sum is 295 before the added randomness. **measured**
121. **Small number clashes.** 0001 says 2% of rows read, PLAN 3%. PLAN says 5 rows per board post but names four. **measured**
122. **Provider claims without a source.** DATA.md says its table is documented in `provider-sign-in.md`. That file does not mention Google's "connected apps" list or "sign-in history". Question 2's "about 15 minutes" for Google is the research's figure for Kinde; it calls Google harder. **measured**
123. **Nobody can handle a report about the only owner.** Staff cannot act on themselves, and only owners see it. It closes itself after 90 days. Say so. **measured**
124. **The one-page plan overstates rule 3.** It says every kind of text can be reported "in the stage that first stores it". Room names are already stored today and in stage 1, with no report until stage 2. **measured**
125. **Two open facts can be closed:** Node sending `Origin`, and the spelling of the log switch (both above). PLAN section 4, 0009 and 0012 still list them as open. **measured**

## The sums, redone (measured)

| Figure | Plan | Mine |
| --- | --- | --- |
| Worker requests | 2,300 | 2,290 |
| Object requests, raw; 20 to 1 | 22,600; 3,600 | 22,570; 3,570 |
| Rows written, sample day | 13,700 (14%) | 13,638 from the plan's own parts; **14,638** with page-view limit rows (104) |
| Rows read | 160,000 | 161,000 |
| Held chat, 5,000 lines | 34,898 | 34,898 |
| One member at every cap | about 700 | 720 without page views; **1,320** with them |
| Meter saves, most in a day | 2,880 | up to 3,380 |
| Agent runs; tokens | 104-164; 21-42 M | Same |

## The one-page plan against the rest

Stages, run counts, tokens, the seven questions and the list of changes match the body. Three corrections: the 14% figure depends on 104, the rule 3 sentence on 124, and question 7 needs its risk (101).

## Dependencies (measured)

| Package | Result |
| --- | --- |
| `openid-client` 6.9.1 | MIT. Installs 3 packages with `oauth4webapi` 3.8.9 and `jose` 6.3.1, both MIT. No known problems from `npm audit` |
| `oauth2-mock-server` 9.5.0 | MIT. 3 packages with `basic-auth` and `jose`. Needs Node 22.12 or later on version 22 |
| `wrangler` | MIT or Apache-2.0 |
| `playwright`, `@axe-core/playwright` | Match `research/testing.md`; not installed again |

Every package has a one-line reason and a licence, so rule 8 is met.

## Leftover wording

No live design text still relies on Resend, emailed links, passkeys of ours or per-email limits. Remaining mentions are history, reasons or parked ideas. Network addresses appear only for today's code, stage 1 and Cloudflare's logs.

## Not checked

- Anything on a real Cloudflare account, GitHub Actions, or a real provider.
- Whether Google still shows an old non-Google address as verified (101). Reasoned from Google's own caution, not tried.
- How Kinde and Logto treat a request to sign in again.
- LOOK.md, again out of scope.

## Third check

Date: 2026-12-28. Checked by reading the revised documents, not the responses alone. Nothing was run in this round. "Measured" here means read in the text or worked out from its numbers; "inferred" means reasoned.

**Result: no serious finding is open, and no new serious one was found.**

| Finding | State | Where confirmed |
| --- | --- | --- |
| 101 owner and accounts by email | **Closed** | 0002, 0006, 0010, DATA.md `members`, THREATS 1.4, 1.5, 1.6, 1.12, 4.4. No live text mentions `OWNER_EMAIL` or `moveFrom` except to say they were replaced |
| 102 stage 1 site refuses chat | **Closed** | 0006 "depends on the stage of the code"; PLAN 1.3 and 2.2; a test for each side |
| 4 meter | **Closed** | 0011 rule 4: a save starts no new timer; a crash loses at most 200 rows' worth of write counts; reads low by at most 864,000 (17.3% of 5 million) |
| 9 owner by email | **Closed** | As 101 |
| 14 leftovers told honestly | **Closed** | DATA.md leftovers 2 to 4 and README wording, PLAN question 4: the same times in each |
| 103 deletion proof | **Closed in design** | 0002, 0004, THREATS 1.7. The Google gap is stated to the owner. Whether Kinde and Logto honour `max_age` is unknown until tried |
| 105 | **Closed** | 0011, THREATS 5.3 and 5.6, PLAN 3 (3,380) |
| 107 | **Closed** | 0002, 0004, THREATS 2.1 |
| 109 | **Closed in outline** | 0002, 0009, PLAN 2.2 and 2.6. The mechanism is settled first in stage 2 |
| 110 | **Closed** | 0011, DATA.md, THREATS 5.8 agree |

### The setup code, attacked

| Attack | Result |
| --- | --- |
| Guessing | Not practical if the code is random. Only its length can be checked, so the guide's command matters (inferred) |
| Reuse | Refused: every used code's SHA-256 is kept for good (DATA.md). See 127 for one exception |
| Leaked before first use | The finder can take the site. Stated in question 8 and THREATS 1.12. The real owner wins it back with a new code. See 126 |
| Owner loses their provider account | Covered by a new code and a new account. See 126 |
| Two claimers at once | Only one can win if checking, marking used and granting the role are one transaction. The text does not say so. See 128 |

### New findings, none serious

| # | Weight | Finding | Suggested fix | Label |
| --- | --- | --- | --- | --- |
| 126 | Moderate | After a recovery claim, the old or rogue owner account is still an owner. 0010 has no "remove another owner's role", and does not say whether an owner may remove another owner's account | State that an owner may remove another owner, not the last one. The guide's recovery steps should end with it | measured |
| 127 | Minor | Restoring the database to an earlier time (Cloudflare's 30-day recovery) can forget that a code was used, so the old code works again | Guide: set a new code after any restore, and claim with it or keep it secret | inferred |
| 128 | Minor | The claim is not said to be one transaction; the `notice.html` table has no "setup code wrong or already used" case; there is no two-claimers test | Add all three in the stage 2 spec | measured |
| 129 | Minor | "Five wrong tries a day per account" cannot apply on the join form, where there is no account yet. Counting a wrong try also writes a row, against "a refused request writes nothing" | Say the cap covers the account page only and name the exception | measured |
| 130 | Minor | The "last 1,000 rows" level is smaller than the held-chat backlog at the 2-hour hold (up to 1,440 rows), so erasing could run out of room. At the default 15 minutes the backlog is about 180 and fits | Make the level 1,000 plus the held-chat rows waiting | measured numbers, inferred effect |
| 131 | Minor | The 17% bound on uncounted reads is for the 5 million default. At the lowest allowed setting, 1,000,000, the same 864,000 is 86% | Say so beside the setting | measured |
| 132 | Minor | 0006's key table says an empty `address` or `contact` is "allowed on localhost only"; stage 1 allows it when deployed | Add "from stage 2" | measured |

### The one-page plan

Its eight decisions match the eight questions, and its 14% matches section 3 (13,538 rows). Three sentences (two here, one in question 7) need a small correction before the owner reads them:

- **133 (wording).** It calls rows written "the tightest daily limit". Section 3 shows object requests at up to 23% and awake time at up to 85%. Section 3 says "the tightest limit *we control*". The page should add that awake time can reach 85% but cannot go over with one object.
- **134 (wording).** Decision 7 says matching emails is "the only way" to move accounts. Section 12 says "the only way without the old provider's help", and a safer way is parked. Use the longer wording.
- **135 (wording, question 7 itself).** It states as fact that Google shows an email as verified when the person no longer controls it. Nobody has tried this; it is reasoned from Google's own caution about addresses outside Gmail and Workspace. Say "may".

### Verdict

Ready to show at Gate 2 once 133, 134 and 135 are corrected (wording only). 126 to 132 can go to the stage specs.

Not checked: anything on a real Cloudflare account or provider; the parts of the documents outside the findings named above; LOOK.md.
