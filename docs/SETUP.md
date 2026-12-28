# Setting up Lobby23 from scratch

> The copy you set up is your site. You are responsible for its members, content,
> moderation and the laws that apply to it. The software comes with no warranty;
> see [LICENSE](../LICENSE).

This is everything needed to run your own copy. Budget: **$0**. It runs on
Cloudflare's free plan and nothing here requires a credit card.

## What you need

- A free [Cloudflare](https://dash.cloudflare.com/sign-up) account.
- A free [GitHub](https://github.com) account (to keep the code).
- [Node.js](https://nodejs.org) 22 or newer on your computer.
- The code: `git clone https://github.com/yskolnick/lobby23` (or a fork of it).

## 1. Run it on your own computer first

```bash
cd lobby23
npm install
npm start
```

Open http://localhost:8787 in two browser windows. You'll get two different
screen names; join the same room in both and chat with yourself. `Ctrl+C` stops it.

`npm test` runs the automated checks (about 30 seconds). Do this before you
deploy any change.

## 2. Put it on the internet

```bash
npx wrangler login     # opens a browser; approve the request
npm run deploy
```

The last line printed is your public address, something like
`https://lobby23.<your-account>.workers.dev`. Send it to people. That's it.

Every time you change the code, run `npm run deploy` again. A deploy takes
about ten seconds and clears any rooms people made, which is fine.

### If the site shows a Cloudflare login page

Some accounts have Zero Trust → Access set to protect every Worker. Lobby23
must be public, so add an exception: in the Cloudflare dashboard go to
**Zero Trust → Access → Applications → Add an application → Self-hosted**,
pick the `lobby23` Worker as the destination, and add a single policy with
action **Bypass** and the rule **Everyone**. (Most new accounts
won't need this.)

### Optional: your own domain name

If you own a domain on Cloudflare, add it under
**Workers & Pages → lobby23 → Settings → Domains & Routes**. Nothing in the
code changes.

## 3. Keeping it free

Cloudflare's free Workers plan (as of 2026) gives you per day:

| Limit | Free plan | What that means for Lobby23 |
| --- | --- | --- |
| Requests | 100,000 | Each page load is ~4; each chat message counts as 1/20th of a request |
| Durable Object compute | 13,000 GB-seconds | The chat hub *hibernates* whenever nobody is typing, so an idle day costs ~0 |
| Durable Object storage | 5 GB | We store a few kilobytes (user rooms, kicks, bans) |

Very roughly, that's enough for a few thousand chatty people a day. If you
ever hit a limit, Cloudflare just refuses extra requests until midnight UTC;
it never charges you. There is no paid feature anywhere in this code.

Don't change `new_sqlite_classes` in `wrangler.jsonc` — SQLite-backed Durable
Objects are the ones available on the free plan.

## 4. Changing things

| Want to... | Edit |
| --- | --- |
| Rename rooms, add rooms, change topics | `OFFICIAL_ROOMS` at the top of `src/worker.js` |
| Change the room size limit, rate limit, kick/ban rules | the constants at the top of `src/worker.js` |
| Edit the swear-word list | `src/badwords.js` |
| Change the random screen names | `ADJECTIVES` / `NOUNS` in `src/worker.js` |
| Change how it looks | `public/style.css` (colors are at the top) |
| Change the text on the page | `public/index.html` |

After editing: `npm test`, then `npm run deploy`.

## 5. If something breaks

- **"wrangler: command not found"** → run `npm install` first.
- **Deploy says "not authorized"** → `npx wrangler login` again.
- **Tests hang** → something else is using port 8799; close it or change
  `PORT` in `test/worker.test.js`.
- **Nobody can connect / rooms don't load** → open the browser's developer
  console (F12). A `WebSocket` error usually means the deploy didn't finish.
- **Want to see what's happening live** → `npx wrangler tail` prints the
  server's log as people use it.
- To wipe all kicks and bans: deploy a version with a different `name` in
  `wrangler.jsonc`, or delete the Durable Object under **Workers & Pages →
  lobby23 → Settings → Bindings**.

See `ARCHITECTURE.md` for how the pieces fit together and `MODERATION.md`
for how troublemakers are handled.
