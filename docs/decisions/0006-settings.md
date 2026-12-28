# 0006 How settings are loaded

Status: proposed for Gate 2. Date: 2026-12-28 (revised after the owner's sign-in ruling and the spec check).

## Context

Stage 1 needs one settings file an owner can edit without reading code. The server needs all of it; the browser needs most of it. There is no build step (rule 8). Owners will usually keep their copy in a public fork, so the file must hold nothing private. Requests that run the Worker count against 100,000 a day; plain file requests do not (`research/cloudflare-limits.md` section 1).

## Options

1. **One JSON file inside `public/`**, read by browser and server alike.
   - For: no request cost; still loads when the Worker is over its daily limit; truly one file.
   - Against: every setting is public; JSON has no comments.
2. **A file at the repo root, with the Worker serving the public part.** One Worker request per page load; fails when over the limit; needs a list of which keys are public.
3. **A JavaScript file.** A typing slip breaks the whole site in ways that are hard to report.
4. **Settings in the database, edited on an owner page.** Costs writes and screens. Parked.

## Decision

Option 1. The file is `public/site.json`.

- **Everything in it is public.** Secrets (`OWNER_SETUP_CODE`, `SIGNIN_CLIENT_SECRET`) are Worker secrets, set with `wrangler secret put` or in a local `.dev.vars` file that git ignores. A test fails if `site.json` holds an unknown key or a value shaped like a secret.
- **Server:** the Worker and the object each read `/site.json` through the static-files binding once per start, check every value and fill defaults (`src/settings.js`). Tests point the static-files folder at a copy holding their own `site.json`, so an owner's own rooms never break `npm test`.
- **A bad file never stops static pages.** Instead every server route answers "setup is not finished: <key>: <what is wrong>", and the page shows it. `npm test` runs the same check on the repo's file.
- **What counts as unfinished depends on the stage of the code.** In stage 1 only a file that cannot be read or has a wrong value does; a deployed stage 1 site with the default file serves chat exactly as today, with an empty `address` meaning "the address of the request". **From stage 2**, on a host other than `localhost`, these also count: an empty `address` or `contact`, the `mock` provider, a missing `SIGNIN_CLIENT_SECRET`, a missing or short `OWNER_SETUP_CODE`. A stage 1 test runs the default file under a non-local host and expects chat to work; a stage 2 test expects "setup is not finished".
- **Browser:** `public/js/site.js` fetches `/site.json`, sets name, rooms and rules as text and colours as CSS variables through script. Colours must match `#rrggbb`. The last good copy is kept in the browser so the next visit paints correctly at once.
- **Changing a setting** means editing the file and deploying again. `docs/SETTINGS.md` explains every key.

**The site's address, and localhost.** `address` is the one true address of a deployed site. It is used for the provider callback and for the `Origin` rule:

> A request passes if its `Origin` equals `address`; **or** if the request itself arrived at `http://localhost:<port>` and its `Origin` is that same localhost address.

So filling in `address` never breaks a copy on the owner's own computer. On localhost the sign-in provider is the mock one when `.dev.vars` has `LOCAL_SIGNIN=mock` (the default `npm start` sets it), whatever `site.json` names; off localhost that variable is ignored. If a page finds it is being viewed at an address other than `address` (for example the old `workers.dev` name after a custom domain was added), it shows "This site lives at <address>" with a link, instead of failing action by action.

**Keys** (stage that first uses each in brackets; all exist and are checked from stage 1, and `docs/SETTINGS.md` marks the ones that do nothing yet):

| Key | Meaning | Default |
| --- | --- | --- |
| `name`, `tagline` | Site name and one line under it [1] | "Lobby23" |
| `address` | Full address, e.g. `https://chat.example.com` [1] | empty (allowed on localhost only) |
| `colours` | A named set from LOOK.md plus optional overrides [1] | the chosen look |
| `rooms` | List of `{ id, name, topic }` [1] | today's nine rooms, reworded for rule 9 |
| `rules`, `rulesVersion` | Short rules shown at sign-up; raise the number to ask everyone to accept again [1, 2] | a template marked "edit before use"; 1 |
| `contact` | How to reach the owner [1] | empty (allowed on localhost only) |
| `join.mode` | `invite` or `open` [2] | `invite` |
| `join.whoCanInvite` | `owner`, `staff` or `members` [2] | `members` |
| `join.adultsOnly` | Require the "I am 18 or older" box; members who never ticked it are asked at next sign-in [2] | `true` |
| `signIn.provider` | `google`, `kinde`, `logto`, `oidc` or `mock` [2] | `mock` |
| `signIn.issuer`, `signIn.clientId` | The provider's address and our client ID there (both public by nature) [2] | preset or none |
| `signIn.providerName` | What the button says for `oidc` [2] | preset name |
| `chat.holdMinutes` | How long chat lines are held for reports: 0 (off) to 120 [3] | 15 |
| `limits.dailyRowWrites`, `limits.dailyRowsRead` | Our own ceilings; lower them if the account runs other Workers. Not below 40,000 and 1,000,000, so the cut-offs in 0011 keep their order [1] | 100000, 5000000 |
| `boards` | List of `{ id, name, about }` [5] | two starter boards |

`chat.holdMinutes` stops at 120, not the 1,440 Gate 1 allowed; see 0008 (Gate 2 question).

## Consequences

- The raw page title stays "Lobby23" until script runs, so link previews on other sites show that. Parked.
- First-ever visit may flash default colours for a moment.
- From stage 2 a site deployed with `mock` sign-in or no address says "setup is not finished" instead of letting anyone in.

## Not confirmed

That the object can read static files through the same binding the Worker uses. Stage 1 tests it first. Fallback: import the file when the Worker is bundled, and give tests their own wrangler config with a different `main` wrapper.

## Revisit when

- Owners need to change settings without a deploy.
- A setting appears that must be private and is not a secret.
