# 0012 Text from members, and page safety headers

Status: proposed for Gate 2. Date: 2026-12-28 (revised after the spec check).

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

So there are no inline scripts, no inline styles and no scripts from other sites. Sign-in is a visit to the provider and back (0002), so it needs no exception. The whole policy must fit one line of at most 2,000 characters (`research/cloudflare-facts-2.md` section 3).

The `_headers` file does **not** apply to replies the Worker makes itself (measured). So `src/http/` sets `Content-Type: application/json`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer` on every Worker reply, and a test checks both kinds of reply.

**Logs.** Two kinds exist and both matter.

- *Our own log lines:* fixed words and counts only, never message text, emails, tokens or cookies. A test greps the server code for logging outside `src/lib/log.js`.
- *Cloudflare's invocation logs:* today `wrangler.jsonc` has `observability` on, and Cloudflare then logs every request with its headers, which can include the visitor's network address, for up to 7 days (`research/cloudflare-limits.md` section 1; the spec check read the same in the docs). **Stage 1 turns invocation logs off** (`"observability": { "enabled": true, "logs": { "invocation_logs": false } }`), keeping only our own lines. The throwaway Worker for the stage 2 test deploy turns them on, because that is where `CPU time` is read, and is deleted afterwards. The setup guide tells owners that turning them on means network addresses are kept for 7 days and the README text must then be changed.

## Consequences

- Even if a mistake let markup through, the policy blocks it from running. Two locks, both tested.
- No bold, no links, no pictures in 1.0. That matches "not in this build: images".
- The front end must hold no inline `style=` attributes or `<script>` blocks. Today's `index.html` already has none.

## Not confirmed

- `_headers` on static pages was measured locally (`cloudflare-facts-2.md` section 3); on a deployed site it is checked at the stage 2 test deploy.
- That turning `invocation_logs` off really keeps addresses out of logs: the test deploy looks at a real log. (The spelling is confirmed: it is in wrangler 4.147.0's own schema, measured in the second spec check.)

## Revisit when

- Members ask for links or light formatting; do it with a tiny, tested, allow-list parser and keep the policy.
- Images come into scope.
