# Lobby23: two looks to choose from

This is the Gate 2 design document. It shows two different visual directions for Lobby23, each with a working sample of the chat page and the buddy list. Nothing here is wired to the server. The samples are plain HTML and CSS with a few lines of script to show states, and they make no network requests.

Open the samples straight from disk:

| | Chat page | Buddy list | Styles |
| --- | --- | --- | --- |
| A, "Front Desk" | `docs/build/look/a/chat.html` | `docs/build/look/a/buddies.html` | `docs/build/look/a/style.css` |
| B, "Wire" | `docs/build/look/b/chat.html` | `docs/build/look/b/buddies.html` | `docs/build/look/b/style.css` |

Screenshots are in `docs/build/look/shots/`, named `{a|b}-{chat|buddies}-{desktop|phone}-{light|dark}.png` (16 files; desktop is 1280×800, phone is 360×740, both at double pixel density).

Both looks drop the two things today's page gets wrong under rule 9: it copies Windows 95 window frames and title-bar gradients, and it uses emoji as icons. Neither sample uses any emoji, picture, outside font or icon set. The only drawn marks are CSS shapes and plain text characters.

## What both looks share

- **Site name is a setting.** "Lobby23" appears once in each page header and once in the page title, marked `data-setting="siteName"`. Neither design depends on the letters or the number in the name, so "Maple Street Commons" fits as well as "Lobby23".
- **All colour comes from variables** at the top of each `style.css`: one light set and one dark set. The dark set applies when the visitor's device asks for dark, or when the owner forces it with `<html data-theme="dark">` (`data-theme="light"` forces light).
- **Same page structure.** Skip link, header with site links, one `main`, a hidden `h1`, an `h2` for every window, labelled fields, and chat logs marked `role="log"` with `aria-live="polite"` so a screen reader reads new lines without stealing focus.
- **Status never depends on colour alone.** Every status has a word beside it.
- **One column below about 640 px** (A) or 736 px (B). Breakpoints are in `em`, so a visitor with large text gets the one-column layout sooner instead of a squeezed three-column one. On a phone the room list and people list start folded behind a "Show list" button so the chat comes first.
- **Member text is added as text**, never as HTML, in the sample scripts too.

## The colours an owner would change

Both looks use the same variable names. An owner who only wants "my colours" changes the first four. The rest can stay as they are, but every one can be set.

| Variable | What it colours | Owner would usually change it? |
| --- | --- | --- |
| `--c-page` | The background behind everything | Yes |
| `--c-panel` | Windows, text fields, the chat log | Yes |
| `--c-ink` | Main text. In A also the window tabs and main buttons | Yes |
| `--c-accent` | Links, the "you are here" mark, and in B the chosen row and main buttons | Yes |
| `--c-accent-ink` | Text sitting on the accent colour | Only with `--c-accent` |
| `--c-panel-alt` | Hover rows, ruled lines, quiet bands | Sometimes |
| `--c-ink-soft` | Times, hints, secondary text | Sometimes |
| `--c-line` | Window and button outlines | Sometimes |
| `--c-rule` (A only) | Field outlines and dotted leaders | Rarely |
| `--c-me` | Your own screen name in chat | Rarely |
| `--c-system` | "has entered the room" lines | Rarely |
| `--c-online`, `--c-away`, `--c-offline` | Status marks and words | Rarely |
| `--c-focus` | The keyboard focus ring | Rarely |
| `--c-bar`, `--c-bar-ink` (B only) | The solid top bar and its text | Sometimes |

**A risk to plan for in stage 1:** an owner can pick colours that fail contrast. The settings loader should measure the owner's pairs (the script used here is about 60 lines) and warn at start-up, not silently ship unreadable text.

---

## Direction A: "Front Desk"

**Idea.** The site is a small hotel lobby and you are looking at the desk: a nameplate, a room directory, a guest register. Windows are sheets of paper with a slanted folder tab, lists are directory rows with dotted leaders running to the head count, and the chat log is ruled like a register. It is warm, readable and a little formal, and the playfulness comes from the place it suggests instead of from decoration.

**Palette**

| Variable | Light | Dark |
| --- | --- | --- |
| `--c-page` | `#e6dfcc` | `#12151b` |
| `--c-panel` | `#fbf8ee` | `#1d222b` |
| `--c-panel-alt` | `#efe9d7` | `#272d38` |
| `--c-ink` | `#1c2230` | `#ece7d8` |
| `--c-ink-soft` | `#4a5262` | `#b5b0a2` |
| `--c-line` | `#1c2230` | `#a09a88` |
| `--c-rule` | `#7d7767` | `#858c9a` |
| `--c-accent` | `#8f2a18` | `#f0a08a` |
| `--c-accent-ink` | `#fffaf0` | `#1b0f0a` |
| `--c-me` | `#1d4f80` | `#8fc0ee` |
| `--c-system` | `#2a5f38` | `#9fd0a8` |
| `--c-online` / `--c-away` / `--c-offline` | `#1f6b3a` / `#7a4f00` / `#5a6170` | `#7fd09a` / `#e8b860` / `#a3a9b5` |
| `--c-focus` | `#0f4fc4` | `#ffd75e` |

**Type.** Two system stacks, no downloads. Body text and chat use the device's own interface font (`system-ui`, then Segoe UI, Roboto, Noto Sans, Arial) at 15 px. Window tabs, the nameplate and list headings use the device's book serif (Iowan Old Style, Palatino, Georgia, Noto Serif) in spaced capitals. All sizes are in `rem`.

**How things are drawn**

- **Windows.** A dark tab with a slanted right edge sits on the top-left corner of a paper sheet with a 1 px outline and a 3 px top edge. Tools for that window (a count, "Leave room", "Close") sit to the right of the tab. No title-bar strip, no gradient, no close/minimise glyphs, no drop shadow.
- **Header.** The site name in a double-ruled nameplate, plain text links with an accent underline on the current page, and a double rule under the whole header.
- **Lists.** One row per item, 28 px tall, with a hairline between rows. In the room list a dotted leader runs from the room name to "12/23". The room you are in gets a thick accent edge on the left, bold text and a small boxed "HERE" tag. A full room gets a boxed "FULL" tag.
- **Buttons.** Square-cornered, 1 px outline with a heavier bottom edge that flattens when pressed. Main actions ("Send", "Save status") are filled with the ink colour.
- **Fields.** Paper-coloured with a darker top edge, label always visible above.
- **Status marks.** A filled circle for online, a half-filled circle for away, a dotted hollow circle for offline, each followed by the word. An away message sits under the name in a tinted strip with an amber edge.
- **Chat lines.** Time in a narrow grey column, name in bold with a colon, your own name in blue, system lines in green italics.

**Sounds.** Wooden and soft, like something tapped on a desk. Sign-on: two struck-bar notes going up (a G then the D above it, about a tenth of a second apart, each fading over half a second). Sign-off: the same instrument going down (C then the F below), with a longer tail on the second note. New instant message: one light, higher tap. Each note is a sine wave with one quiet overtone and a fast fade. They are generated in the browser with the Web Audio API, so there are no sound files. The "Hear it" buttons on the buddy page play them.

**Strengths**

- Easiest to read for long stretches, which matters most for boards and profiles.
- Proportional text copes with long screen names, long room names, and languages with long words or non-Latin scripts.
- Reads as friendly to people who never used a 1990s online service.
- The "place" idea gives names to things we still have to build (directory, register, notice board, front desk for owner tools).

**Weaknesses**

- Looser line spacing than B: a chat line is 26 px tall against B's 21 px, so lists and logs hold about a fifth fewer rows in the same height.
- The warm paper palette is the personality. An owner who swaps in cold or very bright colours loses some of it, though the tabs and leaders remain.
- The slanted tab uses `clip-path`. Browsers without it show a square tab (still fine).
- The ruled chat log relies on every line having the same height, so anything taller than text (which we do not plan) would break the ruling.

**Effort to carry it across the rest of the site:** medium, about 2 to 3 builder days of styling on top of each stage's own work. Boards map directly onto the ledger rows (topic, dotted leader, reply count) and a post is a sheet of paper. Profiles are a sheet with a nameplate. Owner tools need one new piece, a plain data table, which the ledger rows nearly are already.

## Direction B: "Wire"

**Idea.** The site is a text service coming down a wire: one fixed-width typeface, thin outlined panes with their titles sitting on the outline, a solid bar across the top, and a hint line across the bottom. Everything lines up in columns, the chosen row is a solid block of colour, and each room shows a 23-step meter of how full it is. It is the tighter and more distinctive of the two, and feels most like a machine you have dialled into.

**Palette**

| Variable | Light | Dark |
| --- | --- | --- |
| `--c-page` | `#f2efe4` | `#0f1417` |
| `--c-panel` | `#fbf9f1` | `#151c20` |
| `--c-panel-alt` | `#e4e0d0` | `#212b31` |
| `--c-ink` | `#182019` | `#dbe4d6` |
| `--c-ink-soft` | `#49554c` | `#a3b0a4` |
| `--c-line` | `#647067` | `#6c7b72` |
| `--c-accent` | `#0f5c4a` | `#f3bb4d` |
| `--c-accent-ink` | `#ffffff` | `#1a1200` |
| `--c-me` | `#7a3d00` | `#7dd3c8` |
| `--c-system` | `#2f5d1e` | `#b4d48a` |
| `--c-online` / `--c-away` / `--c-offline` | `#1d6b2f` / `#7a4b00` / `#59635c` | `#8fd98f` / `#f3bb4d` / `#9aa6a0` |
| `--c-focus` | `#a0320f` | `#ffffff` |
| `--c-bar` / `--c-bar-ink` | `#182019` / `#f2efe4` | `#dbe4d6` / `#0f1417` |

**Type.** One system fixed-width stack for everything (`ui-monospace`, Cascadia Mono, SF Mono, Menlo, Consolas, DejaVu Sans Mono) at 14 px. Hierarchy comes from capitals, letter-spacing and weight, not from size.

**How things are drawn**

- **Panes.** A single 1 px outline with the title in spaced capitals sitting on the top line, and that pane's tools sitting on the same line at the right. Panes are the same colour as the page. Only chat logs and fields are lighter.
- **Header and footer.** A solid bar across the top with the site name in capitals followed by a small block cursor (it blinks five times and stops, and does not blink at all for people who ask for reduced motion). The current page is cut out of the bar like a tab. A thin line at the bottom carries key hints.
- **Lists.** Fixed columns, 26 px rows, no lines between rows. The chosen row is filled with the accent colour and starts with `>`. Section labels are followed by a dashed rule. Each room has a 23-step meter beside its count on wide screens (decoration only; the number carries the meaning and the meter is hidden from screen readers).
- **Buttons.** Square, 1 px outline, and they flip to solid on hover. Main actions are filled with the accent colour.
- **Fields.** Lighter than the page, 1 px outline, label above ending in a colon.
- **Status marks.** The word is the mark: `+ on`, `~ away`, `- off` in a fixed column before the name, coloured and (for on and away) bold. An away message is indented under the name behind a thin amber line. Small labels are bracketed: `[host]`, `[full]`, `[you]`.
- **Chat lines.** Three columns on wide screens: time, name right-aligned in bold, text. System lines put `***` in the name column and are green. On a phone the text drops under the name.
- **Buddy groups.** `[-] FRIENDS ------ 3/5`, with `[+]` when folded.

**Sounds.** Small electronic blips, like keys on a pocket keyboard, never harsh. Sign-on: three very short notes stepping up (A, C sharp, E), the last held slightly longer. Sign-off: two notes stepping down (E to A), the second fading out. New instant message: a quick double tick on one high note. Each is a triangle wave through a low-pass filter so it has no buzz, generated in the browser. The "Hear it" buttons play them.

**Strengths**

- Most distinctive, and unmistakably not a modern chat app.
- Tightest rows (21 px a line). Columns make chat easy to scan by name, and owner tools (reports, logs) are tables by nature.
- The instant message docks full-width under the room, so a conversation has room to breathe. The cost is fewer room lines on screen (17 against A's 20 at 1280×800).
- Fewest drawn parts, so least CSS to carry forward (306 lines against A's 315, and no shapes to maintain).
- Re-colours well: with almost any two contrasting colours it still looks intended.

**Weaknesses**

- Fixed-width type is tiring for long board posts and profile text, which is half of what is left to build.
- Fixed columns handle long names worse. A 20-character screen name or a long room name wraps sooner, and wide scripts (Chinese, Japanese, Korean, Arabic) will not hold the column grid at all.
- Reads as "technical" to some people. A cooking or neighbourhood site may find it cold.
- The dark set is the one that looks best, and the light set is plainer. Owners who want light get the weaker half.
- Fixed-width fonts differ more between devices than interface fonts do, so the look varies more.

**Effort to carry it across the rest of the site:** low for owner tools and board lists (about 1 to 2 builder days), higher for board reading pages and profiles (another 1 to 2 days), because long text will need its own rules: probably a proportional font for post bodies, which then has to be made to sit comfortably inside a fixed-width frame.

---

## Comparison

| | A, "Front Desk" | B, "Wire" |
| --- | --- | --- |
| First impression | A place you walk into | A machine you connect to |
| Height of one chat line | 26 px | 21 px |
| Room chat lines visible at 1280×800 (measured) | 20, because the instant message sits in the side column | 17, because the instant message docks under the room |
| Long reading (boards, profiles) | Good | Needs extra work |
| Long names and other languages | Good | Weaker |
| Owner tools (tables, logs) | Fine | Natural fit |
| Looks right in owner's own colours | Usually | Almost always |
| Better half | Light | Dark |
| Risk of feeling dated in the wrong way | Low | Some: "terminal look" is a familiar style |
| CSS size | 315 lines | 306 lines |

Both pass every check below equally, so accessibility does not separate them. What separates them is who feels at home, and how well each survives the pages we have not built yet.

## Recommendation

**Build A, "Front Desk",** and borrow two things from B.

Lobby23 is for everyone, and most of what is still to build is reading: board topics, replies and profile pages. A is comfortable for that today. B would need a second type treatment before boards could ship. A also bends better to names and languages we cannot predict.

From B, carry over (1) the 23-step room meter, which is the most "Lobby23" detail in either sample and works just as well beside A's dotted leaders, and (2) the fixed-column time and name layout as a member setting called something like "compact chat", for people who want tighter lines.

If the owner prefers B, it is a sound choice and slightly cheaper for stage 3. The stage 5 spec should then decide the long-text treatment before any board page is built.

---

## Checks run

All checks ran in the pre-installed Playwright with headless Chromium, against the files on disk. Scripts are kept outside the repo.

### Screenshots and overflow (measured)

16 screenshots taken: 4 pages × 2 sizes × 2 colour schemes. For each one the script compared the page's scroll width with the window width and looked for any element reaching past the right or left edge.

| Check | Result |
| --- | --- |
| Horizontal overflow at 360 px, all 4 pages, light and dark | None. Scroll width 360 in all 8 |
| Horizontal overflow at 1280 px | None. Scroll width 1280 in all 8 |
| Elements outside the window edges | 0 in all 16 |
| Network requests other than the local files | 0 in all 16 |
| Script errors | 0 in all 16 |
| Emoji characters in page text | 0 on all 4 pages |

### Large text and zoom (measured)

| Check | Result |
| --- | --- |
| 200% page zoom of a 1280×800 window (640×400 CSS px), 4 pages | No horizontal overflow, no clipped labels |
| 400% zoom (320×256 CSS px, the WCAG reflow size), 4 pages | No horizontal overflow, no clipped labels |
| Browser default font set to 32 px (text-only 200%), 1280 wide, 4 pages | No overflow. Layout drops to one column |
| Browser default font 32 px at 360 wide, 4 pages | No page overflow. On B's chat page one small count label pokes past its pane edge; nothing is cut off. This combination is beyond what WCAG asks |

### Keyboard (measured)

The script pressed Tab through every page at both sizes in both schemes (16 runs) and, at each stop, read the focus ring's style, width and colour, measured the ring colour against the surface behind it, checked the element was on screen, and measured its size.

| Check | Result |
| --- | --- |
| Every visible control reached by Tab | Yes: 40 of 40 on chat at 1280, 17 of 17 at 360 (lists folded), 31 of 34 on buddies (the other 3 are inside the folded Family group, and are reached once it is opened) |
| Focus ring present, at least 2 px, at least 3:1 | All stops, 0 problems in 16 runs. Ring is 3 px solid |
| Lowest focus ring contrast | A light 5.38, A dark 11.50, B light 6.17, B dark 14.20 |
| Smallest target | 24 px (WCAG 2.2 asks for 24) |
| Order | Skip link, site name, site links, Sign off, room buttons, rooms, Leave room, chat log, message box, Send, people, instant message. Same order as on screen |
| Typing a line and pressing Enter | Line added to the log; pasted `<b>` tags shown as text, 0 elements created |
| Show list / Hide list with Enter at 360 px | Works, `aria-expanded` updates, width stays 360 |
| Close on the instant message | Window hides, focus moves to that person's Message button; Enter reopens it with focus in the message box |
| Buddy page: status, add buddy, fold group, sound buttons | All work from the keyboard, 0 script errors |

### Structure for screen readers (measured by script, not by listening)

| Check | Result |
| --- | --- |
| Page language set | `en` on all 4 |
| One `h1` per page, no skipped heading levels | Yes |
| Landmarks | One `header`, one `main`, labelled `nav`s, on every page |
| Fields without a label | 0 |
| Buttons or links without a name | 0 |
| Unnamed sections | 0 |
| Chat logs | `role="log"`, `aria-live="polite"`, each named ("Chat in The Lobby", "Instant messages with MapleStreet") |

### Reduced motion (measured)

With "reduce motion" requested: 0 animated elements, 0 smooth-scrolling elements, 0 transitions, on all 4 pages. Without it, the only motion is smooth scrolling of the chat log and, in B, the cursor that blinks five times.

### Contrast (measured)

The script walks every piece of text on both pages of each look, in each scheme, with all folded parts opened, and reads the actual text colour and the actual background behind it. It does the same for control outlines and status marks. Text needs 4.5:1. Outlines and marks need 3:1.

**Result: 81 distinct pairs measured (text, control outlines and status marks, across both looks and both schemes), 0 failures.** Lowest text ratio in each set: A light 4.90, A dark 6.76, B light 5.42, B dark 7.36.

Every pair, lowest first within each kind ("Example" is the CSS class of one element that uses the pair):

**A, light**

| Kind | Colour | On | Ratio | Needs | Example |
| --- | --- | --- | --- | --- | --- |
| control | `#4a5262` | `#fbf8ee` | 7.39 | 3 | INPUT. (border) |
| control | `#1c2230` | `#e6dfcc` | 11.96 | 3 | BUTTON.btn btn-small only-na |
| control | `#1c2230` | `#fbf8ee` | 14.96 | 3 | BUTTON.btn btn-small (border |
| mark | `#1f6b3a` | `#e6dfcc` | 4.90 | 3 | mark mark-on |
| mark | `#5a6170` | `#fbf8ee` | 5.85 | 3 | mark mark-off |
| mark | `#7a4f00` | `#efe9d7` | 5.87 | 3 | mark mark-away |
| mark | `#1f6b3a` | `#fbf8ee` | 6.13 | 3 | mark mark-on |
| mark | `#7a4f00` | `#fbf8ee` | 6.71 | 3 | mark mark-away |
| text | `#1f6b3a` | `#e6dfcc` | 4.90 | 4.5 | state state-on |
| text | `#5a6170` | `#fbf8ee` | 5.85 | 4.5 | state state-off |
| text | `#4a5262` | `#e6dfcc` | 5.90 | 4.5 | SPAN |
| text | `#1f6b3a` | `#fbf8ee` | 6.13 | 4.5 | state state-on |
| text | `#7a4f00` | `#fbf8ee` | 6.71 | 4.5 | state state-away |
| text | `#2a5f38` | `#fbf8ee` | 7.08 | 4.5 | sys |
| text | `#4a5262` | `#fbf8ee` | 7.39 | 4.5 | SPAN |
| text | `#8f2a18` | `#fbf8ee` | 7.87 | 4.5 | tag tag-here |
| text | `#1d4f80` | `#fbf8ee` | 7.96 | 4.5 | who |
| text | `#1c2230` | `#e6dfcc` | 11.96 | 3 | sr-only |
| text | `#1c2230` | `#efe9d7` | 13.10 | 4.5 | sr-only |
| text | `#fbf8ee` | `#1c2230` | 14.96 | 4.5 | skip |
| text | `#1c2230` | `#fbf8ee` | 14.96 | 3 | A |

**A, dark**

| Kind | Colour | On | Ratio | Needs | Example |
| --- | --- | --- | --- | --- | --- |
| control | `#a09a88` | `#1d222b` | 5.68 | 3 | BUTTON.btn btn-small (border |
| control | `#a09a88` | `#12151b` | 6.50 | 3 | BUTTON.btn btn-small only-na |
| control | `#b5b0a2` | `#1d222b` | 7.37 | 3 | INPUT. (border) |
| control | `#ece7d8` | `#1d222b` | 12.91 | 3 | INPUT. (border) |
| mark | `#a3a9b5` | `#1d222b` | 6.76 | 3 | mark mark-off |
| mark | `#e8b860` | `#272d38` | 7.54 | 3 | mark mark-away |
| mark | `#7fd09a` | `#1d222b` | 8.66 | 3 | mark mark-on |
| mark | `#e8b860` | `#1d222b` | 8.71 | 3 | mark mark-away |
| mark | `#7fd09a` | `#12151b` | 9.92 | 3 | mark mark-on |
| text | `#a3a9b5` | `#1d222b` | 6.76 | 4.5 | state state-off |
| text | `#b5b0a2` | `#1d222b` | 7.37 | 4.5 | SPAN |
| text | `#f0a08a` | `#1d222b` | 7.68 | 4.5 | tag tag-here |
| text | `#8fc0ee` | `#1d222b` | 8.32 | 4.5 | who |
| text | `#b5b0a2` | `#12151b` | 8.44 | 4.5 | SPAN |
| text | `#7fd09a` | `#1d222b` | 8.66 | 4.5 | state state-on |
| text | `#e8b860` | `#1d222b` | 8.71 | 4.5 | state state-away |
| text | `#9fd0a8` | `#1d222b` | 9.17 | 4.5 | sys |
| text | `#7fd09a` | `#12151b` | 9.92 | 4.5 | state state-on |
| text | `#ece7d8` | `#272d38` | 11.19 | 4.5 | sr-only |
| text | `#1d222b` | `#ece7d8` | 12.91 | 4.5 | skip |
| text | `#ece7d8` | `#1d222b` | 12.91 | 3 | A |
| text | `#ece7d8` | `#12151b` | 14.79 | 3 | sr-only |

**B, light**

| Kind | Colour | On | Ratio | Needs | Example |
| --- | --- | --- | --- | --- | --- |
| control | `#647067` | `#f2efe4` | 4.50 | 3 | INPUT. (border) |
| control | `#0f5c4a` | `#f2efe4` | 6.88 | 3 | BUTTON.btn btn-main (border) |
| control | `#f2efe4` | `#182019` | 14.48 | 3 | BUTTON.btn btn-small (border |
| control | `#182019` | `#f2efe4` | 14.48 | 3 | BUTTON.btn btn-small (border |
| mark | `#59635c` | `#f2efe4` | 5.42 | 3 | st st-off |
| mark | `#1d6b2f` | `#f2efe4` | 5.71 | 3 | st st-on |
| mark | `#7a4b00` | `#f2efe4` | 6.44 | 3 | st st-away |
| text | `#59635c` | `#f2efe4` | 5.42 | 4.5 | st st-off |
| text | `#1d6b2f` | `#f2efe4` | 5.71 | 4.5 | st st-on |
| text | `#7a4b00` | `#f2efe4` | 6.44 | 4.5 | st st-away |
| text | `#49554c` | `#f2efe4` | 6.79 | 4.5 | list-title |
| text | `#7a3d00` | `#f2efe4` | 7.31 | 4.5 | nm you |
| text | `#2f5d1e` | `#fbf9f1` | 7.36 | 4.5 | who |
| text | `#49554c` | `#fbf9f1` | 7.41 | 4.5 | TIME |
| text | `#ffffff` | `#0f5c4a` | 7.92 | 4.5 | skip |
| text | `#7a3d00` | `#fbf9f1` | 7.98 | 4.5 | who |
| text | `#f2efe4` | `#182019` | 14.48 | 4.5 | A |
| text | `#182019` | `#f2efe4` | 14.48 | 4.5 | A |
| text | `#182019` | `#fbf9f1` | 15.82 | 4.5 | who |

**B, dark**

| Kind | Colour | On | Ratio | Needs | Example |
| --- | --- | --- | --- | --- | --- |
| control | `#6c7b72` | `#0f1417` | 4.16 | 3 | INPUT. (border) |
| control | `#f3bb4d` | `#0f1417` | 10.62 | 3 | BUTTON.btn btn-main (border) |
| control | `#0f1417` | `#dbe4d6` | 14.20 | 3 | BUTTON.btn btn-small (border |
| control | `#dbe4d6` | `#0f1417` | 14.20 | 3 | BUTTON.btn btn-small (border |
| mark | `#9aa6a0` | `#0f1417` | 7.36 | 3 | st st-off |
| mark | `#f3bb4d` | `#0f1417` | 10.62 | 3 | st st-away |
| mark | `#8fd98f` | `#0f1417` | 11.03 | 3 | st st-on |
| text | `#9aa6a0` | `#0f1417` | 7.36 | 4.5 | st st-off |
| text | `#a3b0a4` | `#151c20` | 7.63 | 4.5 | TIME |
| text | `#a3b0a4` | `#0f1417` | 8.21 | 4.5 | list-title |
| text | `#7dd3c8` | `#151c20` | 9.86 | 4.5 | who |
| text | `#b4d48a` | `#151c20` | 10.44 | 4.5 | who |
| text | `#7dd3c8` | `#0f1417` | 10.61 | 4.5 | nm you |
| text | `#f3bb4d` | `#0f1417` | 10.62 | 4.5 | st st-away |
| text | `#1a1200` | `#f3bb4d` | 10.64 | 4.5 | skip |
| text | `#8fd98f` | `#0f1417` | 11.03 | 4.5 | st st-on |
| text | `#dbe4d6` | `#151c20` | 13.19 | 4.5 | who |
| text | `#0f1417` | `#dbe4d6` | 14.20 | 4.5 | A |
| text | `#dbe4d6` | `#0f1417` | 14.20 | 4.5 | A |

### Not checked

- **No real screen reader.** Structure was checked by script. Nobody has listened to these pages in NVDA, JAWS, VoiceOver or TalkBack. The experience reviewer should do that at the stage that builds the real pages.
- **Chromium only.** Firefox and Safari were not run. The CSS avoids new features (`clip-path` and `color-scheme` are the newest things used), so I expect no surprises, but that is **inferred**.
- **Sounds were not heard.** The machine has no audio. The tone code runs without errors (**measured**), and the descriptions above are what the numbers should produce (**inferred**).
- **Hover and pressed colours** were not put through the contrast script. They reuse pairs that were measured, so I expect them to pass (**inferred**).
- **Windows high-contrast mode** has a few rules written for it but was not run.
- **Right-to-left languages** were not tried.
- **Fonts differ by device.** The screenshots show this machine's fallback fonts, not Segoe UI, San Francisco or Palatino.
- **Boards, profiles, sign-in and owner tools** are described, not drawn.
- The samples keep their script inside the page and use four inline `style` attributes. The real pages should keep script in `app.js` and styles in `style.css` so a strict content security policy can be used.
