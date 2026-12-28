# Cloudflare Free plan limits

Read from the live pages on developers.cloudflare.com on 2026-12-28. **measured** = stated on the official page. **inferred** = our arithmetic or reading, not stated outright. Limits are for the Workers Free plan unless noted.

## 1. Workers

| Limit | Value | Status | Source | Date checked |
| --- | --- | --- | --- | --- |
| Requests | 100,000/day per account, resets midnight UTC | **measured** | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-28 |
| What counts as a Worker request | Each HTTP request that runs the Worker; a WebSocket connection counts once (the Upgrade). WS messages routed through a Worker do not count as Worker requests | **measured** | https://developers.cloudflare.com/workers/platform/pricing/ | 2026-12-28 |
| CPU time per HTTP request / per Cron Trigger | 10 ms / 10 ms. Waiting on I/O does not count. Occasional overruns are tolerated; consistent overruns are terminated with Error 1102 | **measured** | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-28 |
| CPU time for a WS message in a Durable Object | See the CPU row in section 2: separate budget, reset on every message | **measured** | https://developers.cloudflare.com/durable-objects/platform/limits/ | 2026-12-28 |
| Subrequests per invocation | 50 external; 1,000 to internal Cloudflare services | **measured** | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-28 |
| Simultaneous outgoing connections | 6 per request | **measured** | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-28 |
| Memory | 128 MB per isolate (not per request) | **measured** | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-28 |
| Worker size | 64 MiB uncompressed; no compressed limit (same on Free and Paid) | **measured** | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-28 |
| Startup time | 1 second | **measured** | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-28 |
| Workers per account / Cron Triggers per account | 100 / 5 | **measured** | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-28 |
| Environment variables + secrets | 64 per Worker, 5 KB each | **measured** | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-28 |
| Incoming request body | 100 MB (Cloudflare Free zone plan) | **measured** | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-28 |
| Static assets | 20,000 files per Worker version; 25 MiB per file; no storage cost | **measured** | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-28 |
| Do static asset requests use the quota? | No: free and unlimited | **measured** | https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ | 2026-12-28 |
| Exception 1: `run_worker_first` | Matching requests always invoke the Worker; over quota they get 429 instead of the asset | **measured** | https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ | 2026-12-28 |
| Exception 2: Workers Caching enabled | Requests served from the Worker's cache are billed as requests, including static asset requests | **measured** | https://developers.cloudflare.com/workers/platform/pricing/ | 2026-12-28 |
| Workers Logs (`observability.enabled` is on in wrangler.jsonc) | 0.5 GB ingested/day per account, 7-day retention, 256 KB per log. Ingestion stops at the limit until 00:00 UTC | **measured** | https://developers.cloudflare.com/observability/pricing/<br>https://developers.cloudflare.com/workers/observability/logs/workers-logs/ | 2026-12-28 |

## 2. Durable Objects

| Limit | Value | Status | Source | Date checked |
| --- | --- | --- | --- | --- |
| Storage backend | SQLite-backed only on Free | **measured** | https://developers.cloudflare.com/durable-objects/platform/pricing/ | 2026-12-28 |
| Requests | 100,000/day. Includes HTTP requests, RPC sessions, WebSocket messages and alarm invocations | **measured** | https://developers.cloudflare.com/durable-objects/platform/pricing/ | 2026-12-28 |
| Incoming WS messages | 20:1 ratio "for compute requests billing-only": 100 incoming messages = 5 requests. Metrics show the raw count | **measured** | https://developers.cloudflare.com/durable-objects/platform/pricing/ | 2026-12-28 |
| Is the 20:1 ratio applied to the Free daily quota? | Probably, as the quota row links to that footnote; then 100,000 requests = up to 2,000,000 incoming messages/day. Not stated outright; worst case is 100,000 | **inferred** | https://developers.cloudflare.com/durable-objects/platform/pricing/ | 2026-12-28 |
| Outgoing WS messages; protocol pings | Not charged. Opening a WebSocket costs one request | **measured** | https://developers.cloudflare.com/durable-objects/platform/pricing/ | 2026-12-28 |
| Duration | 13,000 GB-s/day, billed at 128 MB regardless of use | **measured** | https://developers.cloudflare.com/durable-objects/platform/pricing/ | 2026-12-28 |
| Duration for ONE object awake all day | 86,400 s x 0.128 GB = 11,059 GB-s, which fits. 13,000 GB-s is about 28.2 object-hours/day, so two always-awake objects do not fit | **inferred** | https://developers.cloudflare.com/durable-objects/platform/pricing/ | 2026-12-28 |
| Hibernation and duration | An idle object eligible for hibernation is not billed, even before it is evicted. Currently hibernates after 10 s of inactivity | **measured** | https://developers.cloudflare.com/durable-objects/platform/pricing/<br>https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/ | 2026-12-28 |
| What blocks hibernation | `setTimeout`/`setInterval`, unfinished I/O or `waitUntil`, open outbound connections, standard `ws.accept()`, a request in progress | **measured** | https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/ | 2026-12-28 |
| Auto-response (`setWebSocketAutoResponse`) | No duration charge; request and response at most 2,048 characters each | **measured** | https://developers.cloudflare.com/durable-objects/platform/pricing/<br>https://developers.cloudflare.com/durable-objects/api/state/ | 2026-12-28 |
| Hibernatable WebSockets per object | 32,768 maximum; CPU/memory may bind sooner | **measured** | https://developers.cloudflare.com/durable-objects/api/state/ | 2026-12-28 |
| WebSocket attachment (`serializeAttachment`) | 16,384 bytes | **measured** | https://developers.cloudflare.com/durable-objects/best-practices/websockets/ | 2026-12-28 |
| Incoming WebSocket message size | 32 MiB | **measured** | https://developers.cloudflare.com/durable-objects/platform/limits/ | 2026-12-28 |
| Storage per account | 5 GB total on Free | **measured** | https://developers.cloudflare.com/durable-objects/platform/limits/ | 2026-12-28 |
| Storage per object | **Docs conflict.** Limits table: 10 GB, with a footnote on the 5 GB account cap. FAQ on the same page: 1 GB on Free, then `SQLITE_FULL` (reads and deletes still work). Plan for 1 GB | **measured** | https://developers.cloudflare.com/durable-objects/platform/limits/ | 2026-12-28 |
| Rows read | 5 million/day | **measured** | https://developers.cloudflare.com/durable-objects/platform/pricing/ | 2026-12-28 |
| Rows written | 100,000/day. Deletes count; each `setAlarm()` counts as 1 row | **measured** | https://developers.cloudflare.com/durable-objects/platform/pricing/ | 2026-12-28 |
| Index cost | Writing an indexed column adds at least 1 row written per index | **measured** | https://developers.cloudflare.com/durable-objects/best-practices/access-durable-objects-storage/ | 2026-12-28 |
| Chat messages/day the write limit allows | About 33,000 if each message writes 1 table row + 2 index rows; about 50,000 with 1 index; fewer once pruning, presence and alarms are counted | **inferred** | https://developers.cloudflare.com/durable-objects/platform/pricing/<br>https://developers.cloudflare.com/durable-objects/best-practices/access-durable-objects-storage/ | 2026-12-28 |
| Max row / string / BLOB; key + value | 8 MB; 8 MB combined | **measured** | https://developers.cloudflare.com/durable-objects/platform/limits/ | 2026-12-28 |
| SQL limits | 100 columns/table; 100 KB statement; 100 bound parameters; 50-byte LIKE/GLOB pattern | **measured** | https://developers.cloudflare.com/durable-objects/platform/limits/ | 2026-12-28 |
| CPU per invocation | 30 s default, reset by each HTTP request or WebSocket message (alarms are listed as invocations too). The table has no separate Free value | **measured** | https://developers.cloudflare.com/durable-objects/platform/limits/ | 2026-12-28 |
| Does that 30 s apply on Free? | Probably, but the same page also says objects "have the same per invocation CPU limits as any Workers do", which on Free is 10 ms. Not resolved by the docs | **inferred** | https://developers.cloudflare.com/durable-objects/platform/limits/<br>https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-28 |
| Throughput per object | Soft limit 1,000 requests/s; single-threaded | **measured** | https://developers.cloudflare.com/durable-objects/platform/limits/ | 2026-12-28 |
| Alarms | One pending alarm per object; at-least-once; up to 6 retries from 2 s backoff; 15 min wall time | **measured** | https://developers.cloudflare.com/durable-objects/api/alarms/<br>https://developers.cloudflare.com/durable-objects/platform/limits/ | 2026-12-28 |
| Objects / classes | Unlimited objects; 100 classes per account on Free | **measured** | https://developers.cloudflare.com/durable-objects/platform/limits/ | 2026-12-28 |

## 3. D1

| Limit | Value | Status | Source | Date checked |
| --- | --- | --- | --- | --- |
| Databases / size / account storage | 10 / 500 MB each / 5 GB total | **measured** | https://developers.cloudflare.com/d1/platform/limits/ | 2026-12-28 |
| Rows read / written | 5 million/day / 100,000/day; indexes add written rows | **measured** | https://developers.cloudflare.com/d1/platform/pricing/ | 2026-12-28 |
| Queries per Worker invocation | 1,000 on Free; a `batch()` counts as one | **measured** | https://developers.cloudflare.com/d1/platform/limits/ | 2026-12-28 |
| Max row, string or BLOB | 2 MB | **measured** | https://developers.cloudflare.com/d1/platform/limits/ | 2026-12-28 |
| Query duration / result size | 30 s / 50 MB | **measured** | https://developers.cloudflare.com/d1/platform/limits/ | 2026-12-28 |
| Time Travel | 7 days on Free | **measured** | https://developers.cloudflare.com/d1/platform/limits/ | 2026-12-28 |
| Daily limit exceeded | Queries return errors until midnight UTC; stored data is unaffected; enforced since 2026-09-01 | **measured** | https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/<br>https://developers.cloudflare.com/d1/observability/debug-d1/ | 2026-12-28 |
| Storage limit exceeded | No inserts or new tables/indexes until data is removed | **measured** | https://developers.cloudflare.com/d1/platform/pricing/ | 2026-12-28 |
| Is the D1 rows quota separate from the Durable Objects one? | Probably separate: each product lists its own. Not stated outright | **inferred** | https://developers.cloudflare.com/d1/platform/pricing/<br>https://developers.cloudflare.com/durable-objects/platform/pricing/ | 2026-12-28 |

## 4. KV, Turnstile, rate limiting, email

| Limit | Value | Status | Source | Date checked |
| --- | --- | --- | --- | --- |
| KV operations | 100,000 reads/day; 1,000 each of writes, deletes and lists/day; 1 write/s to the same key | **measured** | https://developers.cloudflare.com/kv/platform/limits/<br>https://developers.cloudflare.com/kv/platform/pricing/ | 2026-12-28 |
| KV storage | 1 GB; value up to 25 MiB; key up to 512 bytes | **measured** | https://developers.cloudflare.com/kv/platform/limits/ | 2026-12-28 |
| KV over limit | Operations of that type fail until 00:00 UTC | **measured** | https://developers.cloudflare.com/kv/platform/pricing/ | 2026-12-28 |
| Turnstile | Free plan: 20 widgets, 10 hostnames per widget, unlimited challenges; usable without other Cloudflare services | **measured** | https://developers.cloudflare.com/turnstile/plans/ | 2026-12-28 |
| Rate Limiting binding: features | GA since 2025-09-19. Period must be 10 or 60 s. Counts are per Cloudflare location, approximate and eventually consistent | **measured** | https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/<br>https://developers.cloudflare.com/changelog/post/2025-09-19-ratelimit-workers-ga/ | 2026-12-28 |
| Rate Limiting binding: on Free? | Probably available: neither page names a plan requirement, but neither confirms Free or gives a quota | **inferred** | https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ | 2026-12-28 |
| Email from Workers on Free | **Only to verified destination addresses in your own account.** Any other recipient needs Workers Paid. Available on Free since 2026-11-24 | **measured** | https://developers.cloudflare.com/email-service/platform/pricing/<br>https://developers.cloudflare.com/email-service/platform/limits/<br>https://developers.cloudflare.com/changelog/post/2026-11-24-email-sending-workers-free/ | 2026-12-28 |
| Verified destination addresses | 200 per account; each must click a verification email. Sends to them are free and outside the daily limit | **measured** | https://developers.cloudflare.com/email-service/platform/limits/ | 2026-12-28 |
| Password-reset or signup email to members on Free | Not workable with Cloudflare email; needs Workers Paid, a third-party provider, or a design without email | **inferred** | https://developers.cloudflare.com/email-service/platform/pricing/ | 2026-12-28 |
| Email size / recipients | 25 MiB / 50 per message | **measured** | https://developers.cloudflare.com/email-service/platform/limits/ | 2026-12-28 |

## 5. When a daily limit is hit

| Limit | Value | Status | Source | Date checked |
| --- | --- | --- | --- | --- |
| Reset time | 00:00 UTC for Workers, Durable Objects, D1 and KV | **measured** | https://developers.cloudflare.com/workers/platform/limits/<br>https://developers.cloudflare.com/durable-objects/platform/pricing/<br>https://developers.cloudflare.com/d1/platform/pricing/<br>https://developers.cloudflare.com/kv/platform/pricing/ | 2026-12-28 |
| Workers requests | Error 1027. A route can be set to fail open (bypass the Worker) or fail closed (error page) | **measured** | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-28 |
| Static assets while over quota | Requests that go straight to assets should still work, since they never invoke the Worker | **inferred** | https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ | 2026-12-28 |
| Durable Objects, any limit | Further operations "may fail with an error" | **measured** | https://developers.cloudflare.com/durable-objects/platform/pricing/ | 2026-12-28 |
| Durable Objects, rows read or written | SQLite-backed objects in the account **cannot start** until reset. Requests that need to start one fail even if they touch no storage | **measured** | https://developers.cloudflare.com/durable-objects/platform/pricing/ | 2026-12-28 |
| Effect on Lobby23 | With one object for the whole site, exhausting row writes can take down chat, boards and login until 00:00 UTC, not just posting | **inferred** | https://developers.cloudflare.com/durable-objects/platform/pricing/ | 2026-12-28 |
| Billing | No overage charges found on Free: usage is refused, not billed (Cloudflare says Free users are not charged for SQLite storage) | **inferred** | https://developers.cloudflare.com/changelog/post/2025-12-12-durable-objects-sqlite-storage-billing/ | 2026-12-28 |

## Not confirmed

- Whether the 20:1 WebSocket message ratio applies to the Free daily request quota.
- Whether Durable Object invocations on Free get 30 s of CPU or 10 ms. Test on a Free account before putting password hashing there.
- Whether the per-object storage cap on Free is 1 GB or 10 GB (the 5 GB account cap applies either way).
- Whether the Rate Limiting binding is available on Free, and any quota. A deploy on a Free account would settle it.
- What happens to messages on already-open WebSockets once a Free daily limit is hit. The docs cover this only for paid spending limits.
- The exact error text a Durable Object returns over a Free daily limit.
- Whether an indexed row's deletion also counts its index entries as rows written.

Nothing here was tested against a live Cloudflare account.
