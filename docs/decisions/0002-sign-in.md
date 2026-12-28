# 0002 Sign-in

Status: **decided by the owner's ruling of 2026-12-28** (last section of `docs/build/DECISIONS-GATE1.md`). This record fills in how. Revised after the second spec check. Points that need the owner's OK at Gate 2 are marked.

## Context

- The owner's ruling: Lobby23 must not hand-write sign-in protocol code. Each site owner chooses a sign-in provider.
- Passwords were already out (96 ms measured against a 10 ms limit, `research/sign-in.md`).
- `research/provider-sign-in.md`: one library, `openid-client` (MIT), does the whole OpenID Connect exchange on Workers. It adds 3 packages and 35 KiB. Start plus callback used 3.1 to 3.8 ms of processor time in total, locally (measured). By default it does **not** check the ID token's signature; one setting turns that on (measured).
- A provider's "verified email" is not equally strong everywhere. Google vouches fully only for Gmail and Workspace addresses (`research/hosted-sign-in.md` section 4). So **nothing in Lobby23 grants power or hands over an account because of an email**.
- No provider account was opened and nothing was deployed. Every provider fact below is "documented", not tested.

## Options considered

| Option | Result |
| --- | --- |
| Our own emailed links, Google check and passkey checker on Web Crypto | Rejected by the owner |
| Better Auth | Failed its trial (0003) |
| A hosted service chosen by us for every site | Rejected: the owner wants each site owner to choose |
| `oauth4webapi` (smaller) | Not chosen: we would call each check in the right order ourselves |
| **Standard OpenID Connect through `openid-client`, provider chosen per site** | **Chosen** |

## Decision

**One provider per site.** The settings file (0006) names it.

| Preset | Who can sign in | Owner needs | Notes (documented, untested) |
| --- | --- | --- | --- |
| `google` | People with a Google account | A Google Cloud web client | No middleman; shuts out people without Google; the most setup screens |
| `kinde` | Anyone with an email (Kinde emails a code) | A free Kinde account | Kinde advises your own sender before going live |
| `logto` | Anyone with an email (Logto emails a code) | A free Logto Cloud production tenant | Region cannot be changed later |
| `oidc` | Whatever the provider allows | Any standard OpenID Connect provider's address | The route for Neon Auth or a self-hosted provider later. The owner is trusting that provider |
| `mock` | Local and tests only | Nothing | `oauth2-mock-server`, dev only. Refused unless the site is on `localhost` |

Not offered: Microsoft (email claim not guaranteed), GitHub (not OpenID Connect), Neon Auth as a preset (beta, no hosted sign-in page).

**The flow.** Two routes of ours, both thin calls into the library, both in the Worker (0013):

1. `POST /auth/start` (passes the `Origin` rule like every POST): the library makes `state`, `nonce` and the PKCE value. We put them in a 10-minute cookie (0004) with what the person is doing (sign in, join, accept new rules, delete their account) and their answers (screen name, 18+ tick, rules version accepted, invite or setup code, and for deletion the keep-or-delete choice for posts and, if signed in, their member ID). **Nothing is written to the database.** The reply is the provider's address to go to.
2. `GET /auth/callback`. This is **the one route that changes things on a GET**, because the provider sends the browser back with a plain visit. It is safe because it does nothing unless the request carries our HttpOnly sign-in cookie and a `state` equal to the one inside it, plus the provider's one-time code; another site cannot make a victim's browser hold a cookie and `state` that match. Without a match it is refused before any outside call. Then the library swaps the code and checks issuer, audience, expiry, `state`, `nonce`, PKCE and, with `enableNonRepudiationChecks` on, the signature. We require `email_verified` to be exactly `true` (from the ID token, or the provider's user-info call if the token lacks it). Only then is the object called, once.

**Everything in the cookie is the person's own claim and is checked again at the callback**, in the object: the screen name against the name rules and for being free; the 18+ tick; that the rules version accepted is the current one; that the invite is still good. The cookie is not signed and does not need to be.

**Who you are.** An account is keyed on **issuer + subject**. Accounts are never joined, moved or given rights because of an email. The verified email is stored for the owner's use (lower-cased, trimmed) and refreshed when the provider reports a different verified one.

**Joining.** A new issuer + subject needs a valid invite unless the site is open. The member row and session are made in one transaction at the callback; the invite counts as used then; if two people race for one invite the second is told it was used.

**Where the callback sends people.** A session is made only when nothing more is needed. Otherwise the person lands on one static page, `notice.html`, with a short code after the `#` and no private data:

| Case | Page shows |
| --- | --- |
| No account, no join answers (pressed "Sign in" by mistake) | "You need to join first", with the join form if the site is open or they have an invite |
| Name taken meanwhile; invite used or lapsed | The join form again, saying which |
| Member must accept new rules or tick 18+ | The rules or the box; accepting runs sign-in again (usually silent at the provider) |
| Email not verified | "Your sign-in service has not confirmed your email" |
| Suspended, or timed out in stage 2 | The picked reason (one of a fixed list) and the end date, both passed as codes after the `#`; and "delete my account" |
| Account deleted | "Your account is gone", with the provider note from DATA.md |

**The owner: a setup code, not an email.** *(Changed after the second spec check; replaces `OWNER_EMAIL`.)* The owner makes a long random code (the setup guide gives a one-line command) and saves it as the Worker secret `OWNER_SETUP_CODE`. Anyone who enters that exact code on the join form (in place of an invite) or on their account page becomes an owner. From then on ownership belongs to that **account** (issuer + subject).

- The code works once: the object remembers its SHA-256 as used. To claim again (a lost owner, or a locked-out one) the person with the Cloudflare account sets a **new** code.
- At least 32 characters; shorter codes are refused by the settings check. Five wrong tries a day per account.
- A site with no owner yet shows "setup is not finished" to anyone who signs in, with a pointer to the setup guide.

**Locked-out owner.** Wrong provider settings: fix `site.json` or the secret in Cloudflare and deploy again; existing sessions keep working meanwhile. Lost provider account: set a new setup code and claim with a new account.

**Suspended members** get no session; they land on the notice above.

**Deleting an account needs proof that is checked.**

- Deletion always runs through the two routes with "delete" as the purpose. The account deleted is **the one whose issuer + subject the provider has just proven**. If the request was started from a signed-in session, the proven identity must equal that session's member, or nothing happens.
- Where the provider supports it we ask for a fresh sign-in (`max_age` of 5 minutes) and pass the same value to the library, which then **refuses** an answer without a recent enough sign-in time. Each preset records whether this works.
- **Google cannot be made to ask again** (its documented prompts do not include one). On Google sites the proof shows only that this browser is signed in to that Google account, so someone at a member's unlocked browser could delete the account. The delete screen makes the member type their screen name, which stops accidents, not attackers. THREATS.md states this residual.
- Whether Kinde and Logto honour `max_age` is not known; it is tried at the stage 2 test deploy if one of them is registered, and the stage 2 spec records the answer per preset.

**Changing provider later: not supported in 1.0.** *(Changed after the second spec check.)* Subjects differ between providers, and the only way to carry accounts across without the old provider's help is to match emails, which would let anyone the new provider wrongly vouches for take over an account. So in 1.0, if an owner changes provider, members start new accounts; old accounts stay until the owner removes them (their screen names free up 30 days after). A safe move (sign in with the old provider and the new one in the same sitting) is parked. *(Gate 2 question 7.)*

**Passkeys.** None of ours in 1.0, and no passkey library. *(Gate 2: changes the owner's earlier "yes, as an extra". The reviewed library adds 25 packages and 341 KiB; our own passkey step is parked.)*

**Lobby23 sends no email.**

**Local and test sign-in.** The mock provider signs everyone in as the same person and sends no email claims by default (measured by the spec-checker). So `scripts/dev.js` and the test helper start it with a hook that sets the subject, email and `email_verified: true` for a chosen pretend person. Locally the sign-in button, when the provider is the mock, shows a "sign in as" list (Amy, Ben, Cal, the owner) so one person at home can be two friends in two browser windows. Tests pick the person the same way, and can make any claim wrong for the refusal tests. How the choice reaches the mock (a `login_hint` on the request, or a tiny local "next person" setter in the dev script) is settled by the first task of stage 2.

## What we still write ourselves

The two routes; our session (0004); sign out and sign out everywhere; invites; the setup code; suspensions; limits (0011); deletion. None is a protocol or a cipher: our only cryptographic calls are the platform's random bytes and SHA-256.

## Consequences

- **Every provider holds member emails outside the site**, under that company's terms and backups. DATA.md and the README say which company holds what.
- Deleting a Lobby23 account does not delete the person's record at Kinde, Logto or a generic provider. We keep the provider's ID for the person on an owner to-do list for up to 30 days *(Gate 2 question)*.
- Signing out of Lobby23 does not sign anyone out of their provider.
- If the provider is down, nobody can sign in; existing sessions go on.
- One runtime dependency: `openid-client`.

## Tests

Against the mock provider: good sign-in accepted; wrong state, nonce, PKCE value, issuer, audience, expired token, missing ID token, **damaged signature** and `alg: none` each refused; `email_verified` false, missing or the string "true" refused; an `http` issuer that is not `localhost` refused; `mock` refused off localhost; join answers changed in the cookie to break each rule are refused at the callback; deletion refused when the proven identity is not the session's member, and when a required sign-in time is missing or old; a used setup code refused; a known email under a new subject gets no rights and no existing account.

## Not confirmed, and how

| Fact | How |
| --- | --- |
| Google, Kinde and Logto accept a `workers.dev` callback address | Stage 2 test deploy, for whichever provider the owner registers. Others are labelled "untested" |
| Which presets honour `max_age` | Same deploy; recorded per preset in the stage 2 spec |
| Real delivery and caps of Kinde's and Logto's emailed codes | Only a live trial shows it |
| Processor time on a real free Worker | Stage 2 test deploy |
| How long Kinde and Logto keep deleted users in backups | Not known; README says provider backups are outside our times |

## Revisit when

- Owners need to change provider and keep accounts.
- A free provider offers a hosted page and passkeys with no card.
- `openid-client`'s single author stops maintaining it.
