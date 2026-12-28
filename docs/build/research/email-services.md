# Email services for sign-in links, recovery and invites

Checked 2026-12-28 against each provider's own pages. No accounts were opened and no email was sent, so nothing here is tested end to end.

**Labels**

- **[M] measured**: read on the official page. Mailgun's and Mailjet's pricing pages refused direct download and were read through a fetch tool that summarises the page.
- **[I] inferred**: our conclusion, or a gap in the page.
- **[I-x] inferred from an excerpt**: the official help page refused our requests (HTTP 403), so we only saw a search-engine summary of it. Re-check in a browser before relying on it.

## Answer

1. **Support first: Resend.** Free with no end date, 100 emails a day and 3,000 a month, production access without review, and a one-button DNS setup for domains on Cloudflare. It needs a domain.
2. **Runner-up: Brevo.** 300 a day, no card. It is the only service here that appears to deliver to any recipient without the owner having a domain, by swapping in a Brevo-owned sender address. That behaviour is [I-x] and needs a live test.
3. **Cloudflare's own service is not a free answer.** On Workers Free it sends only to addresses individually verified in the owner's Cloudflare account. Sending to anyone needs Workers Paid (minimum $5/month) and a domain. It is the simplest choice for an owner who already has both.
4. **Email should be optional in the kit.** For dependable email to strangers, treat a domain as required. A site without one should work using sign-in methods that need no email.

## Comparison

| Service | Free quota | Card needed? | Own domain needed to email real people? | Free level time-limited? |
|---|---|---|---|---|
| Cloudflare Email Service (Sending is in beta) | Verified addresses only, no charge. Paid: 3,000/month included, then $0.35 per 1,000 [M] | Not for Free [I]; paid plan is $5/month minimum [M] | Yes, on Cloudflare DNS, **plus** Workers Paid [M] | No limit stated [I] |
| **Resend** | 100/day, 3,000/month [M] | Not stated on pages read [I] | Yes. `resend.dev` reaches only the account owner's address [M] | No, "free-forever" [M] |
| **Brevo** | 300/day, after account approval [M] | No [M] | Recommended. Without one, the sender is rewritten to a Brevo address [I-x] | No, "free forever" [M] |
| Mailjet | 200/day, 6,000/month [M] | No [M] | API requires a validated sender [M]. A single address may do, but free webmail is discouraged [I-x] | None stated [M] |
| Postmark | 100/month [M] | No [M] | Yes, a private domain; Gmail and Yahoo addresses not accepted [M] | No, "never expires" [M] |
| Amazon SES | No standing free quota found. New AWS customers get up to $200 credit. Then $0.16 per 1,000 (Essentials) or $0.10 (a la carte) [M] | Yes in practice [I] | An email address can be verified as sender [M], but a domain is the sound choice [I] | Yes: free plan 6 months, credits 12 months [M] |
| MailerSend | 500/month, 100/day, 100 API requests/day [M] | **Yes**, as an anti-abuse check [M] | Yes; the trial domain is for testing [M] | No for Free; the Professional trial is 14 days [M] |
| SMTP2GO | 1,000/month, 200/day [M] | No [M] | A single sender address can be verified, but the sign-up form refuses public addresses such as Gmail and Yahoo [M] | No, never expires [M] |
| Mailgun | 100/day, 3,000/month, 1 custom domain [M] | Not to sign up, but without a card you can reach only authorised recipients [I-x] | Yes. Sandbox: up to 5 authorised recipients, testing only [M] | None stated [M] |
| MailChannels | 100/day, 3,000/month, no overage [M] | Not stated on pages read [I] | Yes: a Domain Lockdown DNS record for every sending domain [M] | None stated [I] |

## API shape

All can be called with a plain `fetch`. SES is the awkward one.

| Service | Endpoint | Auth |
|---|---|---|
| Cloudflare | `POST https://api.cloudflare.com/client/v4/accounts/{account_id}/email/sending/send`, or `env.EMAIL.send()` through a `send_email` binding [M] | `Authorization: Bearer`; the binding needs no key [M] |
| Resend | `POST https://api.resend.com/emails` [M] | `Authorization: Bearer`. **A `User-Agent` header is mandatory; without it the API returns 403** [M] |
| Brevo | `POST https://api.brevo.com/v3/smtp/email` [M] | `api-key` header [M] |
| Mailjet | `POST https://api.mailjet.com/v3.1/send` [M] | HTTP Basic (key and secret) [M] |
| Postmark | `POST https://api.postmarkapp.com/email` [M] | `X-Postmark-Server-Token` [M] |
| Amazon SES | `POST /v2/email/outbound-emails` on the regional SES host [M] | AWS request signing, so the Worker needs signing code [I] |
| MailerSend | `POST https://api.mailersend.com/v1/email` [M] | `Authorization: Bearer` [M] |
| SMTP2GO | `POST https://api.smtp2go.com/v3/email/send` [M] | `X-Smtp2go-Api-Key` [M] |
| Mailgun | `POST https://api.mailgun.net/v3/{domain}/messages`; EU uses `api.eu.mailgun.net` [M] | HTTP Basic [M] |
| MailChannels | `POST https://api.mailchannels.net/tx/v1/send` [M] | `X-Api-Key` [M] |

Set `User-Agent` explicitly for Resend. We did not test whether a Worker's `fetch` adds one [I].

## Owner setup and caveats

**Cloudflare.** Add a domain to Cloudflare DNS, open Compute > Email Service > Email Sending, select Onboard Domain (Cloudflare adds the DNS records), upgrade to Workers Paid, add the binding [M]. New accounts start with a "conservative" daily limit; the page gives no number [M]. HTTP 200 means accepted, not delivered [M]. Free-plan sending was announced on 2026-11-24, so older articles are out of date [M].

**Resend.** Create an account, add the domain, press "Sign in to Cloudflare" to add the DNS records (or copy them by hand), create an API key, save it as a Worker secret [M for DNS, I for the rest]. Verification can take up to 72 hours, often much less [M]. No approval process [M]. Rate limit is 10 requests a second per team [M]. The 100/day cap is **below the top of our 10-200/day range**. Its acceptable-use policy bars unsolicited mail and high bounce rates [M], so invites should go only to people a member actually knows, with a rate limit [I].

**Brevo.** Create an account, wait for approval, verify a sender, optionally authenticate a domain, create an API key [M for approval, I for exact order]. The Brevo logo cannot be removed on Free [I-x]. Leave "Block unknown IP addresses" off: it rejects calls from unlisted IPs [M], and Workers have no fixed outgoing IP to list [I].

**Mailjet.** Create an account, validate a sender or domain, create a key pair [M/I]. Mail over the daily cap is queued for up to 3 days [I-x], which is useless for a sign-in link that expires [I]. Free mail may carry Mailjet branding [I].

**Postmark.** Verify a domain or signature, then request manual approval, normally under 24 hours on weekdays. Until then it sends only to your own verified domains [M]. The quota of 100 a month is too small here.

**Amazon SES.** New accounts are sandboxed: 200 a day, verified recipients only, until AWS grants production access through a form [M]. Too much setup for non-technical owners [I].

**MailerSend.** Get approved, enter address and card details to start Free, verify a domain [M]. 500 a month averages about 16 a day.

**SMTP2GO.** Sign up with a non-public email address, verify a domain or single sender, create an API key [M/I]. Its own page warns that single-sender mail does not align with SPF/DKIM and may bounce or go to spam [M]. Mail over the daily cap is queued, usually to the next day [M].

**Mailgun.** Create an account, probably add a card [I-x], add a domain with DNS records, create a key [I].

**MailChannels.** The old no-account Workers offering **has ended**. The provider's blog announced termination on 2024-06-30 [M]; a later notice gives 2024-08-31 [I-x]. Today it is an ordinary keyed API: create an account and key, then add Domain Lockdown, SPF and DKIM records [M].

**Terms.** We did not read every provider's full terms. All uses planned here (sign-in, recovery) are transactional; invites to non-members are the riskiest type [I].

## No domain: what is the least an owner can do?

A `workers.dev` site cannot be authenticated as a sender with outside services, because the owner does not control DNS for `workers.dev` [I]. Using a Gmail address through a third party is also unsound: Google says not to impersonate Gmail From addresses and applies a DMARC quarantine policy [M].

| Option | Reaches strangers? | Verdict |
|---|---|---|
| No email: passkeys, passwords, one-time recovery codes, invite links the owner copies into their own messages | Not applicable | **Recommended default** [I] |
| Brevo with a verified personal address | Apparently yes, from a rewritten address (`brevosend.com`, or `t-sender-sib.com` for transactional mail) [I-x] | Least effort for real email. Brevo calls it a stopgap and warns that recipients may not recognise the sender [I-x]. Test first |
| Cloudflare from `<subdomain>.workers.dev` | No. Verified addresses only [M], each confirmed by clicking a link, 200 per account [M] | Good for **owner alerts and owner recovery** at no cost. Not for members |
| Google Apps Script relay in the owner's Google account | Yes, 100 recipients/day on a consumer account [M] | Works in principle over HTTPS [I]. Owner must deploy a script and guard its URL; quotas can change without notice [M]. Not suggested as a default |
| Buy a domain | Yes, with Resend | **Best route for real email.** Cloudflare Registrar sells at cost with no markup [M]; we did not record a price |

So a domain is not an absolute technical requirement, but it is the practical one for dependable sign-in email.

## Suggestions for the kit

- Put sending behind one small function with `resend`, `brevo`, `cloudflare` and `none` adapters; start with `resend` and `none`.
- Default to `none`. Never lock an owner out because email is missing.
- Count sends per day, reserve some for recovery, and tell the owner when the cap is close.
- Show a plain "email could not be sent" message rather than failing silently.

## Not confirmed

- Brevo's no-domain rewriting: whether it applies to a new free account's API sends, which address recipients see, and inbox placement.
- What Brevo's approval asks for, and whether a `workers.dev` site passes.
- Whether Resend or MailChannels ask for a card at sign-up.
- Mailgun's card rule, and Mailjet's treatment of a Gmail sender.
- Cloudflare's starting daily limit on Workers Paid.
- Actual delivery or spam rates for any service.

## Sources (all checked 2026-12-28)

- Cloudflare: [pricing](https://developers.cloudflare.com/email-service/platform/pricing/), [limits](https://developers.cloudflare.com/email-service/platform/limits/), [send emails](https://developers.cloudflare.com/email-service/get-started/send-emails/), [destination addresses](https://developers.cloudflare.com/email-service/configuration/destination-addresses/), [REST API](https://developers.cloudflare.com/email-service/api/send-emails/rest-api/), [Workers API](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/), [changelog 2026-11-24](https://developers.cloudflare.com/changelog/post/2026-11-24-email-sending-workers-free/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Registrar](https://www.cloudflare.com/products/registrar/)
- Resend: [pricing](https://resend.com/pricing), [pricing in text form](https://resend.com/pricing.md), [resend.dev limit](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain), [no approval](https://resend.com/docs/knowledge-base/does-resend-require-production-approval), [API introduction](https://resend.com/docs/api-reference/introduction), [send email](https://resend.com/docs/api-reference/emails/send-email), [Cloudflare DNS](https://resend.com/docs/dashboard/domains/cloudflare), [acceptable use](https://resend.com/legal/acceptable-use)
- Brevo: [pricing](https://www.brevo.com/pricing/), [send API](https://developers.brevo.com/reference/send-transac-email), [IP security](https://developers.brevo.com/docs/ip-security). Excerpt only: [sender requirements](https://help.brevo.com/hc/en-us/articles/14925263522578), [create a sender](https://help.brevo.com/hc/en-us/articles/208836149), [Free plan limits](https://help.brevo.com/hc/en-us/articles/208580669)
- Mailjet: [pricing](https://www.mailjet.com/pricing/), [Send API v3.1](https://dev.mailjet.com/email/guides/send-api-v31/), [authentication](https://dev.mailjet.com/email/reference/overview/authentication/). Excerpt only: [free webmail senders](https://documentation.mailjet.com/hc/en-us/articles/19308800104091), [Free plan limits](https://documentation.mailjet.com/hc/en-us/articles/19154256993051)
- Postmark: [pricing](https://postmarkapp.com/pricing), [approval](https://postmarkapp.com/support/article/1084-how-does-the-account-approval-process-work), [send API](https://postmarkapp.com/developer/user-guide/send-email-with-api), [sender signatures](https://postmarkapp.com/developer/user-guide/managing-your-account/managing-sender-signatures)
- Amazon SES: [pricing](https://aws.amazon.com/ses/pricing/), [production access](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html), [identities](https://docs.aws.amazon.com/ses/latest/dg/creating-identities.html), [SendEmail](https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_SendEmail.html)
- MailerSend: [pricing and FAQ](https://www.mailersend.com/pricing), [plan limits](https://www.mailersend.com/help/plans-features-and-limits), [email API](https://developers.mailersend.com/api/v1/email.html), [authentication](https://developers.mailersend.com/general.html)
- SMTP2GO: [pricing](https://www.smtp2go.com/pricing/), [free plan](https://www.smtp2go.com/blog/sendgrid-has-ended-its-free-plan-we-have-got-you-covered/), [sender types and sign-up form](https://www.smtp2go.com/blog/sender-domain-vs-single-sender-emails/), [send API](https://developers.smtp2go.com/docs/send-an-email)
- Mailgun: [pricing](https://www.mailgun.com/pricing/), [sandbox](https://documentation.mailgun.com/docs/mailgun/user-manual/domains/domains-sandbox), [messages API](https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/messages). Excerpt only: [authorised recipients](https://help.mailgun.com/hc/en-us/articles/217531258-Authorized-Recipients)
- MailChannels: [pricing](https://www.mailchannels.com/pricing/), [quickstart](https://docs.mailchannels.net/email-api/curl/quickstart), [overview](https://docs.mailchannels.net/email-api/overview), [Workers termination](https://blog.mailchannels.com/important-update-mailchannels-email-sending-api-for-cloudflare-workers-to-be-terminated/). Excerpt only: [end-of-life notice](https://support.mailchannels.com/hc/en-us/articles/26814255454093-End-of-Life-Notice-Cloudflare-Workers)
- Google: [sender guidelines](https://support.google.com/a/answer/81126), [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas)
