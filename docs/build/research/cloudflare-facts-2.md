# Cloudflare facts, second pass

Checked 2026-12-28 against live official docs and by local probes. Probes ran on wrangler 4.147.0 / local workerd, `compatibility_date` 2026-10-01. Nothing here was run on a deployed Worker or a real free account.

**measured** = seen in a probe, or stated outright in the linked official page (the evidence column says which). **inferred** = our reading or arithmetic.

## Summary

| # | Fact | Verdict |
| --- | --- | --- |
| 1 | `sql.exec()` cursor exposes `rowsRead` / `rowsWritten`, and they are the billed numbers, indexes included | Confirmed, with two traps |
| 2 | `transactionSync()` and `transaction()` roll back SQL writes on throw | Confirmed |
| 2b | Writes with no `await` between them are atomic | Confirmed for crashes; **refuted as protection against a thrown error** |
| 3 | `_headers` applies to static assets, works in `wrangler dev`, does not apply to Worker responses | Confirmed |
| 4 | A pending `setTimeout` blocks hibernation and is billed; an alarm does not block it; `setAlarm` = 1 row | Confirmed |
| 5 | PITR on the free plan | 30 days for SQLite objects; free plan **unclear** (docs name no plan) |
| 5b | Owner can export a Durable Object's SQLite data | Confirmed (`cf durable-objects export`, new 2026-12-22); no import |
| 6 | CPU per Durable Object invocation on free | **Unclear**; 10 ms is the better supported reading |
| 7 | SameSite=Strict and `__Host-` cookies on same-site WebSocket handshakes; `Origin` always sent by browsers | Confirmed (Chrome measured); `Origin` can be the string `null` |

## 1. Row counters

| Fact | Verdict | Evidence | Status |
| --- | --- | --- | --- |
| Counters exist and are the billed values | Confirmed | "The number of rows written so far as part of this SQL `query`. This may increase as you iterate the cursor. The final value is used for SQL billing." (same wording for `rowsRead`) https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/ | **measured** (docs) |
| Index writes are counted | Confirmed | "every row update of an index counts as an additional row" (same page) and the probe below | **measured** (docs + probe) |
| Local counts equal production billing | Likely | The docs tie the counter to billing. No deployed comparison was made | **inferred** |

Probe: table `t(id INTEGER PRIMARY KEY, a, b, c)` with indexes on `a` and `b`.

| Statement | rowsWritten |
| --- | --- |
| Insert 1 row | 3 |
| Insert 3 rows in one statement | 9 |
| Update unindexed column | 1 |
| Update one indexed column | 2 |
| Update both indexed columns | 3 |
| Update an indexed column to the value it already has | 2 |
| Update matching no row | 0 |
| Delete 1 row | 1 (index entries not counted) |
| Delete the other 3 rows | 3 |
| Insert, no index, `INTEGER PRIMARY KEY` | 1 |
| Insert, `TEXT PRIMARY KEY` (ordinary table) | 2 (hidden index) |
| Insert, `TEXT PRIMARY KEY ... WITHOUT ROWID` | 1 |
| `INSERT OR IGNORE` of a duplicate | 0 |
| `CREATE TABLE` / each `CREATE INDEX` on an empty table | 2 / 1 |

Traps (both **measured** by probe or docs):

- One `exec()` holding two INSERT statements reported `rowsWritten` 1, not 2. The cursor covers only the last statement. Run one statement per `exec()` when metering.
- The count grows as the cursor is iterated. Read it after consuming the cursor. A plain INSERT already showed its final value without iteration.

## 2. Transactions

| Fact | Verdict | Evidence | Status |
| --- | --- | --- | --- |
| `transactionSync` rolls back on throw | Confirmed | "If `callback()` throws an exception, the transaction will be rolled back." Probe: 2 rows inside, 0 after the throw | **measured** |
| `transaction` (async) rolls back on throw, across an `await` | Confirmed | Docs: SQL run on `ctx.storage` "will be considered part of the transaction". Probe: insert, 20 ms wait, insert, throw: count went 3 → 1 (the earlier value). `txn.rollback()` also worked | **measured** |
| Nested `transactionSync` | Works | Probe: inner throw, caught, undid only the inner row; the outer row stayed | **measured** |
| `BEGIN` / `SAVEPOINT` through `exec()` | Refused | Probe error: "please use the state.storage.transaction() or state.storage.transactionSync() APIs" | **measured** |
| An `async` callback passed to `transactionSync` | Unsafe | Docs: the callback "should not be declared `async`". Probe: it threw, no error came from `transactionSync` itself, and **the row stayed** | **measured** |
| Writes with no `await` between them commit together | Confirmed | "Multiple storage writes without intervening `await` calls are automatically batched into a single atomic implicit transaction" https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/ . Probe: two inserts then `ctx.abort()`: neither survived | **measured** |
| That batching also undoes writes when the handler throws | **Refuted** | Probe: two inserts, then an uncaught synchronous `throw` from `fetch()`. Both rows were still there, including after the object was restarted | **measured** |
| Output gates | Confirmed | "hold outgoing network messages ... until pending storage writes complete" (rules page) | **measured** (docs) |

So any multi-statement change that can throw part way needs `transactionSync`.

## 3. `_headers` for static assets

Source: https://developers.cloudflare.com/workers/static-assets/headers/

| Fact | Verdict | Evidence | Status |
| --- | --- | --- | --- |
| Applies custom headers to asset responses | Confirmed | `_headers` is "parsed by Workers and its rules will be applied to static asset responses" | **measured** (docs) |
| Works in local `wrangler dev` | Confirmed | Log: "Parsed 1 valid header rule". `curl -I /` and `/a.css` both returned `content-security-policy: default-src 'self'` and `x-content-type-options: nosniff` | **measured** (probe) |
| Limits | 100 rules, 2,000 characters a line | "You may define up to 100 header rules. Each line in the `_headers` file has a 2,000 character limit" (name, value and spacing count) | **measured** (docs) |
| Applies to responses the Worker creates | Refuted | "not applied to responses generated by your Worker code, even if the request URL matches a rule". Probe: `/api/plain` had neither header | **measured** |
| Applies when the Worker returns `env.ASSETS.fetch()` | Yes locally | Probe: a `run_worker_first` path returning `env.ASSETS.fetch("/a.css")` carried both headers. The docs say you will "likely need to attach" headers in the Worker in that setup, so recheck after deploy | **measured** locally, **inferred** in production |

A long CSP must fit on one 2,000 character line.

## 4. Timers, alarms and hibernation

| Fact | Verdict | Evidence | Status |
| --- | --- | --- | --- |
| Pending `setTimeout` blocks hibernation | Confirmed | Hibernation needs "No `setTimeout`/ `setInterval` scheduled callbacks are set" https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/ and the probe below | **measured** |
| That time is billed | Confirmed | Charged when "idle but does not meet the conditions for hibernation" https://developers.cloudflare.com/durable-objects/platform/pricing/ | **measured** (docs) |
| Idle but able to hibernate is not billed | Confirmed | "does not incur duration charges, even during the brief window before the runtime hibernates it" (pricing) | **measured** (docs) |
| Alarm does not block hibernation | Confirmed by omission | A pending alarm is not in the list of blocking conditions, and an alarm wakes an object that is not running. A pending alarm longer than 10 s was not probed | **inferred** |
| Each `setAlarm()` is a row written | Confirmed | "Each `setAlarm()` is billed as a single row written." Alarm invocations also count as requests (pricing) | **measured** (docs) |
| Object keeps one alarm | Confirmed | "able to schedule a single alarm at a time"; a new `setAlarm` overrides the old https://developers.cloudflare.com/durable-objects/api/alarms/ | **measured** (docs) |
| Hibernation discards memory | Confirmed | "When hibernated, the in-memory state is discarded" (lifecycle) | **measured** (docs) |

Probe: a hibernatable WebSocket is held open and the object reports an id made in its constructor. A changed id means it left memory.

| Case | Id at 13.6 s | Id at 31 s |
| --- | --- | --- |
| No timer | changed | changed |
| One 5 s `setTimeout` | same | changed |
| Repeating 5 s `setInterval` | same | same |
| One 5 s alarm (fired at 5.1 s, same instance) | same | changed |

Arithmetic (**inferred**), using 0.128 GB as the pricing examples do:

- One 5 s timer costs 0.64 GB-s. An object awake for a full day costs about 11,059 GB-s, 85% of the free 13,000 GB-s/day. A single object that never sleeps fits; two in one account do not.
- An alarm every 5 s all day costs 17,280 rows written and 17,280 requests, 17% of each daily free limit.

For one object, a 5 s one-shot timer started only when the buffer goes from empty to non-empty spends duration, which is plentiful, instead of rows, which are scarce. Either way the buffered lines live only in memory: a deploy, crash or runtime update can lose up to 5 s of them.

## 5. Recovery and backup

| Fact | Verdict | Evidence | Status |
| --- | --- | --- | --- |
| PITR window | 30 days | "restore a Durable Object's embedded SQLite database to any point in time in the past 30 days" https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/ | **measured** (docs) |
| Available on the free plan | Unclear, probably yes | The PITR section names no plan and no free-plan exclusion; the free plan does get SQLite objects. No sentence says "Free" | **inferred** |
| Works locally | No | "not supported in local development". Probe: `getBookmarkForTime` and `onNextSessionRestoreBookmark` threw "does not implement point-in-time recovery"; `getCurrentBookmark` returned a value | **measured** |
| PITR is a backup | No | "It does not export a backup or restore another object." It overwrites the live object in place, and the Worker's own code must call it | **measured** (docs) |
| Supported export | Yes, new 2026-12-22 | `cf durable-objects export --worker <W> --class <C> --name <N>` writes a `.sqlite` file without waking the object. There is also a REST endpoint. https://developers.cloudflare.com/durable-objects/observability/export-database/ | **measured** (docs), not run |
| Export needs | `cf` 1.0.0+ | A separate npm package `cf` (latest 1.4.0), not wrangler; `Editor` access to the Worker; the object's exact name. `--timestamp` / `--bookmark` (30 days back) need 1.2.0+ | **measured** (docs, npm registry) |
| Export limits | Limited | 2 at once, 10 starts a minute; recent writes "may be absent"; scripts must check `incomplete`; Cloudflare describes it as for debugging, "not bulk exports or fleet-wide backups" | **measured** (docs) |
| Export on the free plan | Unclear | The page names no plan | **inferred** |
| Restore from an exported file | Not supported | "Database export does not add file import or restore." | **measured** (docs) |

The export holds the whole database, including any stored chat lines, sessions and email addresses.

## 6. CPU limit on the free plan

**Unclear in the docs. 10 ms is better supported. Design for 10 ms until the stage 2 test deploy measures it.**

For 10 ms:

- "Durable Objects are Worker scripts, and have the same per invocation CPU limits as any Workers do." The link goes to the account plan table, where CPU time reads "10 ms" for Workers Free and "5 min" for Workers Paid. https://developers.cloudflare.com/durable-objects/platform/limits/ , https://developers.cloudflare.com/workers/platform/limits/
- "Workers limits also apply. Limits that depend on your Workers plan are identified on that page." (Durable Objects limits page, first paragraph)
- Free: "10 milliseconds of CPU time per invocation" https://developers.cloudflare.com/workers/platform/pricing/

For 30 s:

- "CPU per request | 30 seconds (default) / configurable to 5 minutes of active CPU time" (Durable Objects limits table)
- "By default, the maximum CPU time per Durable Objects invocation (HTTP request, WebSocket message, or Alarm) is set to 30 seconds" (same page)
- "Each incoming HTTP request or WebSocket *message* resets the remaining available CPU time to 30 seconds." (same page, footnote 4)

Why 10 ms reads better (**inferred**): "30 seconds, configurable to 5 minutes" is word for word the Paid default on the Workers page, and the Durable Objects page sends plan-dependent limits there. Against that, the Durable Objects table does mark Free values on other rows and marks none on the CPU row.

## 7. Cookies and Origin on the WebSocket handshake

| Fact | Verdict | Evidence | Status |
| --- | --- | --- | --- |
| Handshake sends cookies | Confirmed | The WebSocket request has mode "websocket" and "credentials mode is "include"" https://websockets.spec.whatwg.org/ | **measured** (spec) |
| SameSite=Strict is sent same-site | Confirmed | MDN: "Send the cookie only for requests originating from the same site that set the cookie." https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie ; probe below | **measured** (Chrome) |
| `__Host-` rules | Confirmed | MDN: needs `Secure`, `Path=/`, no `Domain`. Probe: a `__Host-` cookie with `Path=/x` was not stored | **measured** (Chrome) |
| Browsers always send `Origin` | Confirmed | RFC 6455 section 4.1: "The request MUST include a header field with the name \|Origin\| if the request is coming from a browser client." Fetch standard: if the mode is "websocket", append `Origin`. https://www.rfc-editor.org/rfc/rfc6455 , https://fetch.spec.whatwg.org/ | **measured** (spec) |
| Other clients | Can omit or fake it | RFC 6455: a non-browser client "MAY include this header field" | **measured** (spec) |

Probe: Chrome 159, cookies set on `http://localhost:8821`, socket opened to `ws://localhost:8821`.

| Page opening the socket | Cookies received | Origin received |
| --- | --- | --- |
| Same origin | Strict, Lax, None | `http://localhost:8821` |
| `http://127.0.0.1:8821` (another site) | None only | `http://127.0.0.1:8821` |
| Sandboxed iframe on the same page | None only | `null` |

- "Same site" is wider than "same origin". `workers.dev` is on the Public Suffix List, so other accounts' subdomains are other sites, but two Workers under the same account subdomain are the same site (**inferred** from the list). Check that `Origin` exactly equals the site's own origin, and reject missing or `null`.
- `Secure` and `__Host-` cookies worked on plain `http://localhost` in Chrome. Firefox and Safari were not tested.

## Still open

1. CPU limit for a Durable Object on a free account: measure in the stage 2 test deploy, for an HTTP request and for a WebSocket message separately.
2. In the same deploy, check that PITR and `cf durable-objects export` work on a free account.
3. In the same deploy, compare the `rowsWritten` total with the dashboard, and check `_headers` on `env.ASSETS.fetch()` responses.
