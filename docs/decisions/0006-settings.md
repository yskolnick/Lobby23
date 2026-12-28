# 0006 How settings are loaded

Status: proposed for Gate 2. Date: 2026-12-28.

## Context

Stage 1 needs one settings file an owner can edit without reading code. The server needs all of it; the browser needs most of it (name, colours, rooms, rules, contact, how to join, the age box, how long chat is held, which sign-in buttons to show). There is no build step (rule 8). Owners will usually keep their copy in a public fork, so the file must hold nothing private. Requests that run the Worker count against 100,000 a day; plain file requests do not (`research/cloudflare-limits.md` §1, measured).

## Options

1. **One JSON file inside `public/`**, read by the browser as a plain file and imported by the Worker.
   - For: no request cost; still loads when the Worker is over its daily limit, so the page can say so under the site's own name; truly one file; no code to keep two copies in step.
   - Against: every setting is public; JSON has no comments.
2. **A file at the repo root, with the Worker serving the public part** at an address such as `/api/site`.
   - For: a setting could be private. Against: one Worker request per page load; fails when the Worker is over its limit; needs a list of which keys are public.
3. **A JavaScript file.** Allows comments, but a typing slip breaks the whole site in ways that are hard to report, and it invites code in settings.
4. **Settings in the database, edited on an owner page.** Costs writes, needs its own screens, and stage 1 has no accounts yet. Parked for later.

## Decision

Option 1. The file is `public/site.json`.

- **Everything in it is public by design.** Secrets (`OWNER_EMAIL`, `RESEND_API_KEY`, `GOOGLE_CLIENT_SECRET`) are Worker secrets, set with `wrangler secret put` or in a local `.dev.vars` file that git ignores. A test fails if `site.json` holds a key it does not know or a value shaped like a secret.
- **Server:** `src/settings.js` imports the file, checks every value and fills defaults. A wrong value stops the Worker with one plain sentence naming the key. `npm test` runs the same check, so mistakes are caught before a deploy.
- **Browser:** `public/js/site.js` fetches `/site.json`, sets the name, rooms and rules as text, and sets colours as CSS variables through script (not as pasted style text). Colours must match `#rrggbb`. The last good copy is kept in the browser so the next visit paints in the right colours at once.
- **Changing a setting** means editing the file and deploying again. `docs/SETTINGS.md` explains every key, since JSON cannot carry comments.

**Keys** (stage that first uses each in brackets; all exist and are checked from stage 1):

| Key | Meaning | Default |
| --- | --- | --- |
| `name`, `tagline` | Site name and one line under it [1] | "Lobby23" |
| `address` | The site's full address, e.g. `https://chat.example.com`. Used for links, the `Origin` check and passkeys. If empty, the address of the request is used (fine locally) [1] | empty |
| `colours` | A named set from LOOK.md plus optional overrides [1] | the chosen look |
| `rooms` | List of `{ id, name, topic }` [1] | today's nine rooms, reworded for rule 9 |
| `rules` | List of short rules shown at sign-up and in the site [1] | a template marked "edit before use" |
| `contact` | How to reach the owner (text or address) [1] | none; setup refuses to deploy without one |
| `join.mode` | `invite` or `open` [2] | `invite` |
| `join.whoCanInvite` | `owner`, `staff` or `members` [2] | `members` |
| `join.adultsOnly` | Show the required "I am 18 or older" box [2] | `true` |
| `signIn.methods` | Any of `resend`, `google`; or `test` alone on localhost [2] | `["test"]` |
| `signIn.emailFrom`, `signIn.googleClientId`, `signIn.emailsPerDay` | Sender address, Google client ID (public by nature), daily email cap [2] | none, none, 100 |
| `chat.holdMinutes` | How long chat lines are held for reports: 0 (off) to 1440 [3] | 15 |
| `limits.dailyRowWrites` | Our own ceiling, lower it if the account runs other Workers [1] | 100000 |
| `boards` | List of `{ id, name, about }` [5] | two starter boards |

Later stages may add keys; each addition updates `docs/SETTINGS.md` in the same pull request. The lead joins changes to this file (build rules section 3).

## Consequences

- Keys for stages 2, 3 and 5 exist in stage 1 but do nothing yet. `docs/SETTINGS.md` says so beside each one.
- The page title in the raw HTML stays "Lobby23" until script runs, so link previews on other sites show that name. Fixing this needs the Worker to rewrite the page on every visit; parked for LATER.md.
- First-ever visit may flash the default colours for a moment.
- An owner who sets `test` sign-in and deploys gets a site where nobody can sign in, not one where anybody can.

## Revisit when

- Owners need to change settings without a deploy (option 4).
- A setting appears that truly must be private and is not a secret.
