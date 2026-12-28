# Gate 1 decisions

Made by the owner on 2026-12-28. The architect turns each into a decision record under `docs/decisions/`.

| # | Question | Decision |
| --- | --- | --- |
| 1 | How do people sign in? | Email is required. A member proves their email, then Lobby23 issues its own session. After that a member may add a passkey as a faster way in; email stays the recovery route. No passwords (the minimum safe hashing cost measured 96 ms against a 10 ms limit). |
| 1a | Who writes the sign-in code? | Trial Better Auth (MIT library we run ourselves) before Gate 2: emailed links and passkeys on a local Worker, measuring size, processor time and where it stores data. If it fits the free plan and the few-dependencies rule, use it. If not, write our own on Web Crypto and show the owner why. |
| 1b | Who sends sign-in email? | The site owner picks in settings: **Resend** with their own domain (emailed link), or **Sign in with Google** checked by the Worker (no domain, no email sent). Local test mode prints the link. Hosted services (Kinde, Cloudflare Access and others) are not used. |
| 2 | Sites without email? | No. Every account has a proven email. |
| 3 | Evidence for chat reports | Room chat and instant messages are held in the database for a short time so a report can carry verified lines. Default 15 minutes, owner can change it in settings, capped at 24 hours. After that they are erased unless a report copied them. **This changes rule 5 and the "messages are not saved" promise**; README, on-screen text and DATA.md must say exactly this. |
| 4 | Who can join by default? | A setting. Default: invite link only. |
| 5 | Adults only? | A setting. Default: yes, with a required "I am 18 or older" box. The owner's guide explains that a checkbox proves nothing. |
| 6 | How long is data kept? | Reports: 90 days after closing. Activity log: 180 days. Deleted accounts: removed at once; screen name held 30 days. Suspension records: 90 days after they end. Sessions: 30 days. Sign-in attempts used for limits: 24 hours. |
| 6a | Board posts of a deleted account | The member chooses: posts stay as "former member", or are deleted too. |
| 7 | Public demo? | Not until stage 7 passes. |
| 8 | Test deploy | Yes, once, in stage 2. The lead writes exact steps; the owner runs them on a free Cloudflare account and removes the throwaway Worker. |

## What follows from these

- Held chat lines count against the free plan's 100,000 row writes a day. They must be written in batches, with a budget, and the plan must show the sums.
- Instant messages are now stored for a short time. That is private text, so THREATS.md must cover who can read it (nobody, except as part of a report) and the delete-account test must cover it.
- "Sign in with Google" sites shut out people without a Google account; the setup guide must say so. Google accepting a `workers.dev` address as an authorised domain is not confirmed.
- Passkeys tie members to the site's address. The setup guide must tell owners to choose the address before launch.

## Changed after the Better Auth trial (same day)

The trial said not to use Better Auth (it stores session tokens unhashed; report in `research/better-auth-trial.md`). The first fallback was our own sign-in code on Web Crypto. **The owner rejected that: Lobby23 must not hand-write sign-in protocol code.** The owner's ruling: let each site owner choose a sign-in service ("let them choose, or use Neon Auth etc.").

So rows 1, 1a and 1b above are replaced by this:

- Each site owner picks a sign-in provider in settings. Lobby23 accepts any standard OpenID Connect provider and checks it with a well-reviewed library, not with our own checks. Tested presets for a few providers (research in `research/provider-sign-in.md` decides which).
- The provider proves the email. Lobby23 no longer sends sign-in email itself, so the Resend emailed-link path is dropped unless research shows a reviewed library covers it.
- Passkeys: offered through the provider where it has them, or through a reviewed passkey library; never through our own verifier. To be confirmed at Gate 2.
- Lobby23 still issues its own session after sign-in (a random token from the platform, stored as a hash).
