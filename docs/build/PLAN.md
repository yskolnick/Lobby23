# Lobby23 build plan

## The plan on one page

**What gets built.** Lobby23 grows from an anonymous chat into a kit for a small community site: accounts, owner tools, buddy lists, message boards and profiles, in seven stages. Each stage ends with a pull request you merge.

**How it runs.** One Cloudflare Worker and one Durable Object holding all data, on the free plan. Pages stay plain HTML, CSS and JavaScript with no build step. A sample small site (50 active members, 5,000 chat lines and 100 board posts a day) uses about 14% of rows written, the tightest daily limit we control (reading pages writes nothing). Awake time for the one object can reach 85% of its limit on a busy day, which is why there is only one object.

**Sign-in (your ruling).** We write no sign-in protocol code. Each site owner picks a provider: Google, Kinde, Logto, or any standard OpenID Connect provider. One reviewed library, `openid-client`, does the checking. Lobby23 sends no email. After sign-in we issue our own 30-day session.

**What members are told is stored.** Their provider's ID for them, email, screen name; chat held 15 minutes for reports, then erased; reports 90 days; activity log 180 days. We say plainly that the provider keeps its own copy of their email, and that Cloudflare can restore a deleted database for 30 days, so "removed" means removed from the live site.

**Safety first.** Chat, posts and profiles can be reported, removed by staff and deleted from the stage that first stores them. Screen names and room names get this in stage 2; room names exist today and in stage 1 without it. A site-wide meter slows the site in steps before Cloudflare's limits would switch it off.

| Stage | You get | Rough size (agent runs; million tokens) |
| --- | --- | --- |
| 1 Kit | Settings file, code split, tests on GitHub, the chosen look | 16–24; 3–6 |
| 2 Accounts | Provider sign-in, sessions, invites, deletion, reports about names; **you run one test deploy** | 20–30; 4–8 |
| 3 Owner tools | Reports with held chat, suspensions, moderators, activity log | 18–28; 4–7 |
| 4 Buddies | Buddy list, away messages, blocking, door sounds | 12–20; 2–5 |
| 5 Boards | Topics, replies, editing, removal, reporting | 14–22; 3–6 |
| 6 Profiles | Profile and personal page from set choices | 10–16; 2–4 |
| 7 Release | Full security, accessibility and setup checks; 1.0 notes | 14–24; 3–6 |

Totals: 104–164 runs, 21–42 million tokens. No measured baseline yet; any figure could be out by a factor of two.

**What changed from your prompt** (full list in section 9): chat is now held briefly; sign-in is by provider, with no passwords, no emailed links and no passkeys of ours; no network addresses stored, so no address bans; reports about names start in stage 2; chat hold capped at 2 hours, not 24.

**Decisions only you can make** (section 12): (1) no passkeys of ours in 1.0; (2) which provider you will register for the stage 2 test deploy; (3) a second real deploy in stage 7; (4) what may outlive a deleted account; (5) a 30-day owner list for removing people at the provider; (6) hold capped at 2 hours; (7) no moving of accounts when an owner changes provider, because doing it without the old provider's help trusts the new provider's word about emails; (8) the owner role is claimed with a one-time setup code, not an email.

**Biggest risks.** Nothing has run on a real Cloudflare account or a real provider yet. Kinde and Logto presets stay "untested" until someone signs in through them on a deployed site.

---

Written for Gate 2; revised after the owner's sign-in ruling and two spec checks (`docs/build/reviews/phase-b-spec-check.md` and `-2.md`; answers in `phase-b-responses.md`). Read with `docs/decisions/` (0001 to 0013), `DATA.md` and `THREATS.md`.

## 1. The shape

One Worker routes and runs the two sign-in routes; one Durable Object holds all data in its own SQLite database and all live connections (0001, 0013). Pages are static files. Sign-in is OpenID Connect through `openid-client` against the provider the owner chose; our own session cookie follows (0002, 0003, 0004). Settings are one public file, `public/site.json` (0006). Chat is held for 15 minutes so reports carry real lines, written in 5-second batches (0008). A meter counts rows written and read and slows the site in steps; big work runs in slices (0011). We design for 10 ms of processor time in every handler.

## 2. Dependencies

| Package | Kind | Licence | One-line reason |
| --- | --- | --- | --- |
| `openid-client` 6.9.1 (brings `oauth4webapi`, `jose`) | runtime | MIT (all three) | Reviewed, certified sign-in checks, so we write none |
| `wrangler` | dev (already present) | MIT / Apache-2.0 | Runs and tests the Worker |
| `oauth2-mock-server` 9.5.0 | dev | MIT | Stand-in sign-in provider for local use and tests; needs Node 22.12+ |
| `playwright` | dev | Apache-2.0 | Drives a real browser in tests |
| `@axe-core/playwright` | dev | MPL-2.0 | Automated accessibility checks; unmodified and not shipped |

Nothing else is planned. Versions and licences are from `research/provider-sign-in.md` and `research/testing.md`.

## 3. Free plan sums for a sample small site

Sample day: 50 members active, 5,000 chat lines (rooms and instant messages), 100 board posts. Limits are from `research/cloudflare-limits.md`; counting rules from `research/cloudflare-facts-2.md`. Our usage figures are estimates until measured on a real deploy.

| Limit per day | Where our use comes from | Use | Share |
| --- | --- | --- | --- |
| **Worker requests: 100,000** | Pages, `site.json` and the favicon are static: 0. Per member: 3 visits × 1 "who am I" call + about 10 chat connections = 650. Board reading 1,000, posting 100. Sign-ins 20 × 2 = 40. Other 500 | about 2,300 | 2% |
| **Object requests: 100,000** | The 2,300 above, less sign-in starts. Incoming chat messages: 5,000 lines + 3,000 joins, leaves, presence. Keep-alive pings if they count: 50 × 4 hours × 60 = 12,000. Alarms up to 300 | 22,600 if every message counts; about 3,600 at 20 to 1 | 23% or 4% |
| **Rows written: 100,000** | Held chat, worst case of one line per batch: 5,000 + 5,000 deletes + 288 alarms = 10,288. Board posts 100 × 4 (post, its index, topic update, topic index) = 400; edits 60. Reading board pages writes nothing (0011). Sign-ins 20 × 2 = 40. Daily-limit rows 400, and their removal next day 400. Meter saves about 1,500. Reports, staff, log 100. Buddies, blocks, profiles 150. Clean-up 200 | about 13,500 (13,538) | 14% |
| **Rows read: 5,000,000** | Session look-ups 6,000. Re-checking open connections on each wake: up to 60,000. Board pages 1,000 × 60 = 60,000. Buddy lists 15,000. Sweeps, reports, limits 20,000 | about 161,000 | 3% |
| **Object awake time: 13,000 GB-s** | One object. The 5-second chat timer and 30-second meter timer keep it awake and are billed: for this day up to 5,000 × 5 s × 0.128 = 3,200 GB-s from chat alone. Awake all 24 hours is 11,059, and one object cannot pass that | at most 11,059 | at most 85% |
| **Storage: plan for 1 GB** | Board text about 200 KB a day; the rest under 5 MB | about 75 MB after a year | 7% |

Rows written is the tightest limit we control. Awake time is capped by having one object. Other Workers in the owner's account share every one of these.

Design bounds: held chat stays near 35,000 rows a day (34,898 for this day's 5,000 lines; 0008); one member at every cap writes about 900 rows a day (0011); the meter itself costs at most 3,380; the rows-read count can run up to 17% low, so its cut-offs sit at 60% and 75%; optional writes stop at 80% and chat stops while a reserve of 5,000 rows plus the held-chat backlog remains.

## 4. Real deploys: what each must measure

Nothing so far has run on a real Cloudflare account, GitHub Actions, or a real provider.

**The one agreed deploy, in stage 2** (Gate 1 decision 8). It happens when all of stage 2 is built, before its pull request is reported. The owner needs: a free Cloudflare account, and **one registered sign-in provider** (a deployed site cannot use the mock). The lead writes exact steps. The throwaway Worker has Cloudflare's request logs on, and is deleted after. It measures:

1. Processor time, read from the logs, for: a sign-in start, a sign-in callback, a signed-in request that reaches the object, one chat message, one alarm slice.
2. Whether the object gets 10 ms or 30 s: one deliberate 25 ms loop in an object request and in a chat message, and what happens.
3. Our rows-written and rows-read totals against the dashboard.
4. `_headers` on static pages, and our own headers on Worker replies.
5. Whether 30-day recovery and the database export work on a free account.
6. Whether a real log line shows a network address, with request logs on and off.
7. That the chosen provider accepts the site's `workers.dev` callback address, and one real sign-in, sign-out and account deletion.
8. The session cookie and chat connection in a real browser over HTTPS.
9. That the object can read `site.json` through the static-files binding.

**Stage 7 needs a second real deploy** to run the scripted small-site day and read the dashboard (requests with or without the 20-to-1 ratio, awake time, rows). Without it those figures stay estimates and the release notes must say so. This is Gate 2 question 3.

**Never confirmed by us unless someone tries it live:** each provider preset other than the one used above; delivery of Kinde's and Logto's code emails; how long providers keep backups. The setup guide labels untried presets "untested".

Other open facts and where they close: the CI workflow (first push in stage 1); `__Host-` cookies on localhost in Firefox and Safari (by hand, stage 2); which presets honour a forced fresh sign-in (stage 2 test deploy). Closed by the second spec check (measured): Node 22's `WebSocket` sends a custom `Origin`; the request-log switch is spelled `invocation_logs`.

## 5. Splitting the code so builders do not collide

Layout and reasons are in 0013. The rules:

- **Lead-only joining files** (wiring lines, no feature code): `src/worker.js`, `src/hub.js`, every `src/*/index.js`, `public/site.json`, `test/site.json`, `wrangler.jsonc`, `package.json`, `.gitignore`.
- **Web files**, including `public/index.html` and `public/js/main.js`, belong to the web-builder. Only one web-builder runs at a time.
- **Server feature folders** have one owner per task. Features react to each other through hub events, not by editing each other's files. Where a task must touch another folder, the file is named in the task table below.
- `src/store/migrations.js` has one named owner per stage. Each builder writes the tests for its own files, in its own test files.
- No build step, no framework.

## 6. Stages and tasks

Order inside a stage: architect writes the spec → spec-checker attacks it → lead commits spec and message formats to the stage branch → tests written and seen failing → builders → lead joins → security, experience and docs reviews side by side → fixes → verifier → pull request → owner gate. At most four agents at once. "A" and "B" are two server-builder runs in separate worktrees.

### Stage 1: Kit

| # | Task | Owner | Files | Needs |
| --- | --- | --- | --- | --- |
| 1.1 | Split `worker.js` into the 0013 layout; no change in what it does | server A | `src/chat/**`, `src/lib/text.js`, `ids.js`, `clock.js` | spec |
| 1.2 | Test harness, the connection helper that sends `Origin`, the 11 tests moved onto it; sleep, restart and hostile-input tests; CI workflow with two jobs | server B | `test/helpers/**`, `test/server/chat.test.js`, `.github/workflows/test.yml` | spec |
| 1.3 | Settings loader and checker (sign-in keys are read but not required until stage 2; test: the default file on a non-local host still serves chat), `Origin` rule with the localhost case, "setup is not finished" replies | server B, after 1.2 | `src/settings.js`, `src/http/**`, their tests | 1.1 |
| 1.4 | `db.js` with the meter for writes and reads, migration step 1 (rooms and marks out of key-value storage), the one alarm, the job runner, `rights.js`, limits, log module | server A, after 1.1 | `src/store/**`, `src/lib/limits.js`, `rights.js`, `log.js`, their tests | 1.1 |
| 1.5 | Chat reads rooms from settings and stores through `db.js`; size limits | server A, after 1.3 and 1.4 | `src/chat/**` | 1.3, 1.4 |
| 1.6 | Front end split into modules; read settings; the look chosen at Gate 2; remove other companies' names and emoji icons; contrast fixes; keyboard access to names; replace browser pop-ups; back-off on reconnect; "this site lives at…" notice; `_headers`, favicon | web | `public/**` except `site.json` | Gate 2 look; 1.3 format |
| 1.7 | Browser tests: 360 px, keyboard, reduced motion, 200% text, axe | web, after 1.6 | `test/browser/**` | 1.6 |
| 1.8 | README (stage 1 wording of "What is stored"), SETUP, SETTINGS, CONTRIBUTING, ARCHITECTURE; steps for GitHub secret scanning, CodeQL, Dependabot | docs | `README.md`, `docs/*.md`, `CONTRIBUTING.md`, `.github/dependabot.yml` | 1.3 |
| lead | Request logs off in `wrangler.jsonc`; version 0.1.0 and Node `>=22.12` in `package.json`; `.dev.vars` in `.gitignore`; `site.json` files | lead | joining files | |

Side by side: 1.1 with 1.2; then 1.3, 1.4, 1.6, 1.8; then 1.5 and 1.7. Stores nothing new that members write. **Done when** a fresh agent, given only the setup guide, changes the name and rooms in `site.json` and sees them in a copy running locally; it fails if any step needs a question answered or a file other than `site.json` edited.

### Stage 2: Accounts

| # | Task | Owner | Files | Needs |
| --- | --- | --- | --- | --- |
| 2.1 | Migration step 2; members; sessions; sign out and sign out everywhere; **stage 2 rights and the caps for every stage 2 action** (`src/lib/rights.js`, limits list) | server A | `src/store/migrations.js`, `src/accounts/members.js`, `sessions.js`, fixtures, tests | spec |
| 2.2 | The two sign-in routes on `openid-client`; presets; mock provider for local use and tests, with a way to pick one of several pretend people with verified emails (first thing settled); settings check now requires provider, secret and setup code off localhost; every refusal test in THREATS 1.2, 1.3, 1.9, 1.10 | server B | `src/signin/**`, `scripts/dev.js`, `test/helpers/mock-provider.js`, tests | spec |
| 2.3 | Live chat identity: cookie at the handshake, member-keyed rooms, kicks, votes and time-outs, staff exempt, 3 connections, closing on sign-out; reacts to "name changed" | server A, after 2.1 | `src/chat/**`, `test/helpers/connect.js` | 2.1 |
| 2.4 | Joining at the callback (every join answer checked again: invite, name, age box, rules version), the one-time setup code, invites, name change and held names, the notice cases in 0002 | server B, after 2.2 | `src/accounts/join.js`, `owner-claim.js`, `invites.js`, `names.js`, tests | 2.1 formats, 2.2 |
| 2.5 | Account deletion (proof matched to the account, `max_age` where supported, bounded first transaction plus job), owner "remove member" and "lift time-out"; reports about screen names and room names, owner list, close room | server A, after 2.3 | `src/accounts/deletion.js`, `src/staff/reports.js`, `rooms-staff.js`, tests incl. the delete-account test | 2.3, 2.4 |
| 2.6 | Sign-in button, join form, the one `notice.html` page for every case in 0002, the local "sign in as" list, account screen, report-a-name dialogs, owner's list, every state | web | `public/**` except `site.json`; `test/browser/**` | spec formats |
| 2.7 | README (stage 2 wording), SETUP per provider preset with what each company holds, SETTINGS, MODERATION, upgrade notes saying bans and rooms are forgotten; **the test deploy steps** | docs | docs | 2.2 |
| lead | Add `openid-client` and `oauth2-mock-server` to `package.json`; wire `index.js` files | lead | joining files | |

Side by side: 2.1, 2.2, 2.6, 2.7; then 2.3 and 2.4; then 2.5. Then the owner's test deploy (section 4).

**Rule 3 in this stage.** Stored member text: screen names; room names and topics. Each can be reported (a copy goes to the owner's list), removed (owner removes the member, or closes the room) and deleted (account deletion blanks the host; closing or emptying removes the room). **Done when** a member signs in from a second browser and has the same screen name; it fails if the name differs or a second account is made.

### Stage 3: Owner tools

| # | Task | Owner | Files | Needs |
| --- | --- | --- | --- | --- |
| 3.1 | Migration step 3; moderator role and the full rights table; caps for every stage 3 action; activity log | server A | `migrations.js`, `src/lib/rights.js`, `src/staff/roles.js`, `log.js`, tests | spec |
| 3.2 | Held chat (buffer, 5-second timer, sweep, hold setting, deletion slices; listens to the hub's "line delivered" event); full reports with evidence, handling, lapse | server B | `src/staff/held.js`, `src/staff/reports.js`, tests | spec formats (log and rights calls are fixed in the spec, so no wait on 3.1) |
| 3.3 | Suspensions: set, lift, close connections, fingerprint block at sign-in; time-outs become logged suspensions | server A, after 3.1 | `src/staff/suspensions.js`; also `src/accounts/join.js`, `sessions.js`, `src/chat/kicks.js` | 3.1 |
| 3.4 | Report dialogs; reports, member, log and usage pages for staff | web | `public/**`, `test/browser/**` | spec formats |
| 3.5 | README (stage 3 wording: chat is now held), on-screen text with the real hold time, MODERATION rewrite | docs | docs | 3.2 |

**Rule 3 for held chat.** Held lines are the first stored chat. They arrive here, in the same pull request as reporting, erasing (sweep; hold down to 0) and deletion (proven by the delete-account test). Stages 1 and 2 store no chat and their README says "not saved". **Done when** an owner takes a report from start to finish and the log shows each step; it fails if any step leaves no log line.

### Stage 4: Buddies

| # | Task | Owner | Files |
| --- | --- | --- | --- |
| 4.1 | Migration step 4; buddy list, blocks, "who can see me online" | server A | `migrations.js`, `src/buddies/lists.js`, tests |
| 4.2 | Presence and away messages on the connection; blocks applied to messages and rooms; report and staff-clear of an away message | server B | `src/buddies/presence.js`; also `src/chat/im.js`, `src/staff/reports.js`; tests |
| 4.3 | Buddy list window, away dialog, block list, original door sounds | web | `public/**`, `test/browser/**` |
| 4.4 | README (stage 4 wording), help text | docs | docs |

Rule 3: away messages are not stored, can be reported and cleared; lists go with the account. **Done when** two friends each see the other sign on, go away and sign off; it fails if a blocked or not-allowed member sees any of it.

### Stage 5: Boards

| # | Task | Owner | Files |
| --- | --- | --- | --- |
| 5.1 | Migration step 5; topics and posts: list, read, write, edit, own removal; caps; pages of 20 | server A | `migrations.js`, `src/boards/topics.js`, `posts.js`, tests |
| 5.2 | Report a post or a topic title; staff removal of posts and of topics with their titles; lock; the keep-or-delete choice at deletion, as a job | server B, after 5.1's formats are committed | `src/boards/staff.js`; also `src/staff/reports.js`, `src/accounts/deletion.js`; tests |
| 5.3 | Board list, topic and post screens, composer, every state | web | `public/**`, `test/browser/**` |
| 5.4 | README (stage 5 wording), rules template for boards | docs | docs |

Rule 3: posts and titles get posting, reporting, staff removal and deletion in the same pull request; 5.2 may not be deferred. **Done when** a post is still there after the local server is stopped and started, and is then reported and removed by staff; it fails if the removed text can still be fetched.

### Stage 6: Profiles

| # | Task | Owner | Files |
| --- | --- | --- | --- |
| 6.1 | Migration step 6; profile picks and text; report and staff clear; deletion | server A | `migrations.js`, `src/profiles/**`; also `src/staff/reports.js`; tests |
| 6.2 | Profile editor and personal page from fixed picks; hostile-text browser test across every text field in the site | web | `public/**`, `test/browser/**` |
| 6.3 | README (stage 6 wording) | docs | docs |

**Done when** a member builds and saves a personal page using only pick lists and text boxes, and another member sees it; it fails if any input accepts markup that changes the page.

### Stage 7: Release

| # | Task | Owner |
| --- | --- | --- |
| 7.1 | Fresh-agent setup from the public repo and guide only; record every place it got stuck | verifier |
| 7.2 | Whole-app attack against THREATS.md; line-by-line read of `src/signin/`, `src/accounts/` and `src/http/` | security-reviewer |
| 7.3 | Main tasks as new member, returning member, moderator, first-time owner, on phone and computer, with a screen reader and at large text | experience-reviewer |
| 7.4 | Scripted small-site day (on a real deploy if the owner agrees); compare counters with real use; say plainly how many active people the free plan supports and on what basis | server-builder, then verifier |
| 7.5 | Owner's guide: moderation, privacy and rules templates marked "edit before use", what each provider holds, export and upgrades, updating `openid-client`, shutting down, "get legal advice" | docs |
| 7.6 | Full git history check; 1.0 notes; release checklist; list of what needs real testers; one-page guide for three outside groups | verifier, docs |

**Done when** every item in the release checklist has evidence beside it (build rules section 1).

## 7. What depends on what

```
Stage 1 (split, settings, meter, jobs, rights, tests)
   └─ Stage 2 (provider sign-in, sessions, invites, deletion, reports about names)
         └─ Stage 3 (moderators, full reports, held chat, suspensions, log)
               ├─ Stage 4 (buddies)   ┐ each needs stage 3's reports;
               ├─ Stage 5 (boards)    ├ none needs another, but they are
               └─ Stage 6 (profiles)  ┘ built one at a time, in order
                     └─ Stage 7 (release)
```

Built first because every later stage needs them: the migration runner, the meter, the job runner, `can()` (all stage 1), and the delete-account hook and test (stage 2).

## 8. Main risks

| Risk | What we do |
| --- | --- |
| Row limits run out and the whole site stops | Batched held chat; meter for writes and reads with a reserve for erasing; jobs in slices (0008, 0011) |
| We promise "erased" and Cloudflare can restore it | Wording says "removed from the live site; recoverable for 30 days"; never call restore (DATA.md) |
| A provider preset does not work as documented | Each is "untested" until used on a real deploy; one is tried in stage 2; the generic preset is the fallback |
| We misuse the sign-in library | Fixed option list, signature check on, one refusal test per case (0003) |
| Our own session, invite or deletion code has a flaw | Specified in 0002 and 0004; security review each stage and line by line in stage 7 |
| Local numbers do not match Cloudflare's | The stage 2 deploy measures the list in section 4; we design for 10 ms |
| Holding chat surprises members | README and on-screen text change in the same pull request; hold time shown from the real setting |
| Owners cannot get through provider setup | Setup guide per preset, tried by a fresh agent as far as an agent can; `npm start` works with no provider at all |
| Builders overwrite each other | Section 5 |
| One object, one library author: single points of failure | Accepted for 1.0 (0001, 0003) |
| Accessibility left to the end | Browser tests from stage 1; experience review every stage |
| Agents trying it is not people using it | Stage 7 lists what needs real testers |

## 9. Changes from the build prompt

Items marked **Gate 2** need the owner's yes.

1. **Rule 5 is changed.** Chat and instant messages are held 15 minutes by default so reports carry real lines (Gate 1 decision 3).
2. **Chat hold is capped at 2 hours, not 24.** **Gate 2**
3. **Sign-in is through a provider the site owner chooses**, checked by `openid-client`. No passwords (96 ms against a 10 ms limit), no emailed links, no Resend, no sign-in code of ours, no Better Auth (failed its trial). Owner's ruling.
4. **Lobby23 sends no email at all.**
5. **No passkeys of ours in 1.0**; the owner had said "yes, as an extra". **Gate 2**
6. **Every account still has a proven email, but the provider holds a copy outside the site**, beyond our retention times. Stated to members.
7. **"Removed at once" is now "removed from the live site at once"**: Cloudflare can restore for 30 days. Some wiping finishes within minutes, not instantly.
8. **Network addresses are not stored or used.** Today's 24-hour bans by address become 24-hour time-outs and suspensions of accounts. There is no address ban. Cloudflare's request logs are turned off.
9. **Upgrading to stage 2 forgets** bans, kicks and member-made rooms in force, on purpose (0007). Section 7's "keeps existing data" holds from stage 3 on.
10. **Reports begin in stage 2** in a simple form (names and room names, owner's list, close room, remove member), so rule 3 holds for names.
11. **Stage 3 gains held chat and a usage page.**
12. **Several things outlive a deleted account for safety** (DATA.md leftovers 2 to 5). **Gate 2**
13. **Sessions last a fixed 30 days** from sign-in, not 30 days from last use.
14. **Screen names change at most once per 30 days**; old names are held 30 days. Staff cannot be vote-kicked.
15. **Who can join and adults-only are settings** (Gate 1 decisions 4, 5).
16. **Invites are links members pass on themselves.**
17. **Web addresses in posts and profiles are plain text in 1.0.**
18. **One owner-run test deploy in stage 2** (agreed), which now also needs a provider registration; **a second in stage 7** is asked for. **Gate 2**
19. **Changing provider later does not carry accounts over in 1.0**, and **the owner role is claimed with a one-time setup code** kept as a Worker secret, not by an email. Both because a provider's "verified email" is not always proof. **Gate 2**
20. **One runtime dependency** (`openid-client`) where the kit had none.
21. **More decision records than the prompt lists** (0003, 0008 to 0013); limits are enforced in the object, not by Cloudflare's rate limiting.
22. `package.json` goes to 0.1.0 and Node 22.12; other companies' names and emoji icons go in stage 1.
23. Agent models changed at the owner's request (already in `BUILD_RULES.md`).

## 10. Rough usage for each stage

An agent run is one subagent given one task. There is no measured baseline; any figure could be out by a factor of two. The lead records real use for stage 1 and re-estimates.

| Stage | Agent runs | Tokens (millions) | How unsure |
| --- | --- | --- | --- |
| 1 Kit | 16 to 24 | 3 to 6 | High: the look, first contact with CI, and stage 1 now carries the meter, jobs and rights |
| 2 Accounts | 20 to 30 | 4 to 8 | High: smaller than before (the library does the protocol), but the test deploy may force changes |
| 3 Owner tools | 18 to 28 | 4 to 7 | Medium to high |
| 4 Buddies | 12 to 20 | 2 to 5 | Medium |
| 5 Boards | 14 to 22 | 3 to 6 | Medium |
| 6 Profiles | 10 to 16 | 2 to 4 | Medium |
| 7 Release | 14 to 24 | 3 to 6 | High: depends on what reviews find |
| **Total** | **104 to 164** | **21 to 42** | |

## 11. Parked ideas (for the lead to put in `LATER.md`)

Our own passkey step (`@simplewebauthn/server`, 25 packages); a safe provider move (sign in with old and new provider in one sitting); storing room visits so a report can be made after closing the tab; GitHub, Microsoft and Neon Auth presets; two providers on one site; deleting the provider's record automatically through its API; links and light formatting in posts; settings edited from an owner page; site name in the raw page title; a list of signed-in devices; saved away messages; chat hold longer than 2 hours; boards moved to D1; board-specific moderators; offline instant messages.

## 12. Questions for the owner at Gate 2

Each is something only the owner can decide. Recommendation and cost are given.

1. **No passkeys of ours in 1.0?** Recommended: agree. Members can still use a passkey at Google or their provider. Cost of saying no: 25 more packages and about two more agent runs and one review in stage 2.
2. **Which provider will you register for the stage 2 test deploy?** Recommended: Google (no middleman; it has the most setup screens and we have not timed them), plus a free Logto or Kinde account if you want one of those called "tested". Cost: your time; each preset nobody tries stays labelled "untested".
3. **A second real deploy in stage 7** for the scripted day? Recommended: yes. Cost: about an hour of yours; without it the "how many people can the free plan support" answer is an estimate.
4. **May these outlive a deleted account?** (a) Text already copied into a report: until the report lapses, at most 90 days open plus 90 closed. (b) A suspended person's ID and email fingerprints: until 90 days after the suspension ends, and **for as long as the site runs if the suspension has no end date and is never lifted**. (c) A former moderator's or owner's screen name on the activity log of their own actions: at most 180 days; nowhere else. (DATA.md leftovers 2 to 4.) Recommended: yes to all three. Cost of no: deleting an account wipes evidence, undoes a suspension, and leaves log lines with no name.
5. **An owner's "remove at the provider" list**, holding a deleted member's provider ID for up to 30 days (leftover 5)? Recommended: yes. Cost of no: the person's record stays at Kinde or Logto unless they ask the owner themselves.
6. **Cap chat hold at 2 hours** instead of 24? Recommended: yes. Cost: no evidence for reports made later than that; benefit: far less private text on hand and smaller sums.
7. **No moving of accounts when an owner changes provider, in 1.0?** The only way to move them without the old provider's help is to match emails. That trusts the new provider's word, and some providers may show an email as verified when the person no longer controls it (Google may do this for addresses outside Gmail and Workspace; we have not tested it). Anyone the new provider wrongly vouched for could take over a member's account, or the owner's. Recommended: agree, no move. Cost: after a provider change every member starts a new account with a new screen name (old names free up 30 days after the owner removes the old accounts).
8. **The owner role is claimed with a one-time setup code**, a long random secret you save in Cloudflare, instead of naming your email? Recommended: yes, for the same reason as question 7. Cost: one more setup step, and anyone you show the unused code to could take the site.

One thing to know, not a question: Google cannot be made to ask for a password again, so on a Google site someone at a member's unlocked browser could delete that member's account. Kinde and Logto may be able to prevent this; we find out at the test deploy.

Decided by us unless you object: hold time may be set to 0; every member may make invites (3 unused at a time); chat pauses when the day's writes are nearly gone; the other proposed times at the top of DATA.md.

## 13. Open items for the stage specs

Each was raised in the second spec check and is settled by the spec named, not here.

| Item | Finding | Stage spec |
| --- | --- | --- |
| How the chosen pretend person reaches the mock provider (`login_hint` or a local setter) | 109 | 2 |
| Per preset: does it honour `max_age`? What the delete screen says where it does not | 103 | 2, after the test deploy |
| The exact short codes and wording for each `notice.html` case | 108 | 2 |
| What a timed-out member sees, and the owner's "lift" control | 114 | 2 |
| The full list of capped actions and rights for the stage, with the "no action without a cap" test | 115 | every stage, first server task |
| Provider table claims marked "not checked" confirmed against each provider's privacy page | 122 | 2 (docs) |
| Lower-case email rule covered by a test | 119 | 2, 3 |
| Reporting after leaving a room: only while still connected. Confirm that is acceptable or store visits | 111 | 3 |
| Owner guide: a report about the only owner cannot be handled on the site | 123 | 3 |
| Read a real Cloudflare log to confirm no addresses are kept | 2 (first check) | 2 test deploy |

Added by the third spec check (`reviews/phase-b-spec-check-2.md`, "Third check"), all for the stage 2 spec unless marked:

- 126: after a recovery claim with a new setup code, say whether and how the old owner account loses the owner role.
- 127: a database restore can forget that a setup code was used; say what the owner must do after a restore.
- 128: the owner claim is one transaction, with a two-claimers test and a "code wrong or already used" notice.
- 129: the five-tries cap cannot cover the join form as written; restate the limit.
- 130: the last-1,000-rows reserve for deletion jobs is too small at a 2-hour hold; recompute (stage 3).
- 131: the 17% bound on the rows-read estimate fails at the lowest setting; recompute (stage 1).
- 132: the settings key table in decision 0006 needs "from stage 2" on the sign-in keys (stage 1).
