# 0002 Sign-in

Status: **decided by the owner's ruling of 2026-12-28** (last section of `docs/build/DECISIONS-GATE1.md`), which replaces the earlier version of this record. This record fills in how. Two points need the owner's OK at Gate 2 and are marked.

## Context

- The owner's ruling: Lobby23 must not hand-write sign-in protocol code. Each site owner chooses a sign-in provider.
- Passwords were already out (96 ms measured against a 10 ms limit, `research/sign-in.md`).
- `research/provider-sign-in.md`: one library, `openid-client` (MIT), does the whole OpenID Connect exchange on Workers. It adds 3 packages and 35 KiB. Start plus callback used 3.1 to 3.8 ms of processor time in total, locally (measured). By default it does **not** check the ID token's signature; one setting turns that on (measured).
- No provider account was opened and nothing was deployed. Every provider fact below is "documented", not tested.

## Options considered

| Option | Result |
| --- | --- |
| Our own emailed links, Google check and passkey checker on Web Crypto | Rejected by the owner |
| Better Auth | Failed its trial (0003) |
| A hosted service chosen by us for every site | Rejected: the owner wants each site owner to choose |
| `oauth4webapi` (smaller) | Not chosen: we would call each check in the right order ourselves, which is close to writing the protocol |
| **Standard OpenID Connect through `openid-client`, provider chosen per site** | **Chosen** |

## Decision

**One provider per site.** The settings file (0006) names it. Presets fill in the provider's address and setup notes:

| Preset | Who can sign in | Owner needs | Notes (documented, untested) |
| --- | --- | --- | --- |
| `google` | People with a Google account | A Google Cloud web client | No middleman; shuts out people without Google |
| `kinde` | Anyone with an email (Kinde emails a code) | A free Kinde account | Kinde advises your own sender before going live |
| `logto` | Anyone with an email (Logto emails a code) | A free Logto Cloud production tenant | Region cannot be changed later |
| `oidc` | Whatever the provider allows | Any standard OpenID Connect provider's address | The route for Neon Auth or a self-hosted provider later. The owner is trusting that provider's "verified" claim |
| `mock` | Local and tests only | Nothing | `oauth2-mock-server`, a dev-only package. Refused unless the site is on `localhost` |

Not offered: Microsoft (its email claim is not guaranteed correct), GitHub (not OpenID Connect; later), Neon Auth as a preset (beta, no hosted sign-in page).

**The flow.** Two routes of ours, both thin calls into the library, both in the Worker (0013):

1. `POST /auth/start`: the library makes `state`, `nonce` and the PKCE value. We put them, with what the person is trying to do (sign in, join, or delete their account) and any join answers (screen name, the 18+ tick, rules accepted, invite code), in a cookie that lasts 10 minutes (0004). **Nothing is written to the database.** The reply is the provider's address to go to.
2. `GET /auth/callback`: if the cookie is missing or its `state` does not match, refuse at once, before any outside call. Otherwise the library swaps the code and checks issuer, audience, expiry, `state`, `nonce`, PKCE and, with `enableNonRepudiationChecks` on, the signature. We then require `email_verified` to be exactly `true` (read from the ID token, or from the provider's user-info call if the token lacks it). Only then is the object called, once.

**Who you are.** An account is keyed on **issuer + subject** (the provider's own ID for the person). Accounts are never joined because two sign-ins show the same email. The verified email is stored, and refreshed if the provider later reports a different verified one.

**Joining.** A new issuer + subject needs a valid invite unless the site is open, or unless its verified email equals `OWNER_EMAIL`. The member row and session are made in one transaction at the callback; the invite counts as used then, and if two people race for one invite the second is told it has been used. If the screen name was taken meanwhile, the person is sent back to pick another.

**The owner.** Whoever signs in with a verified email equal to the Worker secret `OWNER_EMAIL` is an owner: they need no invite, and are given the role at that sign-in if they lack it. That person cannot step down while the secret names them. This is the only rule by which the secret grants anything; all other role changes go through the site (0010). A lost owner is replaced by changing the secret.

**Locked-out owner.** If provider settings are wrong, nobody can sign in. The way back is outside the site: fix `site.json` or the secret in Cloudflare and deploy again. Existing sessions keep working meanwhile.

**Suspended members** get no session. The callback sends them to a notice with the reason and end date, and a "delete my account" button that runs the same proof again.

**Deleting an account** always needs a fresh trip through the provider (asked to prompt again), so a stolen session alone cannot delete an account.

**Changing provider later.** Subjects differ between providers, so old accounts would be orphaned. The owner may set `signIn.moveFrom` to the old provider's issuer. While it is set, a first sign-in through the new provider whose verified email matches exactly one account under the old issuer moves that account to the new identity, and the move is logged. *(Gate 2 question: this is the one place an account follows an email. It rests on trusting the new provider's email check. The alternative is that members start new accounts.)*

**Passkeys.** None of ours in 1.0, and no passkey library. Members get passkeys through their provider or Google account where offered. *(Gate 2: this changes the owner's earlier "yes, as an extra". The reviewed library, `@simplewebauthn/server`, adds 25 packages and 341 KiB, and our long session already makes sign-ins rare. Our own passkey step is parked.)*

**Lobby23 sends no email.** No Resend, no emailed links, no link tokens.

## What we still write ourselves

The two routes above; our session (0004); sign out and sign out everywhere; invites; suspensions; limits (0011); deletion; the provider move. None of it is a protocol or a cipher: the only cryptographic calls of ours are the platform's random bytes and SHA-256.

## Consequences

- **Every provider holds member emails outside the site**, under that company's terms and backups, not our retention times. DATA.md and the README say which company holds what.
- Deleting a Lobby23 account does not delete the person's record at Kinde, Logto or a generic provider. We keep the provider's ID for the person on an owner to-do list for up to 30 days so the owner can remove it there *(Gate 2 question)*. With Google there is nothing of ours at Google to delete; the member can remove the site from their Google account's connected apps.
- Signing out of Lobby23 does not sign anyone out of their provider.
- If the provider is down, nobody can sign in; existing sessions go on.
- One runtime dependency: `openid-client` (MIT; brings `oauth4webapi` and `jose`, both MIT, same author). Reason: reviewed, certified OpenID Connect checks so we write none.

## Tests

Against the mock provider: good sign-in accepted; wrong state, nonce, PKCE value, issuer, audience, expired token, missing ID token, **damaged signature** and `alg: none` each refused; `email_verified` false or missing refused; an `http` issuer that is not `localhost` refused; `mock` preset refused off localhost.

## Not confirmed, and how

| Fact | How |
| --- | --- |
| Google, Kinde and Logto accept a `workers.dev` callback address | Stage 2 test deploy, for whichever provider the owner registers (Gate 2 question). Presets not tried live are labelled "untested" in the setup guide |
| Real delivery and caps of Kinde's and Logto's emailed codes | Only a live trial shows it; the owner said a Kinde trial was not needed, so ask again at Gate 2 |
| Processor time on a real free Worker | Stage 2 test deploy |
| How long Kinde and Logto keep deleted users in backups | Not known; README says provider backups are outside our times |

## Revisit when

- A provider with a free level offers a hosted page and passkeys with no card (Descope may).
- Owners ask for two providers on one site. It is safe only with separate accounts per provider or a tested linking step; not in 1.0.
- `openid-client`'s single author stops maintaining it.
