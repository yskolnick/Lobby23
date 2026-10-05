# Jschmooze

Anonymous drop-in chat rooms, old-school AOL style.

- **Anonymous** — everyone gets a random screen name (like `FunkyWaffle209`); no sign-up. Click your name to change it.
- **Random topics** — a set of always-on rooms, plus a 🎲 *Random Room* button.
- **Come and go** — enter or leave any room whenever. "*** X has entered the room" notices and door sounds included.
- **Make your own room** — it disappears when the last person leaves.
- **Nothing is saved** — messages live only on screens of people in the room at the time.
- Rooms cap at 23 people (the classic AOL limit). Basic spam rate-limiting built in.

## Run it

```bash
npm install
npm start        # local dev server at http://localhost:8787
npm test
npm run deploy   # publish to Cloudflare Workers (needs CLOUDFLARE_API_TOKEN)
```

Runs on Cloudflare Workers: a single Durable Object holds every room and WebSocket connection in memory, and the page is served as static assets. Nothing is written to storage, so a redeploy clears all rooms.
