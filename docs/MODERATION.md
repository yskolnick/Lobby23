# Dealing with questionable characters

Lobby23 is anonymous, so there are no accounts to suspend and no moderators
on duty. Instead, the rooms police themselves, the way old AOL rooms mostly
did, with a few automatic backstops. Here is the whole system in order of
how often it kicks in.

## 1. Swear filter (always on)

Words in `src/badwords.js` are replaced with asterisks in chat messages, IMs,
room names and topics: "this is bullshit" shows as "this is b*******".
Screen names containing those words are refused outright.

It's a short, obvious list on purpose. Long filters just teach people creative
spelling. Add or remove words by editing that file and redeploying.

## 2. Ignore (one click, your eyes only)

Click a name in the "People Here" list → **Ignore**. You stop seeing that
person's messages and IMs; nobody else is affected and they aren't told. This
is the first thing to tell anyone who's annoyed: it fixes most problems
instantly and can't be abused.

## 3. Report → kick (the room decides)

Click a name → **Report**. When **3 different people** in the same room report
someone within **10 minutes**, that person is kicked:

- Everyone in the room sees "*** SoAndSo has been kicked from the room".
- They can't re-enter *that* room for **15 minutes**. Other rooms are fine.
- They get a strike (see below).

"Different people" means different network addresses, so one person opening
six tabs can't gang up on someone. A repeat report from the same person
doesn't count twice.

## 4. Room hosts can kick

Whoever created a room (the ★ next to their name) can kick anyone from it
instantly: click a name → **Kick from room**. The official rooms have no host.
If you make a room, you're responsible for it; if someone makes a nasty room,
leave and it disappears when it empties.

## 5. Three strikes → 24-hour ban

Three kicks within 24 hours, from any rooms, bans that network address from
the whole site for 24 hours. Their connection is dropped and they see
"You've been banned until ...". The site stores their network
address with the times of the kicks and the ban. The ban stops working after
24 hours, and the record is removed the next time a moderation record is saved.

## 6. Speed limits

- At most 5 messages every 5 seconds per person, so nobody can flood a room.
- At most 5 connections from one network address, so one person can't fill a
  room with puppets.
- Rooms cap at 23 people. Full is full.

## What this does NOT do, on purpose

- **No logs.** Messages aren't stored anywhere, so there's nothing to review
  after the fact. That's a feature for an anonymous chat, but it means you
  can't "look into" a complaint later. Ignore and Report are the tools.
- **No admin login.** There's no secret moderator mode; the person running the
  site has exactly the same buttons as everyone else. Keeping it that way
  means there's nothing to hack and nobody to pressure.
- **Links aren't clickable.** People can paste a web address but it shows as
  plain text, which takes most of the fun out of spamming.
- **No under-18 checks.** It can't verify anyone's age. Treat it as a space
  for adults you'd share the link with.

## Tuning the numbers

All of these are constants at the top of `src/worker.js`:

```
REPORTS_TO_KICK   = 3        people who must report someone
REPORT_WINDOW_MS  = 10 min   reports older than this don't count
KICK_COOLDOWN_MS  = 15 min   locked out of that room
STRIKES_TO_BAN    = 3        kicks before a ban
STRIKE_WINDOW_MS  = 24 h     how long kicks count toward a ban
BAN_MS            = 24 h     length of a ban
RATE_LIMIT        = 5 per 5 s
MAX_CONNECTIONS_PER_IP = 5
```

Change, run `npm test`, deploy. If people are getting kicked by cliques,
raise `REPORTS_TO_KICK` to 4 or 5. If trolls keep coming back, raise `BAN_MS`.

## Known weak spots

- Bans are by network address. Someone on a phone can switch between Wi-Fi
  and cellular to get a new one. On the other hand, a whole household or
  office shares one address, so a ban can catch bystanders. Both are the price
  of having no accounts.
- A determined troll can wait out a 15-minute kick. Three kicks ends it for a
  day, which has proven to be enough for most people to lose interest.
- If this ever grows beyond friends-of-friends, the next step would be a
  simple shared "host password" that lets a trusted few kick in any room.
  It's about 20 lines of code; it wasn't added because it means someone has
  to be on duty.
