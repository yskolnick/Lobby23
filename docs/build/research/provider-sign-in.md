# Letting each site owner choose a sign-in service

Checked 2026-12-28. No provider accounts were opened, no email was sent and nothing was deployed.

- **measured**: run on this machine for this note.
- **documented**: read today on the provider's own page or live discovery document (linked).
- **inferred**: our conclusion, or a gap in the pages.

Read with [hosted-sign-in.md](hosted-sign-in.md) (prices, email rules) and [better-auth-trial.md](better-auth-trial.md).
Facts marked "earlier note" come from the first of those.

## Answer

1. **The design works.** One library, `openid-client`, does the whole OpenID Connect exchange on Workers. It adds 3 packages
   and 35 KiB minified (12 KiB gzip). (**measured**)
2. **Turn on its signature check.** By default it does not check the ID token's signature. One line,
   `enableNonRepudiationChecks`, fixes that. (**measured**)
3. **Neon Auth does not fit today.** Its standard OpenID Connect feature is in beta and has no hosted sign-in page, so we
   would have to build the sign-in and consent pages ourselves. (documented)
4. **New candidate: Logto Cloud.** Free to 50,000 monthly users, no card, standard OpenID Connect, and it emails codes from
   its own address. Unlike Kinde, it documents using that address for live products. (documented)
5. **Suggested presets** (inferred): Logto and Kinde for owners without a domain, Google as the no-middleman option, and
   "any other OpenID Connect provider" for the rest. Try each live before calling it tested.
6. **No provider we found gives free passkeys, no card and email without a domain, all confirmed.** Descope may; see section 4.

## 1. Neon Auth today

Neon's docs now call it "Managed Better Auth".

| Question | Finding |
| --- | --- |
| Built on | Better Auth, version 1.7.12, run by Neon ([about](https://neon.com/docs/auth/about)). The older Stack Auth version is legacy ([roadmap](https://neon.com/docs/auth/roadmap)). Documented |
| Status | Generally available, except the OAuth provider feature, which is beta. Documented |
| Needs a Neon Postgres database? | Yes. Users, sessions and settings live in the owner's own database, in the `neon_auth` schema ([overview](https://neon.com/docs/auth/overview)). Documented |
| Free limit | 60,000 monthly users per project ([plans](https://neon.com/docs/introduction/plans)). Documented |
| Card | Not required ([pricing](https://neon.com/pricing)). Documented |
| Other free limits | At 100 compute hours or 5 GB of traffic a month, the project is suspended until the next period (same page). Documented. We infer that sign-in would stop too |
| Sends email without the owner's domain? | Yes, codes from `auth@mail.myneon.app`, but that sender is "for development and testing" and rate-limited. No number is published. Verification links need your own mail server ([checklist](https://neon.com/docs/auth/production-checklist)). Documented |
| Passkeys | Not in the supported or planned lists (roadmap). Documented |
| Social sign-in | Google, GitHub, Vercel, Microsoft, Apple, Discord. Production needs the owner's own credentials ([OAuth](https://neon.com/docs/auth/guides/setup-oauth)). Documented |
| Email verification | Off by default (checklist). Documented |
| Delete a user by API | Yes, `DELETE …/auth/users/{id}`, "cannot be undone" ([API](https://neon.com/docs/reference/api/auth/delete-branch-neon-auth-user)). Documented. The key it needs is a Neon API key; how narrowly it can be limited was not checked |
| Restrictions | AWS regions only. Fails with Neon's IP Allow or Private Networking (about page). Documented |

**Can a plain Worker use it?** There are two routes, and neither is clean.

- **Its normal route** is Neon's SDK or Better Auth calls, with a cookie on Neon's domain. Neon lists separate front ends and
  back ends as "not yet supported" (roadmap), and warns that Safari blocks such cookies
  ([JWT page](https://neon.com/docs/auth/guides/plugins/jwt)). It can issue a 15-minute signed token with a public key list, but
  that is its own token, not an OpenID Connect sign-in.
- **Its [OAuth provider](https://neon.com/docs/auth/guides/plugins/oauth-provider) feature (beta)** does serve
  `/.well-known/openid-configuration`, a key list, PKCE and ID tokens. But:
  - "You must host both the login page and the consent page. There's no default UI."
  - The owner must also set up a protected resource and a trusted domain.
  - `email` and `email_verified` are documented as coming from the userinfo call, not the ID token.
  - Its helper SDK's sign-in client needs `node:crypto` and "doesn't run on the Edge runtime".

**Verdict: do not offer a Neon preset now.** We would be writing the sign-in pages the owner wants to avoid, on a beta feature,
with email meant for development. Look again when it has a hosted page. Our generic adapter should then accept it with little
change, provided we read the verified email from userinfo when the ID token lacks it. (inferred)

## 2. Libraries

| | [`openid-client`](https://github.com/panva/openid-client) | [`oauth4webapi`](https://github.com/panva/oauth4webapi) | [`jose`](https://github.com/panva/jose) |
| --- | --- | --- | --- |
| Version, date | 6.9.1, 2026-11-20 | 3.8.9, 2026-11-20 | 6.3.1, 2026-12-08 |
| Licence | MIT | MIT | MIT |
| Packages installed in total | 3 (itself and the other two) | 1 | 1 |
| Lists Cloudflare Workers as supported | Yes | Yes | Yes |
| Certified as an OpenID relying party | Yes, Basic and FAPI profiles | Yes, same | n/a |
| Downloads, week to 2026-12-27 | 26 million | 29 million | 254 million |
| Advisories in the OSV database | None | None | 3, all fixed by 4.15.5 (2024) |
| Bundle | 69 KiB (16 KiB gzip) | 51 KiB (12 KiB gzip) | 36 KiB (10 KiB gzip) |
| Bundle, minified | 35 KiB (12 KiB gzip) | 26 KiB (9 KiB gzip) | 20 KiB (8 KiB gzip) |

Versions, package counts, advisories, downloads and bundles are **measured** (npm, OSV, `wrangler deploy --dry-run`). Licences and
support come from the packages and their READMEs. `npm audit` found nothing. All three share one main author, Filip Skokan, which is
a single point of failure. We found certification, but did not look for a paid security audit. (inferred)

**Recommendation: `openid-client` only.** `jose` arrives with it, and we should not call it directly. `oauth4webapi` is smaller, but
we would have to call each check in the right order ourselves, which is close to writing the protocol. (inferred)

### What it checked

A scratch Worker ran the full flow against a mock provider under `wrangler dev`. (**measured**)

| Case | Result |
| --- | --- |
| Good sign-in | Accepted |
| Wrong state, nonce or PKCE verifier | Refused |
| Wrong issuer or audience, or expired token | Refused |
| Token with no nonce, or no ID token at all | Refused |
| Damaged signature or `alg: none`, **with** `enableNonRepudiationChecks` | Refused |
| Damaged signature, **default settings** | **Accepted** |

The last row is deliberate: the standard allows it because the token comes straight from the provider over HTTPS, and the library's
own docs say so. Turn the check on anyway, and keep a test for it.

The refusals depend on us passing the right options: `pkceCodeVerifier`, `expectedState`, `expectedNonce` and `idTokenExpected: true`.
The library also makes the random values. We still store them for the few minutes of the redirect, and we must check
`email_verified` ourselves.

### Speed

Processor time of the local `workerd` processes, from `/proc`. (**measured**)

| Work | Time |
| --- | --- |
| Verify one RS256 ID token, key already loaded (`jose`, 3 runs of 10,000) | 0.05 to 0.06 ms |
| Same, loading the key each time | 0.07 to 0.09 ms |
| Whole sign-in: start plus callback, two requests, less two no-op requests (3 runs of 200) | 3.1 to 3.8 ms in total |

- Local runs do not enforce the 10 ms limit, so confirm in the stage 2 test deploy.
- The first sign-in after a start also fetches the discovery document and keys. That costs mostly waiting, not processor time.
  (inferred)
- Keys are kept for 5 minutes. An unknown key triggers a refetch once the copy is a minute old, so provider key changes are handled.
  (read in the source)

## 3. Providers

Free levels and email rules for Kinde, Auth0, Clerk, WorkOS, Google, Microsoft, GitHub and Apple are from the earlier note. Discovery
for Google, Microsoft, Apple, Discord, a Kinde host and a Logto host was fetched live today. (**measured**)

| Provider | Standard discovery | Verified-email claim | Free level | Emails codes without owner's domain | Free passkeys |
| --- | --- | --- | --- | --- | --- |
| **Logto Cloud** | Yes | Yes | 50,000 users, no card | Yes, `logto.email` sender | No, Pro from $24 a month |
| **Kinde** | Yes | Yes | 10,500 users, no card | Yes; own sender advised before going live | No, paid |
| **Google direct** | Yes | Yes | No fee found | Not needed: Google accounts only | Member's own Google account |
| **Descope** | Endpoints documented; discovery not confirmed | Not confirmed | 7,500 users, 1 OpenID Connect app | Default sender exists; production rule not confirmed | "All auth methods" |
| **WorkOS** | Yes, through a Connect app | Yes | 1 million users, **card needed** | Yes | Yes |
| **Auth0** | Yes | Yes | 25,000 users | Built-in mail not for production | Yes |
| **Clerk** | OAuth metadata documented | Not in its documented claim list | 50,000 users | No, needs an owned domain | No, paid |
| **ZITADEL Cloud** | Yes (inferred) | Not checked | 100 users **a day** | Default sender for testing only, capped | Not checked |
| **Microsoft** | Yes, but see below | **No** | No fee found; Azure subscription asked for | Microsoft accounts only | Member's own account |
| **Apple** | Yes | Yes | **$99 a year** | Apple accounts only; may be a relay address | Member's own account |
| **Discord** | Yes, new to us | Only confirmed in its user API (`verified`) | Not checked | Discord accounts only | Not checked |
| **GitHub** | **No**, OAuth only | Through its emails API | No fee found | GitHub accounts only | Member's own account |
| **Neon Auth** | Yes, beta | Yes, through userinfo | 60,000 users, no card | Development sender only | No |

Sources: Logto [pricing](https://logto.io/pricing), [email](https://docs.logto.io/connectors/email-connectors/built-in-email-service),
[claims](https://docs.logto.io/developers/custom-id-token), [billing](https://docs.logto.io/logto-cloud/billing-and-pricing);
Kinde [without an SDK](https://docs.kinde.com/developer-tools/about/using-kinde-without-an-sdk/),
[passkeys](https://docs.kinde.com/authenticate/authentication-methods/passkeys/);
Descope [pricing](https://www.descope.com/pricing), [endpoints](https://docs.descope.com/getting-started/oidc-endpoints);
WorkOS [OAuth apps](https://workos.com/docs/authkit/connect/oauth), [claims](https://workos.com/docs/reference/workos-connect/userinfo);
Auth0 [discovery](https://auth0.com/docs/get-started/applications/configure-applications-with-oidc-discovery),
[scopes](https://auth0.com/docs/get-started/apis/scopes/openid-connect-scopes), [pricing](https://auth0.com/pricing);
Clerk [OAuth](https://clerk.com/docs/guides/configure/auth-strategies/oauth/how-clerk-implements-oauth);
ZITADEL [pricing](https://zitadel.com/pricing), [email](https://zitadel.com/docs/guides/manage/customize/notification-providers);
Discord [OAuth2](https://docs.discord.com/developers/topics/oauth2), [user](https://docs.discord.com/developers/resources/user).

### What the owner does

For every hosted provider the steps are the same: open an account, create a "web application", paste in the site's callback address, and
copy three values into Lobby23 (issuer address, client ID, client secret). The secret belongs in a Cloudflare secret, not the settings
table. (inferred)

- **Logto:** also switch on its email connector and pick a data region, which cannot be changed later
  ([tenant settings](https://docs.logto.io/logto-cloud/tenant-settings)). Create a **production** tenant: the first one made for a new
  account is a development tenant. Each sign-in uses at least one of 50,000 free tokens a month. Our own long session keeps that low.
- **Kinde:** pick a region at sign-up and switch on emailed codes.
- **Google:** a Google Cloud project, consent screen and web client. More screens, but no middleman and no email to deliver.
- **Descope:** also needs a sign-in flow chosen in its editor (inferred).

### Notes on the awkward ones

- **Logto email caps:** development tenants get 1,000 a day and 10,000 a billing cycle. The page lists no sign-in email cap for a
  production tenant on Free, only 100 organisation invitations a day. No published cap is not a promise of no cap.
- **Microsoft:** the shared address returns a template issuer (`{tenantid}`), which strict issuer checking rejects (inferred). Its
  personal-accounts address has a fixed issuer. Its docs say the email claim "isn't guaranteed to be correct", so it **fails our
  proven-email rule**. An optional claim, [`xms_edov`](https://learn.microsoft.com/en-us/entra/identity-platform/optional-claims-reference),
  may help. Leave Microsoft out for now.
- **GitHub:** its [flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) gives an access token, not
  a signed ID token. We would make two extra API calls, for the user's ID and the verified emails. `openid-client` can still do the
  redirect and PKCE, but the rest is a separate adapter. Leave it for later. (inferred)
- **Clerk:** its page documents `/.well-known/oauth-authorization-server`, and the sample claims list `email` but not `email_verified`.
- **Generic providers:** refuse sign-in unless `email_verified` is exactly `true`. A custom provider can still lie about it, so the
  owner is trusting whichever service they pick. Say so on the settings page.

### Self-hosted

Pocket ID (certified, passkeys only), Keycloak, Logto open source and ZITADEL can all act as the provider, but the owner must run a server
and usually a mail service. That suits few of our owners; the generic option covers those who want it. (inferred)
[OpenAuth](https://github.com/openauthjs/openauth) runs on Workers but calls itself beta, its last npm release was in March 2025, and its
README documents OAuth metadata rather than OpenID Connect discovery. Not recommended. `@cloudflare/workers-oauth-provider` is maintained,
but it makes a Worker into a provider, which is the opposite of what we need. (inferred)

## 4. Passkeys

- **Free from the provider:** Auth0 (needs the owner's mail service in production) and WorkOS (needs a card). Descope lists "All auth
  methods" on Free, which should include passkeys (inferred).
- **Paid:** Kinde, Logto, Clerk. **None:** Neon.
- With Google, members can already protect their Google account with a passkey. (inferred)

**If we add our own step:** [`@simplewebauthn/server`](https://simplewebauthn.dev/docs/packages/server) 14.2.1 is usable.

| Check | Result |
| --- | --- |
| Licence | MIT; the tree is otherwise BSD-3-Clause, Apache-2.0 and 0BSD (**measured**) |
| Packages | 25 (**measured**) |
| Bundle | 707 KiB (130 KiB gzip); minified 341 KiB (95 KiB gzip) (**measured**) |
| Workers | Its docs list Node and Deno only. It loaded and made registration options under `wrangler dev` (**measured**). A full passkey sign-in was not run |
| Advisories | One, [GHSA-6hxq-p678-4hr2](https://osv.dev/vulnerability/GHSA-6hxq-p678-4hr2): attestation certificates, fixed in 13.3.2. We would not use attestation (inferred) |

**Recommendation: leave our own passkeys out of the first version.** They would be the largest dependency in the project, and Lobby23's
long session already keeps sign-ins rare. The owner did earlier say yes to passkeys as an extra, so **this needs their decision**.

## 5. What Lobby23 still writes

| Part | Notes (inferred) |
| --- | --- |
| Start and callback routes | Thin calls into `openid-client`. State, nonce and verifier wait in a short-lived `HttpOnly` cookie, so starting a sign-in writes no rows |
| Account lookup | Key on **issuer + subject**, never on email. Do not merge accounts because two providers report the same email |
| Email rule | Refuse unless verified. Store the email |
| Session | Random token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie; only its SHA-256 in the database. This uses the platform's random and hash functions, not our own cryptography |
| Sign out, and sign out everywhere | Delete our session rows and close open sockets. This does not sign the member out of Google or Kinde |
| Membership | Invites, bans, age and join rules. A valid provider sign-in is not membership |
| Limits | On the start and callback routes. The provider limits its own emails and codes |
| Deletion | Delete our rows, then the provider's user record where one exists. That needs one small adapter per provider and a second, powerful secret. Google has nothing to delete. For a generic provider, tell the member where to go |
| Changing provider | Subjects differ, so members need a safe move: sign in with the old and new provider in one session, or an owner-approved re-link |
| Owner lockout | If the provider settings are wrong, nobody can sign in. The owner needs a way back, such as changing the Cloudflare settings |

**Is there a library for sessions?** None that fits.

- `iron-session` 9.1.1 (MIT, active, supports Workers) keeps the session inside an encrypted cookie. Its README calls it stateless,
  so sign out everywhere and instant bans would still need our own table.
- `lucia` is deprecated on npm, and so is `arctic`, a similar sign-in helper. (**measured**)
- `@auth/core` calls itself experimental, and brings its own pages and storage model.
- Better Auth covers sessions, but the trial found 47 packages and plain-text tokens.

A random token and a hashed row is ordinary application code rather than a sign-in protocol. It still needs `security-reviewer`.

## 6. Local test mode

Use [`oauth2-mock-server`](https://github.com/axa-group/oauth2-mock-server) 9.5.0 as a **development dependency**. (**measured** unless noted)

- MIT, last released 2026-12-15, 3 packages in total including `jose`. No advisories in OSV.
- It serves discovery, keys, PKCE and signed tokens, and lets a test alter each token. It drove every refusal in section 2.
- It signs everyone in without a page, so tests need no browser steps.
- It needs Node 22.12 or later on version 22. Our `package.json` allows any Node 22.
- It uses plain `http`, so the Worker must call `allowInsecureRequests`. Allow that **only** for a `localhost` issuer, with a test
  proving that any other `http` address is refused.
- Restarting it makes new keys. Within a minute of the last fetch the Worker still holds the old ones and refuses sign-in. Two of our
  own runs failed this way, so keep one mock running for the whole test run.

A small home-made test issuer is also common practice, but here it would mean writing protocol code to test protocol code. (inferred)

## Not confirmed

- Real inbox delivery and hidden caps for Logto, Kinde and Descope.
- That Logto, Kinde and Google accept a `workers.dev` callback address.
- How long Logto and Kinde keep backups of deleted users, against our 30-day rule.
- Descope's discovery document, verified-email claim and sender rules.
- Whether Discord's ID token carries a verified-email claim.
- Processor time on a real free Worker.

**Next test:** put a throwaway Worker on `workers.dev`, connect one free Logto and one free Kinde account, and send codes to Gmail, Outlook,
Yahoo and iCloud. The owner said a live Kinde trial was "not needed", so ask again before relying on either.
