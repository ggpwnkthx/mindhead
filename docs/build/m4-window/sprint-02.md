# M4-S2 Window shell and client state

Milestone: M4 window
Sprint: M4-S2
Depends on: M4-S1
Requirements: CMP 17, 20, 40, 43; TST 20-21, 38, 43; CLS 1-15, 36-53, 56; NAV 1-6; API 4
Specifications: docs/specs/controller/components.md, docs/specs/interfaces/server-interface.md, docs/specs/quality/testing.md, docs/specs/window/client-state.md, docs/specs/window/navigation.md
Tasks: 12
New dependencies: react, react-dom (window library, conventions.md section 2), @types/react, @types/react-dom (their types), happy-dom, @happy-dom/global-registrator (page model for unit tests), @testing-library/react, @testing-library/dom (drive components in unit tests), puppeteer-core (browser tests)

## Goal

A person opens a sign-in link and sees the hosts and workspaces of the controller in a browser, with a word, a shape and a color for each state.
The window follows each change, shows when its data is old, and comes back by itself after a loss of the connection.
Browser tests run in a real browser.

## Prerequisites

```sh
bun run check
bun run trace M4-S1
ls /usr/bin/chromium /usr/bin/chromium-browser /usr/bin/google-chrome 2>/dev/null | head -1
```

Expected: exit code 0; `0 requirements without a test`; the path of a Chromium browser, or the variable `MINDHEAD_E2E_BROWSER` names one.

## Deliveries

- D1: The product build contains the window, and the server serves it (M4-S2-T01).
- D2: `bun run test:browser` runs tests in a real browser and skips or fails by TST-20, TST-21, TST-38 and TST-43 (M4-S2-T02).
- D3: A sign-in link with a code gives the window its token, and the token is not in the local storage (M4-S2-T03, M4-S2-T05).
- D4: The client store applies the full state and each change, and connects again after a loss (M4-S2-T04, M4-S2-T05, M4-S2-T06, M4-S2-T07).
- D5: The window shows the states of workspaces and hosts, with `not known` shown as such (M4-S2-T08, M4-S2-T09).
- D6: A failed action shows its error on the screen where the person started it (M4-S2-T10).
- D7: The state traffic for the reference workload is below its limit (M4-S2-T11).

## Tasks

### M4-S2-T01 Build the window and serve it

- Size: medium
- Depends on: none
- Implements: none
- Read: docs/build/conventions.md section 2 rows "Window", "Window styles" and "Window state", and section 3
- Files: create `src/window/main.tsx`; create `src/window/window.css`; create `src/server/window-files.ts`; change `scripts/build.ts`; change `src/server/server.ts`; change `package.json`; change `bun.lock`; create `src/server/window-files.test.ts`

**Goal.** `dist/mindhead` contains the window, and `GET /` gives a page that React draws. This is the thin slice.

**Steps**
1. Run `bun add --exact react react-dom` and `bun add --exact --dev @types/react @types/react-dom happy-dom @happy-dom/global-registrator @testing-library/react @testing-library/dom puppeteer-core`.
2. `scripts/build.ts` writes `dist/window/index.html` from a constant `PAGE`: `<html lang="en">`, the title `Mindhead`, `<div id="root"></div>`, `<link rel="stylesheet" href="/window.css">` and `<script type="module" src="/window.js"></script>`. `main.tsx` draws `<h1>Mindhead</h1>` into `#root` with `createRoot`.
3. In `scripts/build.ts`, first run `bun build src/window/main.tsx --outfile dist/window/window.js --target browser --minify`. Write the bundled CSS to `dist/window/window.css` and write `index.html`.
4. Then copy each file of `dist/window/` to `dist/window-assets/<name>.asset`, and add these files and `--asset-naming=[name].[ext]` to the command `bun build --compile` of the program file. The ending `.asset` makes the compiler embed the file as data.
5. In `window-files.ts`, export `readWindowFile(name: string): Promise<Found<{ body: Blob; type: string }>>`. It looks for `<name>.asset` in `Bun.embeddedFiles`, and if that list is empty, in `dist/window/`. Permitted names are `index.html`, `window.js` and `window.css`. Each other name is absent.
6. In the server, answer `GET /` and the two file paths without a token, with the correct `Content-Type`, `Cache-Control: no-cache` and `Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self'; frame-src http://*.localhost:*; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the three window files have their types` | `src/server/window-files.test.ts` | After `bun scripts/build.ts` in `beforeAll`, `GET /` gives `text/html`, `/window.js` `text/javascript` and `/window.css` `text/css`, with status 200 and no token. |
| `the policy header is on the page` | same | `GET /` has the `Content-Security-Policy` of step 6. |
| `a different path is not a file` | same | `GET /main.tsx`, `/../package.json` and `/window.js.asset` give `404`. |
| `the program file contains the window` | same | Copy `dist/mindhead` to an empty directory, run `mindhead serve` there with a free port, and read `GET /window.js`. It is equal to `dist/window/window.js`. |

**Acceptance**

```sh
bun test src/server/window-files.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/server/` imports nothing from `src/window/`.
- [ ] `dist/window-assets/` is not in `git status --short`.

**Common mistakes.** Do not add a file name of the request to a path. Compare it with the three names.

### M4-S2-T02 Run tests in a real browser

- Size: medium
- Depends on: M4-S2-T01
- Implements: TST-20, TST-21, TST-38, TST-43
- Read: docs/build/conventions.md section 6.6; docs/specs/quality/testing.md section 4 "Browser tests"
- Files: create `src/testing/browser.ts`; create `src/testing/browser-target.ts`; create `src/testing/browser-target.test.ts`; create `tests/browser/window.test.ts`

**Goal.** A browser test opens the real window on a real server, and a machine without a browser gives a message and never a false pass.

**Steps**
1. In `browser-target.ts`, export `findBrowser(env, exists: (path: string) => boolean): Outcome<{ program: string } | { address: string }, "no_browser">`. `MINDHEAD_E2E_BROWSER` has priority: a value that starts with `http://` or `ws://` is the address of a browser, each other value a program. Without it, look in `PATH` for `chromium`, `chromium-browser` and `google-chrome`.
2. If the variable names a program that does not exist, return `failure` and do not look for a different one.
3. Export `browserDecision(found, required: boolean): "run" | "skip" | "fail"`: without a browser, `fail` if `MINDHEAD_E2E_REQUIRE_BROWSER` is `1`, else `skip`.
4. In `browser.ts`, export `describeBrowser(subject: string, run: (b: BrowserTarget) => void)`. For `skip`, it prints `SKIP browser tests: no Chromium browser found. Set MINDHEAD_E2E_BROWSER.` and registers skipped tests. For `fail`, it registers one test that fails with the same words.
5. `BrowserTarget.open(options?: { width?: number; height?: number; touch?: boolean; theme?: "dark" | "light"; language?: string; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>` starts `startTestServer({ clock: "system", parts })` of `src/testing/test-server.ts` and one headless page with a new profile. `close` ends the two and removes the profile.
6. `BrowserTarget.screenshotHash(page)` gives a hash of the visible pixels for a comparison. Start a program with `--no-sandbox` only if the user identifier is 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-43: the variable names the browser` | `src/testing/browser-target.test.ts` | With the variable, a program and an address come back as they are, also if `chromium` exists. A program that does not exist gives `failure`. |
| `TST-20: without a browser the tests skip` | same | No program exists: the decision is `skip`. A child `bun test tests/browser/window.test.ts` with an empty `PATH` for browsers exits with 0 and prints `SKIP browser tests`. |
| `TST-21: without a browser and with the variable the tests fail` | same | The same child with `MINDHEAD_E2E_REQUIRE_BROWSER=1` does not exit with 0. |
| `TST-38: no unit test reads a layout` | same | No file `src/window/**/*.test.tsx` contains `getBoundingClientRect`, `offsetHeight`, `offsetWidth`, `scrollHeight`, `getComputedStyle` or `contentWindow`. |
| `TST-38 TST-43: the window draws in a real browser` | `tests/browser/window.test.ts` | `open()` shows the heading `Mindhead` with a height above 0, and `navigator.userAgent` contains `Chrome`. |

**Acceptance**

```sh
bun test src/testing/browser-target.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/window.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `tests/browser/window.test.ts` uses `describeBrowser` and contains no skip of its own.
- [ ] After the run, no browser process of the test stays.

### M4-S2-T03 Sign in with a code

- Size: medium
- Depends on: M4-S2-T02
- Implements: NAV-1, NAV-2, NAV-3, NAV-4, NAV-5
- Read: docs/specs/window/navigation.md section 4.2; docs/specs/interfaces/server-interface.md section 4 "Credentials"
- Files: create `src/window/client-state/environment.ts`; create `src/window/navigation/sign-in.tsx`; create `src/testing/page.tsx`; change `src/window/main.tsx`; create `src/window/navigation/sign-in.test.tsx`; create `tests/browser/sign-in.test.ts`

**Goal.** A sign-in link opens the window, and a failed sign-in tells the person the cause and keeps the typed text.

**Steps**
1. In `environment.ts`, export `interface WindowEnvironment` with `fetch`, `openSocket(url: string, protocols: string[]): WebSocket`, `clock: Clock`, `ids: IdSource`, `session: Storage`, `local: Storage`, `location`, `history` and `document`, and `browserEnvironment(): WindowEnvironment`. No other window file reads these globals.
2. In the same file, export `takeCode(env): string | null`. It reads `#code=<code>` and calls `history.replaceState` with an address without the code. `main.tsx` calls it before all other work.
3. Export `signIn(env, code: string): Promise<Outcome<true, "code_refused" | "refused">>`. It sends `POST /login` with the code. On success it writes the token to the session storage with the key `mindhead.token`, and nowhere else. A connection error or no answer in 10 seconds gives `unknown`.
4. In `sign-in.tsx`, export `SignInScreen` with one field "Sign-in code or link", a button "Sign in", and the text: "Run `mindhead` in a terminal. It opens a new sign-in link." The field accepts a full link and takes the code after `#code=`.
5. For `failure`, show "Mindhead refused this code." and the `cause` of the error: used before, or older than 10 minutes. For `unknown`, show "Mindhead does not answer." and the next step to start `mindhead`. Keep the text of the field in both cases.
6. In `src/testing/page.tsx`, export `renderInPage(element, options?)` with `happy-dom` and `@testing-library/react`, registered in `beforeAll` and removed in `afterAll`, and `testEnvironment(overrides)` with a `TestClock`, a `SequenceIdSource` and storages in memory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-1: the sign-in screen names the command` | `src/window/navigation/sign-in.test.tsx` | Without a token, the screen shows the command `mindhead`, and no navigation is there. |
| `NAV-2: a refused code shows the refusal and its cause` | same | The server answers `code-not-valid`. The screen shows "refused" and the cause. |
| `NAV-3: no answer has different words` | same | `fetch` fails. The screen shows "does not answer" and not "refused". |
| `NAV-4: a failed sign-in keeps the text` | same | After each of the two failures, the field has the typed text. |
| `NAV-5: the code is not in the address or the history` | `tests/browser/sign-in.test.ts` | Open a sign-in link and delay the answer. `location.href` and the history entries of the page have no code. After the answer, only `POST /login` contained it. |
| `NAV-2: a code used two times is refused in the browser` | same | The second page with the same link shows the refusal. |

**Acceptance**

```sh
bun test src/window/navigation/sign-in.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/sign-in.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The token is only in the session storage: no variable of a URL, no cookie, no local storage.
- [ ] The sign-in screen is a screen of its own without a navigation.

**Common mistakes.** Do not remove the code after the exchange. Remove it before the request.

### M4-S2-T04 Keep the state in the client store

- Size: medium
- Depends on: M4-S2-T03
- Implements: CLS-4, CLS-5, CLS-6, CMP-20
- Read: docs/specs/window/client-state.md section 4 "Full state, update and revision"
- Files: create `src/window/client-state/client-store.ts`; create `src/window/client-state/state-connection.ts`; create `src/testing/stand-in-server.ts`; change `src/window/main.tsx`; create `src/window/client-state/client-store.test.ts`; create `src/window/client-state/state-connection.test.ts`

**Goal.** The window gets the full state and each update, and a component always sees one complete revision.

**Steps**
1. In `client-store.ts`, export `class ClientStore` with `state: { objects: StateObjects; revision: string | null; connection: ConnectionStatus }`, `subscribe(run: () => void): () => void` and `apply(m: ServerMessage): Accepted`. It uses `StateCopy` of `src/shared/api/state-copy.ts`. It makes one new `state` object for each accepted message, after all changes of the message.
2. An object that a message does not name keeps its identity in memory, so that React can compare with `===`.
3. Export the hooks `useObjects(kind)`, `useObject(kind, id)` and `useConnection()` with `useSyncExternalStore`.
4. In `state-connection.ts`, export `class StateConnection` with `constructor(env: WindowEnvironment, store: ClientStore)`, `start()` and `stop()`. It selects a version with `POST /api/hello`, opens `/ws/events?version=<n>&client=<id>` with the protocols `mindhead` and the token, and sends `store.follow()` first.
5. `accept` of an update that ends at or before the present revision gives `old` and changes nothing. An update with a gap or an overlap gives `gap`. The connection then closes this socket and starts recovery with a new one.
6. In `stand-in-server.ts`, export `class StandInServer` with an `environment: WindowEnvironment`, `sendFull(objects)`, `sendChange(changes, from?)`, `sendRaw(message)`, `answer(method, result | error)`, `holdAnswers()`, `releaseAnswers()`, `closeSockets()`, `refuseToken()`, `requests` and `sockets`. The window unit tests of all later sprints use it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-4: an accepted update again changes nothing` | `src/window/client-state/client-store.test.ts` | Apply an update two times. The second gives `old`, and `state` is the same object. |
| `CLS-5: a skipped or overlapping update starts recovery` | same | An update from a later revision, and one that starts before and ends after the present one, each give `gap`. The objects stay, and one new connection starts. |
| `CLS-6: a listener sees two related changes together` | same | An update changes a project and its workspace. Each call of the listener sees the two old or the two new values. |
| `CMP-20: the window starts each connection` | `src/window/client-state/state-connection.test.ts` | The recorded requests of the stand-in are one `hello` and one socket, all from the window. |

**Acceptance**

```sh
bun test src/window/client-state/client-store.test.ts src/window/client-state/state-connection.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `ClientStore` holds state from the server. No component keeps a copy.
- [ ] `StandInServer` checks each message that it sends with the schema of `src/shared/api/state.ts`.

**Out of scope.** Retries and silent connections (M4-S2-T05, M4-S2-T06).

### M4-S2-T05 Connect again after a loss

- Size: medium
- Depends on: M4-S2-T04
- Implements: CLS-8, CLS-9, CLS-10, CLS-11, NAV-6
- Read: docs/specs/window/client-state.md section 4 "Continuity and recovery"
- Files: create `src/window/client-state/retry.ts`; change `src/window/client-state/state-connection.ts`; change `src/window/navigation/sign-in.tsx`; change `src/window/main.tsx`; create `src/window/client-state/reconnect.test.tsx`

**Goal.** The window has at most one state connection, retries at fixed intervals, and stops when its token is refused.

**Steps**
1. In `retry.ts`, export `RETRY_INTERVALS_MS = [1000, 2000, 4000, 8000] // CLS-10`, `RETRY_LAST_MS = 10000 // CLS-10` and `retryInterval(failures: number): number`. The terminal connection of M4-S5 uses the same function.
2. Give each connection try a number (`generation`). Each handler of a socket, a `fetch` and a timer compares its number with the present one and returns if it is different (CLS-9).
3. `start()` during a connection that is open or in progress does nothing (CLS-8).
4. A failure is: the socket closes, `hello` gives no answer in 10 seconds, or the socket is not open in 10 seconds. The next try starts after `retryInterval`. The count goes back to 0 when the recovery point is reached.
5. A `401` answer of `hello`, or a socket that closes before it opens and whose next `hello` gives `401`, is a refusal. Remove the token, stop the retries, set the connection status to `refused` and show `SignInScreen`.
6. Before the sign-in screen appears, keep `location.hash` in memory. After a successful sign-in, set this address and call `start()` (NAV-6). An address with a code is never kept.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-8 CLS-40: two starts give one connection` | `src/window/client-state/reconnect.test.tsx` | Call `start` two times. The stand-in has one socket. |
| `CLS-9 CLS-40: a late result of an old connection has no effect` | same | Hold the `hello` answer, let the try fail, let a new one open, then release the old answer. The state is unchanged and no extra try starts. |
| `CLS-10: the intervals are 1, 2, 4, 8, 10 and 10 seconds` | same | Make each try fail with the test clock. The times between the tries are these values. Then answer, and look for the full state. |
| `CLS-10 CLS-40: a gap starts a new connection before the recovery completes` | same | A gap and then a loss before the recovery point give exactly one new try at a time. |
| `CLS-11 CLS-40: a refusal shows the sign-in screen and stops the retries` | same | `refuseToken()`. The screen appears. After `advance(60000)` there is no new request. A correct sign-in opens one connection. |
| `NAV-6: after a new sign-in the earlier address is open` | same | With the address `#/agents/a1/changes`, refuse the token and sign in. The address is the same. |

**Acceptance**

```sh
bun test src/window/client-state/reconnect.test.tsx
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One place decides that a socket is obsolete.
- [ ] The word `refused` occurs only for an answer of the server, not for a lost connection.

**Common mistakes.** A browser gives no HTTP status for a refused WebSocket. Ask `POST /api/hello` to learn the cause.

### M4-S2-T06 Mark data that can be old

- Size: medium
- Depends on: M4-S2-T05
- Implements: CLS-12, CLS-13, CLS-14, CLS-15
- Read: docs/specs/window/client-state.md section 4 "Continuity and recovery" and "Stale mark"
- Files: create `src/window/client-state/stale-mark.tsx`; change `src/window/client-state/state-connection.ts`; change `src/window/client-state/client-store.ts`; change `src/window/main.tsx`; create `src/window/client-state/stale-mark.test.tsx`

**Goal.** The window tells the person when it has no data yet and when its data can be old, and it finds a silent connection in 15 seconds.

**Steps**
1. `ConnectionStatus` in `client-store.ts` is `"connecting" | "current" | "recovering" | "lost" | "refused"`, with `since: number` and `cause?: string`.
2. Until the first full state, the window shows one screen with "Connecting to Mindhead", and after a failure the cause and the time of the next try. It shows no empty list.
3. The status becomes `lost` when the socket closes, and `recovering` when a new one opens or a gap is found. It becomes `current` only when `StateCopy.revision` is the revision of the message with `recovery: true`.
4. In `stale-mark.tsx`, export `StaleMark`. For each status other than `current`, and after a first full state, it shows "No contact with Mindhead. This data is old." at the top of the window. The last complete state stays on screen.
5. Export `SILENT_LIMIT_MS = 14000 // CLS-15: below 15 seconds` in `state-connection.ts`. Start this timer again at each message. When it ends, close the socket and start a new try at once.
6. If a message `revision` names a revision that the store does not have, and no update to it arrives in 2 seconds, treat it as a gap.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-12: the connection status is there before the first state` | `src/window/client-state/stale-mark.test.tsx` | Hold the full state. The screen shows "Connecting to Mindhead" and no list. |
| `CLS-13: a loss keeps the last state with the mark` | same | After a full state, close the socket. The project name and the mark are both there. The same for a gap. |
| `CLS-14 CLS-40: the mark stays until the recovery point` | same | Open a new socket and hold the updates. The mark stays. Send updates up to the recovery point. The mark goes away. |
| `CLS-15 CLS-40: a silent connection shows the mark in 15 seconds` | same | Send nothing with an open socket. At `advance(15000)` the mark is there. |
| `CLS-15: a lost last update is found` | same | Send a `revision` that is newer than the state and no update. The mark is there in 15 seconds. |
| `CLS-15: a healthy idle connection stays current` | same | Send the present revision each 5 seconds for 60 seconds. The mark never appears. |

**Acceptance**

```sh
bun test src/window/client-state/stale-mark.test.tsx
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One component shows the mark for all pages. No page has its own.
- [ ] `current` is set in exactly one line of code.

**Common mistakes.** Do not set `current` when the socket opens.

### M4-S2-T07 Send the revision and limit the history

- Size: medium
- Depends on: M4-S2-T04
- Implements: CLS-1, CLS-2, CLS-3, CLS-7, CLS-48, CLS-49
- Read: docs/specs/window/client-state.md section 4 "Continuity and recovery"
- Files: change `src/server/state-feed.ts`; change `src/server/server.ts`; create `src/server/state-history.test.ts`

**Goal.** Each state connection gets a sign of life, and a short loss costs only the missed updates.

**Steps**
1. In `state-feed.ts`, export `REVISION_INTERVAL_MS = 5000 // CLS-48`, `HISTORY_KEEP_MS = 300000 // CLS-49` and `HISTORY_LIMIT_BYTES = 8388608 // CLS-49`.
2. Each state connection sends `{type:"revision",revision}` with the present revision when `REVISION_INTERVAL_MS` passed since its last message `revision`. Use `clock.after`, and cancel the timer when the connection closes.
3. Keep the time and the size of the JSON text of each update in the history. Remove the oldest updates that are older than `HISTORY_KEEP_MS` or that make the total larger than `HISTORY_LIMIT_BYTES`.
4. `since(revision)` gives the full state if an update after `revision` is not in the history any more. An update exactly 5 minutes old is still there.
5. Send the first `revision` with `recovery: true` as before. A periodic message has no `recovery`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-1: a window without a revision gets a full state` | `src/server/state-history.test.ts` | With the real server, the first `follow` has `null` and the answer has all objects. |
| `CLS-2 CLS-3: updates have only the differences and join` | same | Add, change and remove a record. Each update has one change, and starts at the end revision of the one before. |
| `CLS-48: two idle connections get the revision each 5 seconds` | same | Advance the clock by 60 seconds in steps of 1 second without a change. Each connection got 12 messages, the largest interval is 5 seconds, and each has the present revision. |
| `CLS-49: after 4 minutes a client gets updates` | same | Disconnect, make 3 changes, advance 4 minutes, connect. The client gets 3 updates and no `objects`. |
| `CLS-49 CLS-7: after 6 minutes a client gets a full state` | same | The same with 6 minutes gives `objects`. |
| `CLS-49 CLS-7: more than 8 MiB of updates give a full state` | same | Changes with more than 8388608 bytes in 1 minute give `objects` for the old revision, and updates for the newest one. |

**Acceptance**

```sh
bun test src/server/state-history.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The history has a limit in time and in bytes, and a test shows each one.
- [ ] A closed connection leaves no timer.

### M4-S2-T08 Define the signs of all states

- Size: medium
- Depends on: M4-S2-T06
- Implements: CLS-42, CLS-43, CLS-45, CLS-46, CLS-47, CLS-50
- Read: docs/specs/window/client-state.md section 4 "Signs for states" with tables 1 and 2
- Files: create `src/window/client-state/signs.ts`; create `src/window/client-state/sign.tsx`; change `src/window/client-state/stale-mark.tsx`; change `src/window/window.css`; create `src/window/client-state/signs.test.tsx`; create `tests/browser/signs.test.ts`

**Goal.** Each state has one sign with a word, a shape and a color, and all pages use the same component.

**Steps**
1. In `signs.ts`, export `type Sign = { word: string; shape: Shape; color: "blue" | "green" | "amber" | "red" | "gray" }`, `WORKSPACE_SIGNS`, `HOST_SIGNS` and `AGENT_SIGNS`. The entries are the rows of tables 1 and 2, with the words exactly as the tables give them.
2. Export `workspaceSign(shown: string): Sign`, `hostSign(state: string): Sign` and `agentSign(agent, unseenResult: boolean): Sign`. A `waiting` agent has the sign "Needs you", or "Waits for an agent" if the status tells that a different agent must answer. A value that is not in the table gives the sign "Not known".
3. Export `CONTAINERS_NOT_KNOWN: Sign` for an `online` host with `containersKnown: false` (CLS-47), and `STALE_TEXT = "No contact with Mindhead. This data is old."`. `StaleMark` uses this text.
4. In `sign.tsx`, export `SignView({ sign, cause? })`. It shows an inline SVG with the shape, `aria-hidden="true"`, and the word as text. With a cause, it shows the word and then the cause.
5. In `window.css`, define the custom properties `--sign-blue`, `--sign-green`, `--sign-amber`, `--sign-red` and `--sign-gray` for the dark theme and, below `@media (prefers-color-scheme: light)`, for the light theme. The contrast to the background is at least 3:1 for the shape and 4.5:1 for the word.
6. The SVG uses `currentColor` for its lines and fills. In `@media (forced-colors: active)`, set `forced-color-adjust: auto`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-50: the signs are those of tables 1 and 2` | `src/window/client-state/signs.test.tsx` | Read the two tables of `docs/specs/window/client-state.md`. Each row has a sign with the same word and color, and no two different shape names of the tables share a shape. |
| `CLS-42: each workspace state has its own word` | same | The seven words of the workspace states are different. |
| `CLS-43: no agent word is the word of a different workspace state` | same | No word of `AGENT_SIGNS` is a word of `creating`, `stopping`, `stopped`, `error`, `removing` or `unreachable`. |
| `CLS-45 CLS-46 CLS-47: the other words are different` | same | The stale text, the word of `unreachable`, the three host words and "Containers not known" are all different. |
| `CLS-50: an unknown value shows not known` | same | `workspaceSign("zz")` and `agentSign({ state: "zz" })` give "Not known" and "Agent state not known". |
| `CLS-50: the signs differ without color` | `tests/browser/signs.test.ts` | Draw all signs in the two themes, in grayscale and with forced colors. The shape is visible (more than 20 pixels differ from the background). Two signs of one table with the same picture have different words. |

**Acceptance**

```sh
bun test src/window/client-state/signs.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/signs.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other file of `src/window/` contains a word of tables 1 and 2 as a literal.
- [ ] The color is never the only difference between two signs.

**Common mistakes.** `idle` has the word "Ready", and also a `running` workspace without an agent state has it. The table wants this.

### M4-S2-T09 Show hosts and workspaces with their states

- Size: medium
- Depends on: M4-S2-T08, M4-S2-T06
- Implements: CLS-41, CLS-44, CLS-51, CLS-52, CLS-53
- Read: docs/specs/window/client-state.md section 4 "Signs for states", the paragraphs after table 2
- Files: create `src/window/client-state/workspace-state.tsx`; create `src/window/client-state/first-page.tsx`; change `src/window/main.tsx`; create `src/window/client-state/workspace-state.test.tsx`

**Goal.** The first page lists each host and each workspace with its present state, and never shows an old agent state as current.

**Steps**
1. In `workspace-state.tsx`, export `workspaceSigns(workspace: Workspace, unseenResult: boolean): { sign: Sign; cause?: string }[]`. `Workspace` is the type of `src/shared/api/types.ts`. Each page that names a workspace uses its component `WorkspaceState({ workspace })`.
2. For `controlled: false` (an adopted workspace), give the sign "Adopted" and one text for its containers: "Containers run", "Containers stopped" or "Containers not known". Give no agent state and no `unreachable`.
3. For a `shown` state other than `running`, give only the sign of this state. Thus an `unreachable` workspace shows no agent state.
4. For `running` with an agent state, give the agent sign, and show the status source and the age of the status as text adjacent to it.
5. For `running` with `route: "fail"`, add the sign "No network" with its cause as a second sign. For `route: "not known"`, add "Not known" with the text "network".
6. In `first-page.tsx`, export `FirstPage`: a list of the hosts with `HostState`, and below each host its workspaces with name, project and `WorkspaceState`. M4-S3 makes this list a part of its Overview.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-41 CLS-42: each shown state has its words in the list` | `src/window/client-state/workspace-state.test.tsx` | Send a workspace in each of the seven shown states. The list shows the word of each one. |
| `CLS-43: a running workspace shows the words of its agent` | same | Send each agent state. The text has the agent word and no word of a different workspace state. |
| `CLS-44: an unreachable workspace shows no agent state` | same | A workspace with the agent state `working` becomes `unreachable`. "Working" is gone, "Cannot be reached" is there. |
| `CLS-51: a network fault is adjacent to the agent state` | same | With `route: "fail"`, "Working" and "No network" are there. With `route: "ok"`, only "Working" stays. |
| `CLS-52 CLS-53: an adopted workspace shows its containers and no agent` | same | With `controlled: false`, the text is "Adopted" and "Containers run", then "Containers stopped". No agent word is there. |
| `CLS-46 CLS-47: a host shows its state and an unknown container list` | same | The three host states have their words. An `online` host with `containersKnown: false` shows "Online" and "Containers not known". |

**Acceptance**

```sh
bun test src/window/client-state/workspace-state.test.tsx
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `WorkspaceState` is the only component that selects the signs of a workspace.
- [ ] The first page has no empty list before the first full state.

### M4-S2-T10 Send actions and show their errors

- Size: medium
- Depends on: M4-S2-T06
- Implements: CLS-36, CLS-56
- Read: docs/specs/interfaces/server-interface.md section 4 "Calls, results and errors", tables 27 and 28
- Files: create `src/window/client-state/calls.ts`; create `src/window/client-state/use-action.tsx`; change `src/window/client-state/first-page.tsx`; create `src/window/client-state/calls.test.tsx`; create `tests/browser/language.test.ts`

**Goal.** Each action of a person is one call with one operation identifier, and its error stays on the screen where the person started it.

**Steps**
1. In `calls.ts`, export `class ServerCalls` with `constructor(env: WindowEnvironment)` and `call<N extends MethodName>(name: N, params: ParamsOf<N>, operationId?: string): Promise<CallResult<ResultOf<N>>>`. The types come from `src/shared/api/catalog.ts`.
2. It sends the headers `Authorization`, `Mindhead-Version`, `Mindhead-Client` and, for each class except `read`, `Mindhead-Operation`. `CallResult<T>` is `Outcome<T, ErrorCode>` whose members `failure` and `unknown` also have `error?: ApiError`.
3. No answer in 30 seconds, a broken connection or an answer that the schema refuses gives `unknown`. An error with `outcome: "not known"` gives `unknown`.
4. In `use-action.tsx`, export `useAction(name): { run(params), state }`. `state` is `idle`, `busy`, `done`, `failed` with the error, or `not-known`. It uses `ChangeCall` of `src/shared/api/change-call.ts`, so that "Try again" after `not-known` sends the same identifier.
5. Export `ActionResult({ state, onRetry })`. It shows `what`, `cause` and `next` in this sequence, then `external` as a quote, then the request identifier. For `not-known` it shows "Mindhead did not answer. It is not known if this occurred." and "Try again".
6. On the first page, add "Stop" and "Start" to each workspace with `workspace.stop` and `workspace.start` and an `ActionResult` in the row.
7. Write all texts of the window in English in the code. Format times and numbers with the locale `en`, never with the locale of the browser.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-36: a refused action shows its error in the row` | `src/window/client-state/calls.test.tsx` | `workspace.stop` answers `host-no-answer`. The row of this workspace shows the three parts. The other rows do not. |
| `CLS-36: an action without an answer is not known` | same | Drop the answer. The row shows "not known", and no success. "Try again" sends the same operation identifier. |
| `CLS-36: a sign-in error is on the sign-in screen` | same | The error of `POST /login` is inside the sign-in screen. |
| `CLS-56: the texts are English in a browser with a different language` | `tests/browser/language.test.ts` | Open the window with the language `de`. The sign-in screen, the first page and an error have the same texts as with `en`, and `document.documentElement.lang` is `en`. |

**Acceptance**

```sh
bun test src/window/client-state/calls.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/language.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An error stays until the person starts the action again or closes it. No timer removes it.
- [ ] `calls.ts` is the only file of the window that sends a call.

**Common mistakes.** Do not show the state of the object as changed before the state says so.

### M4-S2-T11 Measure the state traffic and the display time

- Size: medium
- Depends on: M4-S2-T07, M4-S2-T09
- Implements: CLS-38, CLS-39
- Read: docs/specs/window/client-state.md section 4 "The limits"; docs/specs/quality/performance.md section 4.1, table 1
- Files: create `src/testing/reference-state.ts`; change `src/server/state-feed.ts`; create `src/server/state-traffic.test.ts`; create `tests/browser/display-time.test.ts`

**Goal.** Tests with the size of the reference workload show that the updates are small and that the window shows them in time.

**Steps**
1. In `reference-state.ts`, export `referenceObjects(): StateObjects` with 60 workspaces, 240 tasks, 4 hosts and 10 projects, and `referenceChanges(second: number): StateChange[]` with 25 changes of one record for one second: 15 agent states, 5 terminals or change summaries, 5 tasks. The contents are fixed for each second.
2. Export `TRAFFIC_LIMIT_BYTES = 102400 // CLS-38`, `DISPLAY_LIMIT_MS = 250 // CLS-39` and `INPUT_LIMIT_MS = 100 // CLS-39` in the same file.
3. If the traffic is above the limit, make the updates smaller in `StateFeed`: join all changes of 100 ms into one update, and send one change for one object. Do not remove a field.
4. In the browser test, give the server a stand-in `StateSource` with the reference objects through `parts`. Run 10 seconds of changes. For each change, write the time of the server into the name of the record, and read the time at which the text appears with a `MutationObserver`.
5. Measure the input with a click on a control of the first page and the next drawn frame that shows its effect.
6. The test permits the limits of CLS-39 for 95 of 100 values.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-38: no second has more than 100 KiB for one window` | `src/server/state-traffic.test.ts` | 60 seconds of `referenceChanges` with the test clock and two connections. The bytes of the messages of each connection in each second are below 102400. |
| `CLS-39: a change is on the screen in 250 ms` | `tests/browser/display-time.test.ts` | 95 of 100 changes need less than 250 ms from the server to the screen. |
| `CLS-39: a click has its effect in 100 ms during the changes` | same | 95 of 100 clicks need less than 100 ms. |

**Acceptance**

```sh
bun test src/server/state-traffic.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/display-time.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The reference data is in one file that M6-S6 can use again.
- [ ] No limit is larger than in the specification.

**Out of scope.** The input during a terminal burst (M4-S5) and the full workload on the reference machine (M6-S6).

### M4-S2-T12 Demonstrate the window

- Size: small
- Depends on: M4-S2-T10, M4-S2-T11
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m4-s2.ts`; create `tests/browser/session.test.ts`

**Goal.** One script shows the window from the sign-in to the recovery, and a person can open the same window.

**Steps**
1. The browser test signs in, reloads the page, opens a second tab, and reads all storages.
2. The demonstration builds the product, starts `dist/mindhead serve` on a temporary `MINDHEAD_HOME` and adds a project from a local repository.
3. Step 1: open the sign-in link in a headless browser of `src/testing/browser-target.ts` and print the texts of the first page. Step 2: rename the project with `mindhead project set` and print the new text in the page. Step 3: end the server with `SIGKILL`, wait for the stale mark and print it. Step 4: start the server again on the same port and print that the mark is gone. Step 5: print the names of the keys in the local storage and the session storage.
4. With the argument `--keep`, the script prints a sign-in link and waits for Enter, so that a person can look at the window.
5. Print `STEP <n> OK: <text>` for each step and `M4-S2 DEMO PASSED` as the last line.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-43 CLS-13: the session stays in its tab only` | `tests/browser/session.test.ts` | After the reload, the window is signed in. A second tab shows the sign-in screen. The local storage and the cookies do not contain the token. |
| `CLS-10 CLS-14: the window recovers after a server restart` | same | Stop the server and start it on the same port with the same home. The mark appears and goes away, and the list is current. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/session.test.ts
bun scripts/dev/demo-m4-s2.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and the last line `M4-S2 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The demonstration uses the program file `dist/mindhead`, not the source.
- [ ] No process and no directory of the demonstration stays.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| CLS-37 | The window meets the requirements of Client state in demo mode through the same client path. | M6-S8b |
| CLS-40 | The unit tests for the five cases of the terminal connection. | M4-S5 |
| CLS-39 | The input stays below 100 ms during a terminal burst. | M4-S5 |
| CLS-38 | The traffic of the reference workload with real supervisors, on the reference machine. | M6-S6 |

## Not by test

None.

## Sprint check

```sh
bun run check
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run trace M4-S2
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s2.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 3 shows "No contact with Mindhead. This data is old." Step 5 shows `mindhead.token` only in the session storage. The last line is `M4-S2 DEMO PASSED`.
