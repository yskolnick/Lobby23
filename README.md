# Lobby23

Anonymous drop-in chat rooms for anyone, old-school AOL style.

- **Anonymous** — everyone gets a random screen name (like `FunkyWaffle209`); no sign-up. Click your name to change it.
- **Random topics** — a set of always-on rooms, plus a 🎲 *Random Room* button.
- **Come and go** — enter or leave any room whenever. "*** X has entered the room" notices and door sounds included.
- **Make your own room** — it disappears when the last person leaves.
- **Messages are not saved** — they live only on screens of people in the room at the time. The server does keep a little data to run rooms and moderation; see [What is stored](#what-is-stored).
- **IMs** — click a name to send a private message, AOL style.
- **Self-policing** — swear filter, one-click Ignore, Report (3 reports = kicked), room hosts can kick, repeat offenders get a 24-hour ban. Details in [docs/MODERATION.md](docs/MODERATION.md).
- Rooms cap at 23 people (the classic AOL limit). Basic spam rate-limiting built in.
- **Free, forever** — runs entirely on Cloudflare's free plan and sleeps when idle. No accounts, no separate database, no bills.

**Status:** there is no live site at the moment. To run it, see [Run it](#run-it) for a local copy or [docs/SETUP.md](docs/SETUP.md) to deploy your own.

## Handing it off

- [docs/SETUP.md](docs/SETUP.md) — set it up from zero in your own Cloudflare account (20 minutes, $0).
- [docs/MODERATION.md](docs/MODERATION.md) — how troublemakers are handled and how to tune it.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — how the pieces fit, for whoever changes the code next.

## Run it

```bash
npm install
npm start        # local dev server at http://localhost:8787
npm test
npm run deploy   # publish to Cloudflare Workers (needs CLOUDFLARE_API_TOKEN)
```

Runs on Cloudflare Workers: a single Durable Object holds every room and WebSocket connection, and the page is served as static assets.

## What is stored

Chat messages and IMs are never written to storage. These are:

- **Rooms people make:** the name, topic and the host's network address, until the room empties.
- **Moderation records:** network addresses tied to reports, kicks, strikes and bans, with times. Reports also include the reported screen name. Reports count for 10 minutes, kicks for 15 minutes, strikes and bans for 24 hours. Expired records are removed the next time a moderation record is saved, so they can stay longer on a quiet site.

A redeploy disconnects everyone, so rooms people made close. Kicks and bans carry over.

## License and responsibility

Lobby23 is free to use, change and share under the [MIT License](LICENSE).

It comes as is, with no warranty that it works or suits your purpose. The authors are not liable for how it is used or for what happens on sites that run it.

If you run a copy, it is your site. You are responsible for its members, its content, its moderation and the laws that apply to it.
