# Can a hosted service handle Lobby23 sign-in?

Checked 2026-12-28 against each provider's own pages. No accounts were opened and no email was sent.

- **[M] measured**: read on the official page (linked).
- **[I] inferred**: our conclusion, or a gap in the pages.
- **[T] tested**: run on this machine for this note.

Read with [sign-in.md](sign-in.md) and [email-services.md](email-services.md).

## Answer

1. **Can a hosted service remove the need for the owner to own a domain? Yes.** On the documents read, Kinde, Firebase, Cloudflare Access and WorkOS will each email strangers from their own address, with no domain. Each has a catch. Clerk, Stytch, Supabase and Auth0 do not solve it. None was tested live.
2. **Best fit: Kinde.** No card, no domain, hosted sign-in page, emailed code, deletion by API, and a choice of data region. The catch: no published cap on free emails, and Kinde advises using your own sender before going live.
3. **Second: Firebase Authentication with email and password.** Google does the password hashing, so our CPU limit does not matter. No card or domain, and the email caps are published. The catch: US-only data, and backups can hold deleted accounts for up to 180 days.
4. **Cloudflare's product is Access.** It is built for staff, not a public community: 50 people on Free, payment details at setup, and **user records cannot be deleted**. That last point breaks our deletion rule. It could still guard an owner-only admin page.
5. **Vercel has no sign-in service that fits.**
6. **"Sign in with Google" straight from the Worker** is a good free extra. It cannot be the only method, because members would need a Google account.

## Comparison of hosted services

| Service | Free limit | Emails strangers with no domain? | Email cap on free | Card? | Passkeys on free | Production catch |
|---|---|---|---|---|---|---|
| Cloudflare Access | 50 users [M] | Yes, one-time PIN [M/I] | None stated [I] | Payment details needed at setup [M] | Yes [M] | Records cannot be deleted [M] |
| **Kinde** | 10,500 monthly users [M] | Yes, from `@kinde.com` [M] | **Not published** [I] | No [M] | No, paid plans [M] | Own sender advised [M] |
| **Firebase** | 50,000 monthly [M], 3,000 daily [M] | Yes, from `firebaseapp.com` [M] | 1,000 verifications, 150 resets, **5 sign-in links** a day [M] | No [M] | None found [I] | US only [M] |
| WorkOS AuthKit | 1 million monthly [M] | Yes, from `workos-mail.com` [M] | No fixed number; may be throttled [M] | **Yes**, for production [M] | Yes, custom domain advised first [M] | Custom domain $99/month [M] |
| Auth0 | 25,000 monthly [M] | Technically, but "does not support production use" [M] | 10 a minute [M] | No; yes for a custom domain [M] | Yes [M] | Needs own mail provider [M] |
| Supabase Auth | 50,000 monthly [M] | **No**, project team only [M] | 2 an hour [M] | Not confirmed | Experimental [M] | Pauses after 1 idle week [M] |
| Clerk | 50,000 retained monthly users [M] | **No**, production needs a domain you own [M] | n/a | No [M] | No, Pro [M] | Development mode: 100 users, "not suitable for production" [M] |
| Stytch | 10,000 monthly [M] | **No**, needs card **and** own email domain [M] | n/a | Yes, to email others [M] | Not checked | As stated |

## 1. Cloudflare Access

- **Seats:** the Free plan has a "50 user limit" [M]([plans](https://www.cloudflare.com/plans/zero-trust-services/)). Anyone who signs in takes a seat and keeps it until removed. When seats run out, new people are blocked. Idle seats can expire after 1 to 12 months [M]([seats](https://developers.cloudflare.com/cloudflare-one/team-and-resources/users/seat-management/)).
- **Card:** setup includes "entering your payment details"; on Free "this step is still needed but you will not be charged" [M]([setup](https://developers.cloudflare.com/cloudflare-one/setup/)).
- **Email code:** Cloudflare sends it from `noreply@notify.cloudflare.com`. It lasts 10 minutes and works once. It is no longer switched on by default, so the owner must add it [M]([one-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/)). No domain or mail service is needed [I].
- **Passkeys:** added 2026-11-06, enrolled after one ordinary sign-in [M]([changelog](https://developers.cloudflare.com/changelog/post/2026-11-06-access-passkeys/), [passkeys](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/passkeys/)).
- **workers.dev:** can be protected, as a whole hostname or a single path [M]([Workers and Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)).
- **WebSockets:** protecting the Worker itself **breaks WebSockets with a 403**. The page says to use a hostname-based Access application instead [M](same page). It does not spell out how upgrades behave there, so test it. Protecting only a `/login` path, then issuing our own session cookie, should keep chat traffic outside Access [I].
- **Checking the user:** `ctx.access.getIdentity()` gives the email without JWT code. It is **not passed to Workers that use Static Assets** [M](same page). Otherwise verify `Cf-Access-Jwt-Assertion`, RS256, against the team's `/cdn-cgi/access/certs`. Keys rotate every 6 weeks [M]([JWT](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)).
- **Open sign-up:** possible by allowing everyone, or everyone using a PIN. Cloudflare lists both as "common misconfigurations" [M]([policies](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/)). The 50 seats still apply [I].
- **Invites and removal:** add or remove an address in the policy [M]. To do this from Lobby23 the Worker would hold a Cloudflare API token that can change access rules, which is a powerful secret [I]. Limits are 1,000 addresses per rule [M]([limits](https://developers.cloudflare.com/cloudflare-one/account-limits/)).
- **Branding:** name, logo, header, footer and background colour [M]([login page](https://developers.cloudflare.com/cloudflare-one/reusable-components/custom-pages/access-login-page/)).
- **Deletion:** "You cannot delete or archive a user record." Removing someone only frees the seat [M](seats page).
- **Anything newer?** We found no separate end-user sign-in product in the docs search or the first page of the Access changelog [I]. The nearest is the 2026-08-14 release that attaches Access to a Worker [M]([changelog](https://developers.cloudflare.com/changelog/post/2026-08-14-workers-access/)).

## 2. Vercel

Vercel offers no hosted service where a site's members create accounts, as far as we found [I]. "Sign in with Vercel" only works for people who already have a Vercel account [M]([docs](https://vercel.com/docs/sign-in-with-vercel)). Vercel Passport puts a sign-in in front of Vercel deployments using your own identity provider, and is Enterprise-only [M]([docs](https://vercel.com/docs/passport)). Vercel has announced it is buying Better Auth, an open-source library you run yourself, not a hosted service [M]([announcement](https://vercel.com/blog/vercel-acquires-better-auth)). Its marketplace resells other vendors such as Auth0, which can be used directly [I].

## 3. Hosted services

### Kinde (best fit)

- $0 "forever", 10,500 monthly users, "No credit card required". Emailed codes, social login, custom email provider and a production environment are included. Passkeys are not [M]([pricing](https://www.kinde.com/pricing/)).
- Emails come from `@kinde.com` by default. The docs say "You'll want to configure this [your own sender] before your production environment goes live". They also warn that Microsoft filters sometimes quarantine codes [M]([deliverability](https://docs.kinde.com/authenticate/authentication-methods/email-deliverability/)).
- The go-live checklist lists a custom sender and domain as **recommended**, not required. Own credentials for social logins are required [M]([go live](https://docs.kinde.com/build/environments/production-to-live/)).
- The default sender allows a logo and sender name, but not edited text [M]([email](https://docs.kinde.com/authenticate/authentication-methods/email-authentication/)). Codes last 2 hours [M]([passwordless](https://docs.kinde.com/authenticate/authentication-methods/passwordless-authentication/)).
- **No SDK or build step:** standard redirect to a hosted page, then a server-side code exchange [M]([without an SDK](https://docs.kinde.com/developer-tools/about/using-kinde-without-an-sdk/)). Tokens are RS256 with a public JWKS, so Web Crypto can check them [M]([tokens](https://docs.kinde.com/build/tokens/verifying-json-web-tokens/)).
- **Data location:** chosen once at sign-up: Sydney, Oregon, Quebec, Dublin or London [M]([regions](https://docs.kinde.com/get-started/learn-about-kinde/supported-data-regions/)).
- **Deletion:** `DELETE /api/v1/user`; described as permanent. Tokens already issued stay valid until they expire [M]([delete users](https://docs.kinde.com/manage-users/access-control/delete-or-suspend-users/)). Issuing our own session cookie avoids that gap [I]. Backup retention was not found.
- **Owner steps** [I]: create an account and pick a region; create one web app; paste the site's callback address; copy three values into Cloudflare; authorise that app, or a second one, to delete users. About 15 minutes, all on web pages.

### Firebase Authentication (second)

- The free Spark plan needs no payment method and covers 50,000 monthly users [M]([pricing](https://firebase.google.com/pricing)).
- Daily free limits: 3,000 active users, 1,000 verification emails, 150 password resets, and only **5 email-link sign-ins** [M]([limits](https://firebase.google.com/docs/auth/limits)). So emailed links are not usable for free; password plus verified email is.
- Mail comes from the `firebaseapp.com` domain by default [M]([email templates](https://firebase.google.com/docs/auth/customize-auth-emails)).
- **No SDK needed:** plain REST calls for sign-up, sign-in, verification, reset and `accounts:delete` [M]([REST](https://firebase.google.com/docs/reference/rest/auth)). ID tokens are RS256 [M]([verify](https://firebase.google.com/docs/auth/admin/verify-id-tokens)). There is no plain redirect-to-hosted-login flow in the pages read, so we would build the forms [I].
- If the Worker relays the password, it handles it briefly but never hashes or stores it [I].
- **Data:** passwords, emails, IP addresses and browser details, processed "exclusively in the United States". After deletion, data leaves live and backup systems "within 180 days" [M]([privacy](https://firebase.google.com/support/privacy)). This **conflicts with our 30-day limit on traces of deleted accounts** [I].
- The web API key identifies the project and is not a real secret, so others could call sign-up directly and use up quota. Google advises tightening quotas for password sign-in [M]([API keys](https://firebase.google.com/docs/projects/api-keys)). Lobby23 must decide membership itself [I].

### WorkOS AuthKit (best if the owner accepts giving a card)

- Free to 1 million monthly users, including passkeys and emailed codes [M]([pricing](https://workos.com/pricing)).
- "A payment method is required to activate your production environment" [M]([billing](https://workos.com/docs/dashboard/billing)). Staging needs no card but is not for real users under the terms, and marks mail `[STAGING]` [M]([environments](https://workos.com/docs/authkit/environments)).
- Production mail comes from `workos-mail.com` with no setup, but delivery is not guaranteed and WorkOS advises a custom domain [M]([email](https://workos.com/docs/email)). High or suspicious volume may be limited [M]([rate limits](https://workos.com/docs/reference/rate-limits)).
- Hosted page, JWKS and permanent delete API all exist [M]([JWKS](https://workos.com/docs/reference/authkit/session-tokens/jwks), [delete](https://workos.com/docs/reference/authkit/user/delete)). Data location not confirmed.

### Ruled out without a domain

- **Clerk:** "You will need to have a domain you own" and DNS access [M]([production](https://clerk.com/docs/guides/development/deployment/production)). Development mode is capped at 100 users and not for production [M]([environments](https://clerk.com/docs/guides/development/managing-environments)). Passkeys need Pro at $20–25 a month [M]([pricing](https://clerk.com/pricing)). With a domain it is a reasonable choice [I].
- **Auth0:** built-in email "does not support production use" [M]([email](https://auth0.com/docs/customize/email/smtp-email-providers)). The plan itself is generous [M]([pricing](https://auth0.com/pricing)).
- **Supabase:** built-in email reaches only the project's own team, 2 an hour on every plan [M]([SMTP](https://supabase.com/docs/guides/auth/auth-smtp), [limits](https://supabase.com/docs/guides/auth/rate-limits)). Free projects pause after a week idle [M]([pricing](https://supabase.com/pricing)), so a quiet site could lose sign-in [I]. Passkeys are experimental [M]([passkeys](https://supabase.com/docs/guides/auth/passkeys)).
- **Stytch:** emailing anyone outside your own domain needs a card and a custom email domain [M]([send link](https://stytch.com/docs/api-reference/consumer/api/magic-links/via-email/send-magic-link), [pricing](https://stytch.com/pricing)).

We did not check token format, data location or delete APIs in full for these four, because the email rule already decides them.

### Open source we would run ourselves

These do **not** send email, so they do not remove the domain problem [I].

- **Better Auth:** MIT [M]([licence](https://github.com/better-auth/better-auth/blob/main/LICENSE.md)). Passwords use `scrypt` [M]([docs](https://better-auth.com/docs/authentication/email-password)), which failed our CPU test. Its magic-link plugin avoids hashing, but we must supply the sender [M]([plugin](https://better-auth.com/docs/plugins/magic-link)). It has a Cloudflare guide [M]([guide](https://better-auth.com/docs/guides/cloudflare)). A large dependency for what we need [I].
- **OpenAuth (SST):** MIT, runs on Workers, stores data in KV, describes itself as beta [M]([README](https://github.com/anomalyco/openauth)). Its password option stores hashes, so the CPU problem applies there; its PIN-code option avoids it [I]. We could not check how active the project is.

## 4. Direct "Sign in with…" from the Worker

No vendor in between. Lobby23 would store the provider's user ID and the email in its own Durable Object, and delete both itself [I].

| Provider | Owner registers | Cost | Verified email? |
|---|---|---|---|
| **Google** | Google Cloud project, consent screen, web client | No fee found [I] | Yes, `email_verified` claim [M]([OIDC](https://developers.google.com/identity/openid-connect/openid-connect)). Google is only authoritative for Gmail and Workspace addresses [M]([verify](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)) |
| **GitHub** | One OAuth app: name, homepage, callback [M]([create](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)) | No fee found [I] | Yes, a `verified` flag from the emails API with `user:email` [M]([emails](https://docs.github.com/en/rest/users/emails)) |
| **Apple** | Developer Program, services ID, key | **$99 a year** [M]([program](https://developer.apple.com/programs/whats-included/)) | Not confirmed; may be a private relay address [I] |
| **Microsoft** | Entra app; the guide asks for an Azure account with a subscription [M]([register](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app)) | No fee found [I] | **Not reliably**: the email claim "isn't guaranteed to be correct" [M]([claims](https://learn.microsoft.com/en-us/entra/identity-platform/id-token-claims-reference)) |

- **CPU:** importing an RSA-2048 key and checking one RS256 signature took about **0.15 ms** in Node 22 here, three runs of 2,000 [T]. That is far under 10 ms. Not measured on Workers.
- GitHub's OAuth flow needs API calls rather than a token check [I].
- **Google without a domain:** basic scopes (name, email, profile) do not require app verification [M]([verification](https://support.google.com/cloud/answer/13463073)). Unverified, members see the site's address instead of its name and logo [M]([branding](https://support.google.com/cloud/answer/15549049)). Showing the name requires a homepage on a domain you own [M](same page).
- Google also says all domains used must be pre-registered as authorised domains [M](same page). `workers.dev` is on the Public Suffix List, so `account.workers.dev` should be accepted. **Try this once before promising it** [I].
- Google setup has many screens. It is harder for a non-programmer than Kinde [I].

## Against the project rules

| Rule | Kinde | Firebase | Google direct | Access |
|---|---|---|---|---|
| Free for a small site | Yes | Yes | Yes | Up to 50 people |
| Few dependencies | None in code | None in code | None in code | None in code |
| Non-programmer setup | Fair | Fair | Harder | Harder, needs payment details |
| What is stored, where | Email and profile, chosen region | Password hash, email, IP; US | Email and ID in our own store | Email and sign-in records at Cloudflare |
| Deletion really deletes | API yes; backups unknown | Yes, up to 180 days | Yes, ours to do | **No** |
| No shared central server | Own account each | Own project each | Own project each | Own account each |

Ratings are [I]; the facts behind them are above.

## Suggested shape [I]

- Use Kinde for the first sign-in and for recovery: it proves the email address. The Worker checks the token once, then issues **its own** session cookie.
- Offer our own Web Crypto passkeys after that. This cuts emails, avoids Kinde's paid passkeys, and keeps most sign-ins working if Kinde is down.
- Keep membership, invites, bans and age rules in Lobby23. A valid Kinde sign-in is not membership.
- Key accounts on Kinde's user ID, and store the email so members can be moved to another service.
- On account deletion, call Kinde's delete API, retry on failure, and tell the member if it has not finished.
- Put the provider behind one small standard OIDC adapter. WorkOS or direct Google could then be added later.
- An owner with a domain can still use Resend and avoid the vendor.

**Cost to the owner:** $0, one more account, about 15 minutes. Vendor branding stays on Free. **Cost to the project:** a redirect and callback, token check, delete call, setup guide, and a privacy notice naming Kinde.

## Not confirmed

- Kinde's cap on free emails, real inbox delivery, and how long backups keep deleted users.
- That Kinde accepts a `workers.dev` callback. Nothing read forbids it.
- Whether Kinde's fraud checks or terms would limit a small public chat site. We only skimmed the terms.
- WebSockets through a hostname-based Access application.
- That Access will email any address when open to everyone, and whether that has a cap.
- That Google accepts `account.workers.dev` as an authorised domain.
- WorkOS data location, and delivery rates for every service.
- Firebase passkey support: no web guide was found.

**Next test:** open one free Kinde account, connect a throwaway `workers.dev` Worker, and send codes to Gmail, Outlook, Yahoo and iCloud. Ask Kinde support for the email cap in writing.
