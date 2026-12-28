# Lobby23 build plan

Written for Gate 2. Read with the decision records in `docs/decisions/` (cited as 0001 to 0013), `DATA.md` and `THREATS.md`. Facts about Cloudflare come from `docs/build/research/`; nothing has yet been tested on a real Cloudflare account.

## 1. The shape in one paragraph

One Worker routes; one Durable Object holds all data in its own SQLite database and all live connections (0001, 0013). Pages are plain static files with no build step. Members prove an email by a Resend link or by Google, get our own session cookie, and may add a passkey; there are no passwords, and the sign-in code is our own (0002, 0003, 0004). Settings are one public file, `public/site.json` (0006). Chat is held for 15 minutes so reports carry real lines, written in batches that cannot pass about 35% of the daily write limit (0008). A site-wide meter slows the site in steps before Cloudflare would stop it (0011).

## 2. Free plan sums for a sample small site

Sample day: 50 members active, 5,000 chat lines (rooms and instant messages together), 100 board posts. Limits are from `research/cloudflare-limits.md` (measured from Cloudflare's pages). Our usage figures are estimates (inferred) until the stage 7 scripted day.

| Limit per day | Where our use comes from | Use | Share |
| --- | --- | --- | --- |
| **Worker requests: 100,000** | Pages and `site.json` are static files: 0. Per member: 3 visits × 1 "who am I" call, about 10 chat connections (phones reconnect) = 650. Board reading 1,000, posting 100. Sign-ins 20 × 3 = 60. Other (profiles, buddies, reports) 500 | about 2,300 | 2% |
| **Object requests: 100,000** | The 2,300 above. Incoming chat messages: 5,000 lines + 3,000 joins, leaves and presence. Keep-alive pings, if they count at all: 50 members × 4 hours × 60 = 12,000. Alarms up to 289 | 22,600 if every message counts as one; about 3,600 if the 20-to-1 ratio applies | 23% or 4% |
| **Rows written: 100,000** | Held chat, worst case of one line per batch: 5,000 writes + 5,000 deletes + 288 alarms = 10,288 (0008). Board posts 100 × 5 (post, two index rows, topic update and its index) = 500; edits and removals 60. Sign-ins 20 × 10 = 200. Session "last used" 50. Reports, staff actions, log 100. Buddies, blocks, profiles 150. Daily clean-up 150. Counters 60 | about 11,600 | 12% |
| **Rows read: 5,000,000** | Session look-ups 6,000. Board pages 1,000 × 60 = 60,000. Buddy lists 15,000. Sweeps and reports 10,000. Other 10,000 | about 100,000 | 2% |
| **Object awake time: 13,000 GB-s** | One object. Awake all 24 hours = 86,400 s × 0.128 GB = 11,059. It cannot use more, however busy | at most 11,059 | at most 85% |
| **Storage: plan for 1 GB** | Board text about 200 KB a day; accounts and the rest under 1 MB; held chat under 3 MB even at a 24-hour hold | about 75 MB after a year | 7% |
| **Resend emails: 100** (`research/email-services.md`) | Sign-in links only; invites are links people pass on themselves. Sessions last 30 days, so about 20 a day | about 20 | 20% |

What this says: rows written is the tightest limit we control, at about an eighth of the allowance, and held chat is most of it in the worst case. Awake time looks close to the line but is capped by having one object. Other Workers in the owner's account share all of these.

Worst cases we design for: held chat can never pass 34,848 rows a day (0008); one member at every limit writes about 500 rows a day (0011); the meter cuts optional writes at 80% and chat at 95%.

## 3. Things that rest on unconfirmed facts

| Fact | Used by | How it gets confirmed |
| --- | --- | --- |
| Real processor time for sign-in, and whether the object gets 10 ms or 30 s | 0002, 0003, 0013 | The one owner-run test deploy in stage 2 (agreed at Gate 1). Local figures: 0.8 to 2.8 ms for our scratch code |
| Our write counter matches Cloudflare's count; index rows on delete | 0011 | Stage 1 local test of the count the database reports; compared with the dashboard at the stage 2 test deploy |
| Google accepts a `workers.dev` redirect address | 0002 | Tried at the stage 2 test deploy |
| A Worker's request to Resend is accepted | 0002 | Only if the owner has a Resend account and domain at the test deploy; otherwise reported as untested |
| 20-to-1 counting of chat messages on the free plan | Sums above | Dashboard after the stage 7 scripted day; sums shown both ways |
| Storage per object is 1 GB or 10 GB | 0001 | Not needed: we plan for 1 GB |
| `_headers` file applies to static pages | 0012 | Stage 1 test reads the header locally; checked again at the test deploy |
| The storage API's transaction call rolls back fully | 0007, DATA.md | Stage 1 test |
| A 5-second timer adds no billed awake time | 0008 | Reasoned from the docs; checked against dashboard duration in stage 7 |
| `__Host-` cookie on `http://localhost` outside Chromium | 0004 | By hand in stage 2 |
| Passkeys in Safari, Firefox, hardware keys | 0002 | Stage 7 review; real testers |
| The CI workflow and browser install run on GitHub | 0009 | First push in stage 1 |
| Point-in-time restore on the free plan | Stage 7 backup guide | Scout check before the guide is written |
| Rate Limiting binding on the free plan | Nothing: we do not use it | Not needed |

## 4. Splitting the code so builders do not collide

Full layout and reasons are in 0013. In short:

- `src/worker.js` (routes), `src/hub.js` (the object class and wiring), `public/js/main.js`, `public/index.html`, `public/site.json`, `wrangler.jsonc` and `package.json` are **joining files**. Only the lead edits them, after builders report what line they need.
- Everything else lives in a feature folder with one owner at a time: `src/chat/`, `src/auth/`, `src/staff/`, `src/buddies/`, `src/boards/`, `src/profiles/`, with shared helpers in `src/store/`, `src/lib/`, `src/http/`, `src/outbound/`. The browser mirrors this with one module and one stylesheet per feature under `public/js/` and `public/css/`.
- Each feature folder hands the hub its message handlers, routes, "delete this member's data" and "clean up" functions. A new feature is a new folder plus one line in `src/hub.js`.
- `src/store/migrations.js` has one named owner per stage.
- The front end stays plain HTML, CSS and ES modules. No build step, no framework.

Stage 1 does this split with no change in behaviour: the 11 existing tests pass before and after.

## 5. Stages and tasks

Order inside a stage: architect writes the spec → spec-checker attacks it → lead commits spec and message formats to the stage branch → tests written and seen failing → builders → lead joins → security, experience and docs reviews side by side → fixes → verifier → pull request → owner gate. At most four agents at once. "A" and "B" are two server-builder runs in separate worktrees.

### Stage 1: Kit

| # | Task | Owner | Files | Needs |
| --- | --- | --- | --- | --- |
| 1.1 | Split `worker.js` into the 0013 layout, no behaviour change | server A | `src/**` except `src/settings.js` | spec |
| 1.2 | Move tests to the harness; add sleep, restart and hostile-input tests; CI workflow | server B | `test/**`, `.github/workflows/test.yml` | spec |
| 1.3 | Settings: `site.json`, loader and checker | server B, after 1.2 | `src/settings.js`, `test/server/settings.test.js`; lead adds `public/site.json` | 1.1 |
| 1.4 | Store basics: `db.js` with the write meter, migration step 1, the one alarm, `Origin` check on `/ws`, size limits, log module | server A, after 1.1 | `src/store/**`, `src/lib/**`, `src/http/**` | 1.1 |
| 1.5 | Front end split into modules; read settings; apply the look chosen at Gate 2; remove other companies' names and emoji icons (rule 9); fix the four contrast failures; keyboard access to names; replace browser pop-ups; `_headers` | web | `public/**` except joining files | Gate 2 look, 1.3 format |
| 1.6 | Browser test base: 360 px, keyboard, reduced motion, axe | web, after 1.5 | `test/browser/**` | 1.5 |
| 1.7 | README, SETUP, SETTINGS, CONTRIBUTING, ARCHITECTURE; exact steps for GitHub secret scanning, CodeQL, Dependabot; `.gitignore` adds `.dev.vars`; version to 0.1.0 | docs | `README.md`, `docs/*.md`, `CONTRIBUTING.md`, `.github/dependabot.yml`; lead edits `package.json`, `.gitignore` | 1.3 |

Side by side: 1.1 with 1.2, then 1.3, 1.4, 1.5 and 1.7 together. Stores nothing new that members write. Done when a fresh agent with only the setup guide runs a differently named copy locally.

### Stage 2: Accounts

Proposed as two pull requests (see section 8): **2a** tasks 2.1 to 2.7, **2b** tasks 2.8 to 2.10.

| # | Task | Owner | Files | Needs |
| --- | --- | --- | --- | --- |
| 2.1 | Migration step 2: account tables; delete the old address-keyed values | server A | `src/store/migrations.js`, fixtures | spec |
| 2.2 | Sessions, emailed links with the confirm page route, `test` mode, limits, first owner, sign out, sign out everywhere | server B | `src/auth/sessions.js`, `links.js`, `limits` use, `src/outbound/resend.js`, tests | 2.1 format |
| 2.3 | Live chat identity: cookie and `Origin` at the handshake, member-keyed rooms, kicks and strikes, 3 connections, closing on sign-out | server A, after 2.1 | `src/chat/**`, tests | 2.1 |
| 2.4 | Invites, joining (screen name, age box, rules), name change and held names | server B, after 2.2 | `src/auth/invites.js`, `join.js`, tests | 2.2 |
| 2.5 | Account deletion across every folder; owner "remove this member"; the search-every-table test | server A, after 2.3 | `src/auth/deletion.js`, tests | 2.3, 2.4 |
| 2.6 | Sign-in, link-confirm, join and account screens, with every state | web | `public/signin.html`, `join.html`, `public/js/account.js`, `api.js`, css, browser tests | spec formats |
| 2.7 | README "What is stored" (stage 2 wording), SETUP for secrets, Resend and the site address, MODERATION, upgrade notes; **exact steps for the owner's test deploy** | docs | docs | 2.2 |
| 2.8 | Sign in with Google: redirect, code exchange, ID-token checks, fake Google for tests | server A | `src/auth/google.js`, `src/outbound/google.js`, tests | 2a merged |
| 2.9 | Passkeys: add, sign in, remove; every refusal test | server B | `src/auth/passkeys.js`, tests | 2a merged |
| 2.10 | Google button, passkey screens, setup guide for Google | web, docs | `public/js/account.js`, docs | 2.8, 2.9 formats |

The owner runs the test deploy after 2a (processor time, write counter, headers, Google redirect address) and removes the throwaway Worker. Rule 3 in this stage: the only member-written text stored is the screen name and room names; both can be reported as today, removed (owner removes the member; rooms close when empty) and deleted (account deletion). Done when a member signs in from a second browser and has the same screen name.

### Stage 3: Owner tools

| # | Task | Owner | Files | Needs |
| --- | --- | --- | --- | --- |
| 3.1 | Migration step 3: reports, suspensions, log, held lines | server A | `migrations.js`, fixtures | spec |
| 3.2 | Roles and the full rights table; activity log written with each action | server A, after 3.1 | `src/lib/rights.js`, `src/staff/roles.js`, `log.js`, tests | 3.1 |
| 3.3 | Reports: file, evidence copy, handle, close, lapse; **held chat lines** (buffer, batch, sweep, hold setting, deletion) | server B | `src/staff/reports.js`, `held.js`, tests | 3.1 format |
| 3.4 | Suspensions: set, lift, close connections, block the email, 24-hour address block; the old 3-kick ban becomes a logged 24-hour suspension | server A, after 3.2 | `src/staff/suspensions.js`, `src/chat/kicks.js`, tests | 3.2 |
| 3.5 | Report dialogs for members; reports page, member page, log page, usage page for staff | web | `public/js/staff.js`, css, browser tests | spec formats |
| 3.6 | README (stage 3 wording: chat is now held), on-screen privacy text using the real hold time, MODERATION rewrite | docs | docs; web for on-screen text | 3.3 |

**Rule 3 for held chat:** held lines are the first stored chat. They arrive here, in the same pull request as reporting (3.3), removal (the sweep, and the hold setting down to 0) and deletion (3.3, proven by the stage's delete-account test). Stages 1 and 2 store no chat at all, and their README says "not saved". Done when an owner takes a report from start to finish and the log shows each step.

### Stage 4: Buddies

| # | Task | Owner | Files |
| --- | --- | --- | --- |
| 4.1 | Migration step 4; buddy list, blocks, "who can see me online" | server A | `migrations.js`, `src/buddies/lists.js`, tests |
| 4.2 | Presence and away messages on the connection; fan-out only to those allowed; blocks applied to messages and rooms; report an away message | server B | `src/buddies/presence.js`, `src/chat/im.js`, tests |
| 4.3 | Buddy list window, away dialog, block list, original door sounds | web | `public/js/buddies.js`, `sounds.js`, css, browser tests |
| 4.4 | README (stage 4 wording), help text | docs | docs |

Rule 3: away messages are not stored, but can be reported (copied into the report) and cleared by staff; lists are deleted with the account. Done when two friends see each other sign on, go away and sign off.

### Stage 5: Boards

| # | Task | Owner | Files |
| --- | --- | --- | --- |
| 5.1 | Migration step 5; topics and posts: list, read, write, edit, own removal; limits; pages of results | server A | `migrations.js`, `src/boards/**`, tests |
| 5.2 | Report a post, staff removal and lock, the keep-or-delete choice at account deletion | server B | `src/staff/reports.js` (post kind), `src/auth/deletion.js`, tests |
| 5.3 | Board list, topic and post screens, composer, every state | web | `public/js/boards.js`, css, browser tests |
| 5.4 | README (stage 5 wording), rules template for boards | docs | docs |

Rule 3: posting, reporting, removal and deletion are in the same pull request; 5.2 may not be dropped or deferred. Done when a post survives a restart and can be reported and removed.

### Stage 6: Profiles

| # | Task | Owner | Files |
| --- | --- | --- | --- |
| 6.1 | Migration step 6; profile picks and text; report and staff clear | server A | `migrations.js`, `src/profiles/**`, `src/staff/reports.js` (profile kind), tests |
| 6.2 | Profile editor and personal page from fixed picks; hostile-text browser test across every field in the site | web | `public/js/profile.js`, css, browser tests |
| 6.3 | README (stage 6 wording) | docs | docs |

Done when a member makes a page without writing code.

### Stage 7: Release

| # | Task | Owner |
| --- | --- | --- |
| 7.1 | Fresh-agent setup from the public repo and guide only; record every place it got stuck | verifier |
| 7.2 | Whole-app attack against THREATS.md; line-by-line read of `src/auth/` | security-reviewer |
| 7.3 | Main tasks as new member, returning member, moderator, first-time owner, on phone and computer | experience-reviewer |
| 7.4 | Scripted small site for a day's worth of use; compare our counters with real use; say plainly how many active people the free plan supports | server-builder, then verifier |
| 7.5 | Owner's guide (moderation, privacy and rules templates marked "edit before use", backups, upgrades, shutting down, "get legal advice"); owner export if the backup check needs it | docs, server-builder |
| 7.6 | Full git history check; 1.0 notes; release checklist with evidence; list of what needs real testers; one-page guide for three outside groups | verifier, docs |

## 6. What depends on what

```
Stage 1 (split, settings, meter, tests)
   └─ Stage 2a (accounts, sessions, links, live chat identity, deletion)
         ├─ Stage 2b (Google, passkeys)
         └─ Stage 3 (roles, reports, held chat, suspensions, log)
               ├─ Stage 4 (buddies)   ┐ each needs stage 3's reports;
               ├─ Stage 5 (boards)    ├ none needs another, but they are
               └─ Stage 6 (profiles)  ┘ built one at a time, in order
                     └─ Stage 7 (release)
```

Every stage after 1 needs: the migration runner, the write meter, `can()`, and the delete-account hook. That is why they are built first.

## 7. Main risks

| Risk | What we do |
| --- | --- |
| Row writes run out and the whole site stops | Batched held chat with a hard ceiling (0008); meter and cut-offs (0011); measured in stage 7 |
| Our own sign-in code has a flaw nobody outside will find | A refusal test for every check; security review in stages 2 and 7; small-library fallback (0003) |
| Local numbers do not match Cloudflare's (processor time, counting) | One owner-run test deploy in stage 2; stage 7 scripted day; everything unconfirmed is listed in section 3 |
| Stage 2 is too big to review well | Split into 2a and 2b (section 8) |
| Holding chat surprises members | README and on-screen text change in the same pull request (stage 3); hold time shown from the real setting; 0 turns it off |
| Owners cannot set up email or Google | Setup guide tested by a fresh agent in stages 2 and 7; `test` mode for trying locally; say up front that a domain or Google is required |
| Builders overwrite each other | One owner per file; lead-only joining files; worktrees start from the stage branch |
| One object is one point of failure | Accepted for 1.0 (0001); features are separate modules so a broken one can be switched off in `hub.js` |
| Accessibility left to the end | Browser tests with axe and keyboard from stage 1; experience review every stage |
| The look chosen at Gate 2 costs more front-end work than guessed | Stage 1 estimate is the least sure; re-estimate after its spec |
| Agents trying it is not people using it | Stage 7 lists what needs real testers |

## 8. Changes from the build prompt

Every place where the Gate 1 decisions or the research changed what `BUILD_RULES.md` says. Items marked **new** need the owner's yes at Gate 2.

1. **Rule 5 is changed.** Room chat and instant messages are held for 15 minutes by default (0 to 24 hours by setting) so reports carry real lines. (Gate 1 decision 3)
2. **Passwords are dropped.** Measured 96 ms against a 10 ms limit. (Gate 1 decision 1)
3. **No site without email.** The starting recommendation was "yes, with invite links plus passkeys". (decision 2) Recovery codes from the scout's suggestion are not used; email is the recovery.
4. **Sign-in is a Resend link or Google**, not "one mail service". An owner needs their own domain or must accept Google-only. Hosted sign-in services are not used. (decision 1b)
5. **Sign-in code is our own**, after the Better Auth trial failed on storing session tokens unhashed (0003). Agreed in advance at Gate 1; shown at Gate 2.
6. **Who can join and adults-only are settings**, with the recommended values as defaults. (decisions 4, 5)
7. **One owner-run test deploy in stage 2**, an agreed exception to rule 11. (decision 8)
8. **Network addresses are no longer stored in readable form.** Today's 24-hour bans by address become account suspensions, plus a 24-hour sign-up block by scrambled address. **new**
9. **Stage 2 gains one owner action, "remove this member"**, pulled forward from stage 3 so rule 3 holds for screen names. **new**
10. **Stage 2 as two pull requests** (2a accounts and email links; 2b Google and passkeys), each with its own gate. The prompt says one per stage. **new**
11. **Stage 3 gains held chat lines and a usage page** (emails, writes, storage against the free limits). Neither is in the stage table.
12. **Three things outlive a deleted account for safety** (text already in a report, a scrambled email on a suspension, a moderator's name on their log lines). Gate 1 said "removed at once". **new**
13. **Screen names can change once every 30 days**, not at any time as today, and old names are held 30 days. **new**
14. **Invites are links members pass on themselves**; the site sends no invite emails (email quota, and Resend's rules on unsolicited mail).
15. **Web addresses in posts and profiles are plain text, not links, in 1.0.** **new**
16. **More decision records than the prompt lists**: 0003 and 0008 to 0013.
17. **Section 7's limits are enforced in the object**, not with Cloudflare's rate limiting, whose free-plan status is unconfirmed.
18. **Settings live in `public/site.json`**, and everything in them is public; secrets are Worker secrets (0006).
19. **Keys for later stages exist in the stage 1 settings file but do nothing yet**; documented beside each key.
20. **`package.json` goes to 0.1.0** until release; other companies' names and emoji icons are removed in stage 1 (rule 9, found in Phase A).
21. Agent models changed at the owner's request (already in `BUILD_RULES.md`).

## 9. Rough usage for each stage

An agent run is one subagent given one task. Token ranges are guesses from the size of each stage and the fixed steps (spec, check, tests, two to four builder runs, three reviews with re-checks, verify). There is no measured baseline yet; treat every number as possibly wrong by a factor of two either way. The lead should record real use for stage 1 and re-estimate.

| Stage | Agent runs | Tokens (millions) | How unsure |
| --- | --- | --- | --- |
| 1 Kit | 16 to 24 | 3 to 6 | High: depends on the look chosen and on first contact with CI |
| 2a Accounts | 18 to 28 | 4 to 8 | High: most security-sensitive; test deploy may force changes |
| 2b Google, passkeys | 10 to 16 | 2 to 4 | Medium |
| 3 Owner tools | 18 to 28 | 4 to 7 | Medium to high: held chat and rights table |
| 4 Buddies | 12 to 20 | 2 to 5 | Medium |
| 5 Boards | 14 to 22 | 3 to 6 | Medium |
| 6 Profiles | 10 to 16 | 2 to 4 | Medium: design choices are open |
| 7 Release | 14 to 24 | 3 to 6 | High: depends on what the reviews find |
| **Total** | **112 to 178** | **23 to 46** | |

## 10. Parked ideas (for the lead to put in `LATER.md`)

Links and light formatting in posts; settings edited from an owner page; site name in the raw page title for link previews; a list of signed-in devices; saved away messages; a typed code instead of an emailed link; Brevo or another no-domain mail service; Turnstile on open sign-up pages; boards moved to D1; board-specific moderators; offline instant messages.

## 11. Questions for the owner at Gate 2

1. May the three safety carve-outs outlive a deleted account (section 8, item 12)? Recommended: yes. If no, deleting an account also destroys evidence.
2. Stage 2 as two pull requests and two gates (item 10)? Recommended: yes.
3. May an owner turn on both Resend and Google on one site? Planned: yes, both lead to the same account by email.
4. May the hold time be set to 0 (chat never held; reports carry no lines)? Planned: yes.
5. Default for who may invite: every member (3 unused at a time), or staff only? Planned: every member.
6. Are the proposed times not set at Gate 1 acceptable (listed at the top of DATA.md)?
7. When the day's limit is nearly used, chat pauses rather than run without evidence (0011). Agreed?
