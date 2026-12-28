# 0012 Text from members, and page safety headers

Status: proposed for Gate 2. Date: 2026-12-28.

## Context

Members will write chat lines, room names, screen names, board posts, profile text and report notes. Build rules section 7: text from members is always shown as text, never as HTML. Stage 6 wants personal pages "made from set choices", in the spirit of old home pages, without letting anyone paste code. Today the browser already adds member text with `textContent` (STATUS.md), and no safety headers are sent.

## Options for rich content

1. **Plain text only, everywhere.** Line breaks kept. Nothing is ever read as markup.
2. **A small markup language** (bold, links). Needs a parser on both sides and is where pasted-code holes come from.
3. **Cleaned HTML.** Needs a cleaning library; the classic source of trouble.

## Decision

Option 1, with personal pages built from picks.

**On the server** (`src/lib/text.js`, the only place text is cleaned):

- Every text field has a maximum length and a set of allowed characters, checked before saving. Control characters and invisible direction-changing characters are removed. Text is stored as typed otherwise; it is never "escaped" in storage.
- Screen names: letters, digits and underscore, 3 to 16, starting with a letter (today's rule), unique without regard to case, and checked against look-alikes of staff words such as "owner" and "moderator".
- The word filter stays as it is (`src/badwords.js`).

**In the browser** (`public/js/dom.js`, the only place page elements are made from data):

- Member text goes in with `textContent` or `createTextNode`. A test searches the front end for `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` and `eval`, and fails if any is found.
- Web addresses in posts and profiles are shown as plain text in 1.0, not as links. (Links are a spam and phishing aid; parked for LATER.md.)
- Profile and personal page (stage 6): the member picks from fixed lists (layout, colour set, pattern, badges) and fills a few short text boxes. The database stores the pick's ID, never a colour value or style text. The browser maps IDs to CSS classes it already has.
- Colours from the settings file are set as CSS variables by script after matching `#rrggbb`.

**Headers.** A `public/_headers` file sets, for every page:

- `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'`
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` switching off camera, microphone and location.

So there are no inline scripts, no inline styles and no scripts from other sites. Sign in with Google is a plain link to Google and back (0002), so it needs no exception. Worker replies are JSON with `Content-Type: application/json` and `Cache-Control: no-store`.

**Logs.** Server logs never contain message text, email addresses, tokens or cookies. A test greps the server code for logging calls outside `src/lib/log.js`, which accepts only fixed words and counts.

## Consequences

- Even if a mistake let markup through, the policy blocks it from running. Two locks, both tested.
- No bold, no links, no pictures in 1.0. That matches "not in this build: images".
- The front end must hold no inline `style=` attributes or `<script>` blocks. Today's `index.html` already has none.

## Not confirmed

That a `_headers` file in the assets folder is applied to static files on this plan and to `wrangler dev` was not in our research. Stage 1 confirms with a test that fetches a page and reads the header. If it does not work, the fallback is a `<meta http-equiv>` policy in each page (which cannot carry `frame-ancestors`) and the lead tells the owner.

## Revisit when

- Members ask for links or light formatting; do it with a tiny, tested, allow-list parser and keep the policy.
- Images come into scope.
