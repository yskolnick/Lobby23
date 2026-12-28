# Testing options (researched 2026-12-28)

Labels: **measured** = I ran it on this machine, read it in the installed package or npm registry, or it is a direct statement in the linked official page (then marked "measured, docs").
**inferred** = my conclusion; not directly tested or stated.

Test setup: Node 22.24.0, wrangler 4.147.0 (the installed version), throwaway probe Workers outside the repo. Nothing here has run on GitHub Actions yet.

## Recommendation

| Layer | Use | New dependency |
|---|---|---|
| Server | Keep `node:test`; use wrangler's `createTestHarness()` for new tests | none (already in wrangler) |
| Real restart | One small `node:test` file that starts `wrangler dev --persist-to <dir>` twice | none |
| Browser | `playwright` as a library inside `node:test`, or `@playwright/test` if its runner is wanted | Apache-2.0 |
| Accessibility | `@axe-core/playwright` | MPL-2.0 |

Skip the Vitest integration for now: it adds a second test runner for abilities the harness mostly has already. Reconsider it if tests need to call private DO methods or fire alarms on demand.

## 1. Server test options

### Names that changed

- **measured**: `@cloudflare/vitest-pool-workers` is deprecated on npm: "has been renamed to @cloudflare/vitest-plugin. This package will not receive future updates." Its last version is 0.23.0. ([migration guide](https://developers.cloudflare.com/workers/testing/vitest-integration/migration-guides/migrate-to-vitest-plugin/))
- **measured**: the replacement is `@cloudflare/vitest-plugin` 1.13.2, MIT, peer `vitest ^4.1.0 || ^5.0.0` (current Vitest 5.1.2, MIT).
- **measured, docs**: `unstable_startWorker()` and `unstable_dev()` are deprecated in favour of `createTestHarness()`. ([source](https://developers.cloudflare.com/workers/testing/unstable_startworker/))
- **measured, docs**: Cloudflare suggests the Vitest integration for unit tests and the "test server" for integration tests. ([source](https://developers.cloudflare.com/workers/testing/))
- **measured, docs**: the test server has two forms: `createTestHarness()` from `wrangler`, for Wrangler projects, and `@cloudflare/test-server` (0.3.2, MIT), for projects using the new `cf` CLI. The second is labelled experimental. Lobby23 is a Wrangler project, and the docs say an existing project should use the CLI it already uses. ([source](https://developers.cloudflare.com/workers/testing/test-server/))

### What each can test

| | `wrangler dev` + node:test (today) | `createTestHarness()` + node:test | `@cloudflare/vitest-plugin` | Miniflare directly | `getPlatformProxy()` |
|---|---|---|---|---|---|
| DO sleep/wake | Yes, by idling over 10 s (**measured**) | Yes, on demand (**measured**) | Yes, on demand (**measured**) | Method exists in the installed package; not run | No (**inferred**) |
| Data across a full process restart | Yes, `--persist-to` (**measured**) | No persist option in its docs or types; `reset()` wipes. `update()` reloads the Worker and keeps data (**measured**) | Not its purpose (**inferred**) | Yes, `durableObjectsPersist` (docs) | `persist` option (docs); DO needs a separate Worker |
| D1 + migrations | Yes, `d1 migrations apply --local --persist-to` (**measured**) | Yes, `worker.applyD1Migrations('DB')` (**measured**) | Yes, `applyD1Migrations()` (docs) | Manual (**inferred**) | Binding only, no Worker (docs) |
| Cookies over HTTP | Yes (**measured** in Chromium) | Yes, `Set-Cookie` seen (**measured**) | Calls the handler, no real browser (**inferred**) | Yes (**inferred**) | No (**inferred**) |
| WebSocket reconnect | Yes; restart closes with 1006 (**measured**) | Yes; `webSockets:'close'` closes with 1006 (**measured**) | `webSockets:'close'` option (docs) | Not run | No (**inferred**) |
| Read DO SQLite | No, only via the Worker | Yes, `getDurableObjectStorage()` (**measured**) | Yes, `runInDurableObject()` (docs) | Not run | No (**inferred**) |
| Run a DO alarm | Wait for it | Wait for it; a 1 s alarm fired (**measured**) | On demand, `runDurableObjectAlarm()` (**measured**) | Not run | No (**inferred**) |
| Static assets + routing | Yes | Yes (**measured**) | Handler calls skip asset routing (docs) | Manual config (**inferred**) | No |

Sources: [wrangler API](https://developers.cloudflare.com/workers/wrangler/api/), [Vitest test APIs](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/), [Miniflare DO](https://developers.cloudflare.com/workers/testing/miniflare/storage/durable-objects/), [Vitest binding support](https://developers.cloudflare.com/workers/testing/vitest-integration/).

### Vitest plugin details

- **measured, docs**: storage is isolated **per test file, not per test**. The old per-test `isolatedStorage` option was removed; use `reset()` between tests. ([source](https://developers.cloudflare.com/workers/testing/vitest-integration/isolation-and-concurrency/))
- **measured, docs**: no native V8 coverage (use Istanbul); fake timers do not fire DO alarms. ([source](https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/))
- **measured**: a clean install works with Vitest 5.1.2 and plain JS; one test of eviction with a live socket, `runInDurableObject` and `runDurableObjectAlarm` passed. That separate install was 280 MB.

### Harness details

- **measured**: a 3-test probe file, including a 2.5 s alarm wait, took 5.4 s in total. No `--test-force-exit` was needed.
- **measured**: test-only variables go in `workers: [{ configPath, vars: { TRUST_TEST_IP: '1' } }]`.
- **measured, docs**: `server.reset()` recreates storage, and the URL may change after it, so call `listen()` again to get the URL.
- **measured**: `listDurableObjectIds` and `evictDurableObject` are in the installed 4.147.0 types and work, but the wrangler API page's method list leaves them out. The ["Prepare test state" page](https://developers.cloudflare.com/workers/testing/test-server/prepare-test-state/) mentions them for the `cf` version.
- **inferred**: because of that gap, keep eviction calls behind one helper so a rename is a one-line fix.
- **measured**: newest wrangler is 4.177.0 and needs Node >=22.19.0; `package.json` says `>=22`.
- **measured, docs**: Miniflare is not a hardened sandbox; do not run untrusted Worker code with it. ([source](https://developers.cloudflare.com/workers/testing/)) **inferred**: this matters for CI on pull requests from forks, so give that job no secrets.

## 2. Sleep/wake and restart

### Sleep and wake, on demand (best for most tests)

**measured** on the real Lobby23 Worker: a user-made room and its member survived the nap, and a message sent afterwards reached the other person over the same open sockets.

```js
const { createTestHarness } = require('wrangler');
const server = createTestHarness({ root: repoRoot,
  workers: [{ configPath: './wrangler.jsonc', vars: { TRUST_TEST_IP: '1' } }] });
const { url } = await server.listen();
const worker = server.getWorker();
// ...open sockets, change state...
await worker.evictDurableObject('CHAT', { name: 'main', webSockets: 'hibernate' });
// ...use the SAME sockets; the constructor has run again...
await server.close();
```

- **measured** (probe): after `hibernate`, an ID set in the constructor changed, while the SQLite row, the open socket and its attachment stayed.
- **measured** (probe): `webSockets: 'close'` closed the client with code 1006. Use it for reconnect tests.
- Docs for the same operation: [evictDurableObject](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/), [testing eviction](https://developers.cloudflare.com/durable-objects/examples/testing-with-durable-objects/).

### Natural sleep (one slow check, optional)

- **measured, docs**: hibernation comes after 10 s without events, only if nothing blocks it, such as `setTimeout`/`setInterval` or a request still running. ([source](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/))
- **measured**: under local `wrangler dev`, 15 s idle re-ran the constructor with the socket still open. This is the check that catches a stray timer that keeps the object awake (**inferred**).

### A restart keeps stored data

**measured**: DO SQLite and D1 rows both survived; open sockets closed with 1006.

1. Make a temp dir. For D1: `wrangler d1 migrations apply DB --local --persist-to <dir>` with `CI=1`.
2. Start `wrangler dev --port <p> --persist-to <dir>`, then write data.
3. Send SIGTERM and **wait for the `exit` event**.
4. Start again with the same `<dir>`, then read the data back. Startup took about 1.5 s here.

The same `--persist-to` must be passed to every wrangler command. ([local data](https://developers.cloudflare.com/workers/local-development/local-data/), [D1 local](https://developers.cloudflare.com/d1/best-practices/local-development/))

### Cookies

- **measured**: Chromium stored and returned a `__Host-` + `Secure` + `HttpOnly` cookie on `http://localhost`, so local browser tests can use production cookie settings. Firefox and WebKit were not tested.
- **measured**: Node 22's `WebSocket` accepts `new WebSocket(url, { headers: { cookie } })`, and the Worker received the cookie. This is a Node feature; browsers do not allow it.

## 3. Browser tests

- **measured**: the script printed `chromium 159.0.8154.112 playwright 1.63.0` using the global install. npm's current version is 1.66.1, Apache-2.0.
- **measured**: `@axe-core/playwright` 4.14.1 and `axe-core` 4.14.1 are MPL-2.0; the first needs Node >=22.12.
- **inferred** (not legal advice): MPL-2.0 is file-level copyleft. As an unmodified dev dependency that is not shipped to users, it does not affect the MIT license of this repo.
- **measured**: Playwright as a library, axe and `createTestHarness()` ran together in one `node:test` file against the real front end.
- **inferred**: `@playwright/test` adds traces, retries, an HTML report and auto-waiting assertions, at the cost of a second runner. Cloudflare documents a [Playwright fixture for the harness](https://developers.cloudflare.com/workers/testing/test-server/integrations/).

### Checks and how to do them

| Check | How |
|---|---|
| 360px | `viewport: { width: 360, height: 740 }`, then assert `document.documentElement.scrollWidth <= innerWidth` |
| Reduced motion | context option `reducedMotion: 'reduce'` ([docs](https://playwright.dev/docs/api/class-testoptions)); **measured**: the media query matched |
| Keyboard only | `page.keyboard.press('Tab')`, assert `document.activeElement` and `:focus-visible`; complete a whole task with no mouse calls |
| axe | `new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()`, assert `violations` is empty ([docs](https://playwright.dev/docs/accessibility-testing)) |

axe finds only some problems, so the keyboard check and a human pass are still needed (**inferred**).

### What the trial run found on the current page (360px, start screen only)

**measured**: no sideways scroll; the first five Tab stops were buttons with visible focus; axe reported one serious rule, `color-contrast`, on 4 elements:

| Element | Contrast | Needed |
|---|---|---|
| `.logo > span` | 1.3 | 3 |
| `#topic` | 4.09 | 4.5 |
| `.people-title` | 4.39 | 4.5 |
| `.people-hint` | 1.56 | 4.5 |

An axe test asserting zero violations will fail until these are fixed.

### Running in GitHub Actions

- **measured, docs**: install with `npx playwright install --with-deps --only-shell chromium`-style flags; `--only-shell` skips the full browser for headless runs. ([browsers](https://playwright.dev/docs/browsers)) The exact combination with `chromium` was not run.
- **measured, docs**: Playwright does **not** recommend caching browsers: restoring takes about as long as downloading, and Linux system packages cannot be cached. If caching anyway, key it on the Playwright version. ([CI](https://playwright.dev/docs/ci#caching-browsers))
- **inferred**: on this machine, pin Playwright 1.63.0 or load the global copy. Each Playwright version needs its own browser build, so a different version will not find the pre-installed one.

## 4. GitHub Actions and security settings

### Workflow shape (not yet run on GitHub)

```yaml
name: test
on:
  push: { branches: [main] }
  pull_request:
permissions:
  contents: read
jobs:
  server:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with: { persist-credentials: false }
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm test
```

- **measured**: both SHAs came from `git ls-remote --tags` on the official action repos on 2026-12-28. `actions/upload-artifact` v7.0.2 is `cf430e030ddbb5b0abf93d22962f4752f3646cd9`, for browser reports.
- **measured, docs**: `contents: read` is what the [checkout README](https://github.com/actions/checkout) recommends; `persist-credentials: false` stops the token being kept in git config.
- **measured, docs**: GitHub warns against `pull_request_target` with a checkout of untrusted code. ([secure use](https://docs.github.com/en/actions/reference/security/secure-use)) Use `pull_request`.
- **measured, docs**: GitHub now calls a workflow **lockfile** (`.github/workflows/actions.lock`, made by the `gh actions-lock` extension) the strongest protection; it supersedes SHA pinning in repos that adopt it, and also covers actions used by other actions. ([lockfiles](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles))
- **inferred**: start with SHA pins. This workflow uses two first-party actions, and pins need no extra tool.
- **inferred**: the default branch name `main` is assumed.

### Settings to turn on (public repo)

**measured, docs** for all steps. Start at: repo > **Settings** > sidebar section **Security and quality** > **Advanced Security**. (The GitHub quickstart page still calls that section "Security".)

| Feature | Click | Source |
|---|---|---|
| Secret scanning | "Secret Protection" > **Enable** | [docs](https://docs.github.com/en/code-security/how-tos/secure-your-secrets/detect-secret-leaks/enable-secret-scanning) |
| Push protection | In "Secret Protection", "Push protection" > **Enable** (off by default, even on public repos) | [docs](https://docs.github.com/en/code-security/how-tos/secure-your-secrets/prevent-future-leaks/enable-push-protection) |
| CodeQL default setup | "Code Security", right of "CodeQL analysis": **Set up** > **Default** > **Enable CodeQL** | [docs](https://docs.github.com/en/code-security/how-tos/find-and-fix-code-vulnerabilities/configure-code-scanning/configure-code-scanning) |
| Dependency graph | **Enable** (needed first for Dependabot alerts) | [docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-security-and-analysis-settings-for-your-repository) |
| Dependabot alerts | **Enable** | [docs](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/configure-dependabot-alerts) |
| Dependabot security updates | **Enable** | [docs](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/configure-security-updates) |
| Dependabot version updates | Under "Dependabot", **Enable** opens a basic `.github/dependabot.yml`; or commit that file directly | [docs](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/configure-version-updates) |

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule: { interval: weekly }
  - package-ecosystem: github-actions
    directory: /
    schedule: { interval: weekly }
```

CodeQL default setup needs GitHub Actions enabled and a public repo (or paid Code Security) (**measured, docs**). These switches need a repo admin; I did not check their current state.

## Uncertain

- Nothing was run on GitHub Actions, including the workflow and browser install.
- Local eviction is a simulation. Production timing, deploys and host moves can differ.
- `evictDurableObject` was tested on wrangler 4.147.0 only, not 4.177.0.
- GitHub's setting labels come from the docs, not from a look at this repo's settings page.
