# M4-S2 Window shell and client state

Milestone: M4 window
Sprint: M4-S2
Depends on: M4-S1
Requirements: CMP 17, 20, 40, 43; TST 20-21, 38, 43; CLS 1-15, 36-53, 56; NAV 1-6; API 4
Specifications: docs/specs/controller/components.md, docs/specs/interfaces/server-interface.md, docs/specs/quality/testing.md, docs/specs/window/client-state.md, docs/specs/window/navigation.md
Tasks: 15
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

- D1: The product build contains the window, and the server serves it (M4-S2-T01, M4-S2-T01b).
- D2: `bun run test:browser` runs tests in a real browser and skips or fails by TST-20, TST-21, TST-38 and TST-43 (M4-S2-T02).
- D3: A sign-in link with a code gives the window its token, and the token is not in the local storage (M4-S2-T03, M4-S2-T05, M4-S2-T11b).
- D4: The client store applies the full state and each change, and connects again after a loss (M4-S2-T04, M4-S2-T05, M4-S2-T06, M4-S2-T07).
- D5: The window shows the states of workspaces and hosts, with `not known` shown as such (M4-S2-T08, M4-S2-T09).
- D6: A failed action shows its error on the screen where the person started it (M4-S2-T10, M4-S2-T10b).
- D7: The state traffic for the reference workload is below its limit (M4-S2-T11).
- D8: One script shows the sign-in, the updates and the recovery (M4-S2-T12).

## Tasks

### M4-S2-T01 Build the window and serve it

- Size: medium
- Depends on: none
- Implements: none
- Read: docs/build/conventions.md section 2 rows "Window", "Window styles" and "Window state", and section 3
- Files: change `package.json`; change `bun.lock`; create `src/window/main.tsx`; create `src/window/window.css`; create `scripts/build-window.ts`; create `scripts/build-window.test.ts`
- Gives:
  - `buildWindow` in `scripts/build-window.ts`: `buildWindow(directory: string): Promise<Outcome<{ files: string[] }, "build_failed">>`
- Uses: none

**Goal.** One command builds the window: a page, a program and a style file. The server gives them in T01b.

**Steps**
1. Run `bun add --exact react react-dom` and `bun add --exact --dev @types/react @types/react-dom happy-dom @happy-dom/global-registrator @testing-library/react @testing-library/dom puppeteer-core`.
2. In `build-window.ts`, export `buildWindow`. It bundles `src/window/main.tsx` with `Bun.build` (target `browser`, `minify: true`) to `window.js`, copies `src/window/window.css` to `window.css`, and writes `index.html` from the constant `PAGE`, all in `directory`. If the program starts this file, it calls the function with `dist/window` and exits with 1 for a failure.
3. `PAGE` is one HTML document with `<html lang="en">`, the title `Mindhead`, `<div id="root"></div>` and `<script type="module" src="/window.js"></script>`. It has no link to the style file.
4. `main.tsx` first adds `<link rel="stylesheet" href="/window.css">` to the head of the document, and then draws `<h1>Mindhead</h1>` into `#root` with `createRoot`. M4-S2-T03 puts the removal of the sign-in code before this line (API-4).
5. `window.css` sets the font `system-ui` and `margin: 0` for `body`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the build of the window has three files` | `scripts/build-window.test.ts` | `buildWindow` with a temporary directory gives `files` with exactly `index.html`, `window.css` and `window.js`, and each has more than 0 bytes. |
| `the page loads only the program` | same | `index.html` contains `lang="en"` and `src="/window.js"` one time each, and does not contain `window.css`. |

**Acceptance**

```sh
bun test scripts/build-window.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `git status --short` shows no file below `dist/`.
- [ ] `src/window/` imports nothing from `src/server/` or `src/controller/`.

**Common mistakes.** Do not put the style file into `index.html`: the window must remove a sign-in code before it loads other files.

### M4-S2-T01b Serve the window from the program file

- Size: medium
- Depends on: M4-S2-T01
- Implements: none
- Read: docs/build/conventions.md section 2 row "Program file" and section 3; docs/specs/interfaces/server-interface.md section 4 "Pages from other sites"
- Files: create `src/server/window-files.ts`; change `src/server/server.ts`; change `scripts/build.ts`; create `src/server/window-files.test.ts`
- Gives:
  - `readWindowFile` in `src/server/window-files.ts`: `readWindowFile(name: string): Promise<Found<{ body: Blob; type: string }>>`
- Uses:
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `buildWindow` in `scripts/build-window.ts`: `buildWindow(directory: string): Promise<Outcome<{ files: string[] }, "build_failed">>` (M4-S2-T01)

**Goal.** `dist/mindhead` contains the window, and `GET /` gives the page.

**Steps**
1. In `scripts/build.ts`, call `buildWindow("dist/window")` first. Copy each file of `dist/window/` to `dist/window-assets/<name>.asset`, and add these files and `--asset-naming=[name].[ext]` to the command `bun build --compile` of the program file. The ending `.asset` makes the compiler embed the file as data.
2. In `window-files.ts`, export `readWindowFile`. It looks for `<name>.asset` in `Bun.embeddedFiles`, and if that list is empty, in `dist/window/`. Permitted names are `index.html`, `window.js` and `window.css`. Each other name is absent.
3. In `server.ts`, answer `GET /`, `GET /window.js` and `GET /window.css` without a token, with the content type of the file and `Cache-Control: no-cache`.
4. Give `GET /` the header `Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self'; frame-src http://*.localhost:*; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the three window files have their types` | `src/server/window-files.test.ts` | After `bun scripts/build.ts` in `beforeAll`, with `startTestServer`, `GET /` gives `text/html`, `/window.js` `text/javascript` and `/window.css` `text/css`, with status 200 and no token. |
| `the policy header is on the page` | same | `GET /` has the `Content-Security-Policy` of step 4, character for character. |
| `a different path is not a file` | same | `GET /main.tsx`, `/%2e%2e/package.json` and `/window.js.asset` give 404. |
| `the program file contains the window` | same | Copy `dist/mindhead` to an empty directory, run `<copy> serve --port 0` there with a temporary `MINDHEAD_HOME`, and read the address from its contact file. `GET /window.js` has the bytes of `dist/window/window.js`. |

**Acceptance**

```sh
bun test src/server/window-files.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/server/` imports nothing from `src/window/`.
- [ ] `git status --short` shows no file below `dist/`.

**Common mistakes.** Do not add a file name of the request to a path. Compare it with the three names.

### M4-S2-T02 Run tests in a real browser

- Size: medium
- Depends on: M4-S2-T01b
- Implements: TST-20, TST-21, TST-38, TST-43
- Read: docs/build/conventions.md section 6.6; docs/specs/quality/testing.md section 4 "Browser tests"
- Files: create `src/testing/browser.ts`; create `src/testing/browser-target.ts`; create `src/testing/browser.test.ts`; create `tests/browser/window.test.ts`
- Gives:
  - `findBrowser` in `src/testing/browser.ts`: `findBrowser(env: Record<string, string | undefined>, exists: (path: string) => boolean): Outcome<{ program: string } | { address: string }, "no_browser">`
  - `browserDecision` in `src/testing/browser.ts`: `browserDecision(found: Outcome<unknown, "no_browser">, required: boolean): "run" | "skip" | "fail"`
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void`
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }`
  - `BrowserOptions` in `src/testing/browser-target.ts`: `type BrowserOptions = { width?: number; height?: number; touch?: boolean; theme?: "dark" | "light"; language?: string; path?: string; signedIn?: boolean; parts?: Partial<ServerParts> }`
- Uses:
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `TestServer` in `src/testing/test-server.ts`: `type TestServer = { address: string; token: string; clock: TestClock; controller: Controller; engine: FakeEngine; call(method: string, params?: object, headers?: object): Promise<{ status: number; body: unknown }>; openEvents(revision?: string | null): Promise<EventsProbe>; stop(): Promise<void> }` (M4-S1-T01c)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `buildWindow` in `scripts/build-window.ts`: `buildWindow(directory: string): Promise<Outcome<{ files: string[] }, "build_failed">>` (M4-S2-T01)

**Goal.** A browser test opens the real window on a real server, and a machine without a browser gives a message and never a false pass.

**Steps**
1. In `browser.ts`, export `findBrowser`. `MINDHEAD_E2E_BROWSER` has priority: a value that starts with `http://` or `ws://` is the address of a browser, each other value a program. Without it, look in each directory of `PATH` for `chromium`, `chromium-browser` and `google-chrome`, in this sequence.
2. If the variable names a program that does not exist, give `failure("no_browser", ...)` with its path in the message, and do not look for a different one.
3. Export `browserDecision`: `run` for a success; else `fail` if `required`, else `skip`. `required` is `true` if `MINDHEAD_E2E_REQUIRE_BROWSER` is `1`.
4. Export `describeBrowser`. For `skip`, it prints `SKIP browser tests: no Chromium browser found. Set MINDHEAD_E2E_BROWSER.` one time and registers the tests with `describe.skip`. For `fail`, it registers one test that fails with `No Chromium browser found. Set MINDHEAD_E2E_BROWSER.`
5. In `browser-target.ts`, export `BrowserOptions`, `BrowserTarget` and `makeBrowserTarget(found)`. The first `open` of a process runs `bun scripts/build-window.ts` with `runProgram`. `open` starts `startTestServer({ clock: "system", parts })` and one headless page of `puppeteer-core` with a new profile and the size, 1280 by 800 by default.
6. `open` gets a code with the method `login.code` and goes to `<address>/#code=<code>`; with `signedIn: false`, it goes to `<address>/<path>`. After the sign-in, it sets the part after `#` to `path`. `close` ends the page, the browser and the server, and removes the profile.
7. Set the viewport touch flag from `touch`. Before navigation, emulate `prefers-color-scheme` for `theme` and set the browser locale from `language`. Keep each setting local to the new page.
8. `pixelHash` gives the SHA-256 of a PNG of the visible area. Start the program with `--no-sandbox` only if `process.getuid()` is 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-43: the variable names the browser` | `src/testing/browser.test.ts` | With `MINDHEAD_E2E_BROWSER` as `/x/b` and an `exists` that is `true` for `/x/b` and `/usr/bin/chromium`, `findBrowser` gives `program` `/x/b`. With `ws://127.0.0.1:1` it gives `address`. With `/x/absent` it gives `failure` `no_browser`. |
| `TST-20: without a browser the tests skip` | same | `browserDecision(failure, false)` is `skip`. `bun test tests/browser/window.test.ts` in a child process with only the directory of `bun` in `PATH` exits with 0 and prints `SKIP browser tests`. |
| `TST-21: without a browser and with the variable the tests fail` | same | The same child with `MINDHEAD_E2E_REQUIRE_BROWSER=1` exits with 1 and prints `No Chromium browser found`. |
| `TST-38: no unit test reads a layout` | same | No file `src/window/**/*.test.tsx` contains `getBoundingClientRect`, `offsetHeight`, `offsetWidth`, `scrollHeight`, `getComputedStyle` or `contentWindow`. The function that searches for them finds each word in a text of the test. |
| `TST-38 TST-43: the window draws in a real browser` | `tests/browser/window.test.ts` | `open({ signedIn: false, touch: true, theme: "dark", language: "de" })` shows a visible `Mindhead` heading and a Chrome user agent. The page reports touch points, a dark color preference and a German locale. |

**Acceptance**

```sh
bun test src/testing/browser.test.ts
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
- Implements: NAV-1, NAV-2, NAV-3, NAV-4, NAV-5, API-4
- Read: docs/specs/window/navigation.md section 4.2; docs/specs/interfaces/server-interface.md section 4 "Credentials"
- Files: create `src/window/client-state/environment.ts`; create `src/window/navigation/sign-in.tsx`; create `src/window/app.tsx`; change `src/window/main.tsx`; create `src/testing/page.tsx`; create `src/window/navigation/sign-in.test.tsx`; create `tests/browser/sign-in.test.ts`
- Gives:
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }`
  - `browserEnvironment` in `src/window/client-state/environment.ts`: `browserEnvironment(): WindowEnvironment`
  - `takeCode` in `src/window/client-state/environment.ts`: `takeCode(env: WindowEnvironment): string | null`
  - `signIn` in `src/window/client-state/environment.ts`: `signIn(env: WindowEnvironment, code: string): Promise<Outcome<true, "code_refused" | "refused">>`
  - `SignInScreen` in `src/window/navigation/sign-in.tsx`: `SignInScreen(props: { env: WindowEnvironment; code: string | null; onSignedIn(): void }): ReactElement`
  - `App` in `src/window/app.tsx`: `App(props: { env: WindowEnvironment; code: string | null }): ReactElement`
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement): RenderResult`
  - `testEnvironment` in `src/testing/page.tsx`: `testEnvironment(overrides?: Partial<WindowEnvironment>): WindowEnvironment`
- Uses:
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)

**Goal.** A sign-in link opens the window, and a failed sign-in tells the person the cause and keeps the typed text.

**Steps**
1. In `environment.ts`, export `WindowEnvironment` and `browserEnvironment`. No other window file reads these globals.
2. Export `takeCode`. It reads `#code=<code>` of the location and calls `history.replaceState` with the address without the part after `#`. `main.tsx` calls it before it adds the style file and before `createRoot` (API-4, NAV-5).
3. Export `signIn`. It sends `POST /login` with `{"code":"..."}`. A success writes the token to the session storage with the key `mindhead.token`, and nowhere else. The status 401 gives `code_refused` with the `cause` of the error, each other error `refused`. A connection error, or no answer in 10000 ms, gives `unknown`.
4. In `sign-in.tsx`, export `SignInScreen` with one field "Sign-in code or link", a button "Sign in", and the text "Run `mindhead` in a terminal. It opens a new sign-in link." The field accepts a full link and takes the code after `#code=`. With a `code`, it signs in at once and puts the code into the field.
5. For `failure`, show "Mindhead refused this code." and then the `cause`. For `unknown`, show "Mindhead does not answer. Run `mindhead` in a terminal, and then try again." Keep the text of the field in both cases.
6. In `app.tsx`, export `App`: `SignInScreen` if the session storage has no token or there is a `code`, else `<h1>Mindhead</h1>`. `main.tsx` draws `App` with `browserEnvironment()`.
7. In `src/testing/page.tsx`, export `renderInPage` with `happy-dom` and `@testing-library/react`; it registers the page in `beforeAll` and removes it in `afterAll` of the test file. Export `testEnvironment` with a `TestClock`, a `SequenceIdSource`, storages in memory and a `fetch` that throws.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-1: the sign-in screen names the command` | `src/window/navigation/sign-in.test.tsx` | `App` without a token shows "Run `mindhead` in a terminal. It opens a new sign-in link." The page has no element `nav`. |
| `NAV-2: a refused code shows the refusal and its cause` | same | `fetch` answers 401 with `code-not-valid` and the cause `A person used this code before.` The screen shows "Mindhead refused this code." and this cause. |
| `NAV-3: no answer has different words` | same | `fetch` fails. The screen contains "Mindhead does not answer." and does not contain "refused". |
| `NAV-4: a failed sign-in keeps the text` | same | After each of the two failures, the value of the field is the typed text `abc`. |
| `NAV-5: the code is not in the address or the history` | `tests/browser/sign-in.test.ts` | Open a sign-in link and hold the answer of `/login` with the request interception of the page. `location.href` has no `code=`. After `history.back()` and `history.forward()`, no address contains it. Only the body of `POST /login` contained the code. |
| `API-4: the code is gone before the window loads its style` | same | At the event `request` of the page for `/window.css`, `page.url()` contains no `code=`. |
| `NAV-2: a code used two times is refused in the browser` | same | A second page with the same link shows "Mindhead refused this code." |

**Acceptance**

```sh
bun test src/window/navigation/sign-in.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/sign-in.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The token is only in the session storage: no variable of a URL, no cookie, no local storage.
- [ ] The sign-in screen is a screen of its own without a navigation.

**Common mistakes.** Do not remove the code after the exchange. Remove it before the request.

### M4-S2-T04 Keep the state in the client store

- Size: medium
- Depends on: M4-S2-T03
- Implements: CLS-4, CLS-5, CLS-6, CMP-20
- Read: docs/specs/window/client-state.md section 4 "Full state, update and revision"
- Files: create `src/window/client-state/client-store.ts`; create `src/window/client-state/state-connection.ts`; create `src/testing/stand-in-server.ts`; change `src/window/app.tsx`; change `src/testing/page.tsx`; create `src/window/client-state/client-store.test.ts`; create `src/window/client-state/state-connection.test.tsx`
- Gives:
  - `ConnectionStatus` in `src/window/client-state/client-store.ts`: `type ConnectionStatus = { status: "connecting" | "current" | "recovering" | "lost" | "refused"; since: number; cause?: string }`
  - `ClientStore` in `src/window/client-state/client-store.ts`: `class ClientStore { constructor(clock: Clock); state: { objects: StateObjects; revision: string | null; connection: ConnectionStatus }; subscribe(run: () => void): () => void; apply(message: ServerMessage): Accepted; setConnection(status: ConnectionStatus["status"], cause?: string): void }`
  - `WindowParts` in `src/window/client-state/client-store.ts`: `type WindowParts = { env: WindowEnvironment; store: ClientStore }`
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts`
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]`
  - `useObject` in `src/window/client-state/client-store.ts`: `useObject<T extends { id: string }>(kind: StateKind, id: string): T | undefined`
  - `useConnection` in `src/window/client-state/client-store.ts`: `useConnection(): ConnectionStatus`
  - `StateConnection` in `src/window/client-state/state-connection.ts`: `class StateConnection { constructor(env: WindowEnvironment, store: ClientStore); start(): void; stop(): void }`
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }`
  - `StandInFaults` in `src/testing/stand-in-server.ts`: `interface StandInFaults { holdAnswers(): void; releaseAnswers(): void; closeSockets(): void; refuseToken(): void; acceptToken(): void }`
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }`
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult`
- Uses:
  - `StateObjectChange` in `src/shared/api/state.ts`: `type StateObjectChange = { action: "add" | "replace"; kind: StateKind; id: string; object: { id: string } } | { action: "delete"; kind: StateKind; id: string }` (M4-S1-T01c)
  - `testEnvironment` in `src/testing/page.tsx`: `testEnvironment(overrides?: Partial<WindowEnvironment>): WindowEnvironment` (M4-S2-T03)
  - `App` in `src/window/app.tsx`: `App(props: { env: WindowEnvironment; code: string | null }): ReactElement` (M4-S2-T03)
  - `StateCopy` in `src/shared/api/state-copy.ts`: `class StateCopy { revision: string | null; objects: StateObjects; follow(): ClientMessage; accept(message: ServerMessage): Accepted }` (M4-S1-T02)
  - `API_VERSIONS` in `src/shared/api/version.ts`: `const API_VERSIONS: readonly number[]` (M4-S1-T03)

**Goal.** The window gets the full state and each update, and a component always sees one complete revision.

**Steps**
1. In `client-store.ts`, export `ConnectionStatus` and `ClientStore`. It holds one `StateCopy`. `apply` makes one new `state` object for each message with the result `applied`, after all changes of the message, and then calls the listeners. The status is `connecting` at the start.
2. An object that a message does not name keeps its identity in memory, so that React can compare with `===`.
3. Export `WindowParts`, `WindowContext`, `useWindow` (a `Bug` without a provider), and the hooks `useObjects`, `useObject` and `useConnection` with `useSyncExternalStore`.
4. In `state-connection.ts`, export `StateConnection`. `start` sends `POST /api/hello` with `API_VERSIONS`, opens `/ws/events?version=<n>&client=<id>` with the protocols `mindhead` and the token, and sends `StateCopy.follow()` first. The client identifier is 32 hexadecimal digits from `ids.randomBytes(16)`, one for each window.
5. Each message goes to `apply`. For `gap`, the connection closes this socket and starts a new one. `old` has no effect. A message that `serverMessageSchema` refuses counts as `gap`.
6. In `stand-in-server.ts`, export `StandInServer`, `StandInControls` and `StandInFaults`. The window unit tests of all later sprints use it. `holdAnswers` keeps each answer until `releaseAnswers`. It checks each message of `sendFull` and `sendChange` with `serverMessageSchema`, and counts the revision up from `h.1`.
7. The session storage of its `environment` has `mindhead.token` = `t1` at the start. After `refuseToken`, `hello` and each call give 401 until `acceptToken`. `POST /login` with any code gives the token `t2`, also after `refuseToken`.
8. In `app.tsx`, make the `ClientStore` and the `StateConnection` after the sign-in, and put a `WindowContext.Provider` around the page. In `page.tsx`, `renderInPage` gets `parts` and puts the same provider around the element.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-4: an accepted update again changes nothing` | `src/window/client-state/client-store.test.ts` | Apply one update two times. The second gives `old`, and `state` is the same object (`===`). |
| `CLS-5: a skipped or overlapping update gives a gap` | same | At the revision `h.3`, an update from `h.4` to `h.5` and one from `h.2` to `h.4` each give `gap`, and `state` is the same object. |
| `CLS-6: a listener sees two related changes together` | same | One update changes the name of a project and of its workspace. Each call of the listener reads the two old or the two new names. The number of calls is 1. |
| `CMP-20: the window starts each connection` | `src/window/client-state/state-connection.test.tsx` | After `start`, `requests` has one `hello` and `sockets` has one entry, whose first `sent` is `{"type":"follow","revision":null}`. |
| `CLS-5: a gap starts one new connection` | same | `sendChange` with a `from` that skips one revision. The first socket is closed, and `sockets` has one new entry whose first `sent` has the last complete revision. |

**Acceptance**

```sh
bun test src/window/client-state/client-store.test.ts src/window/client-state/state-connection.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `ClientStore` holds state from the server. No component keeps a copy.
- [ ] `StandInServer` checks each message that it sends with `serverMessageSchema`.

**Out of scope.** Retries and silent connections (M4-S2-T05, M4-S2-T06).

### M4-S2-T05 Connect again after a loss

- Size: medium
- Depends on: M4-S2-T04
- Implements: CLS-8, CLS-9, CLS-10, CLS-11, NAV-6
- Secondary: CLS-40
- Read: docs/specs/window/client-state.md section 4 "Continuity and recovery"
- Files: create `src/window/client-state/retry.ts`; change `src/window/client-state/state-connection.ts`; change `src/window/navigation/sign-in.tsx`; change `src/window/app.tsx`; create `src/window/client-state/reconnect.test.tsx`
- Gives:
  - `retryInterval` in `src/window/client-state/retry.ts`: `retryInterval(failures: number): number`
- Uses:
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `StandInFaults` in `src/testing/stand-in-server.ts`: `interface StandInFaults { holdAnswers(): void; releaseAnswers(): void; closeSockets(): void; refuseToken(): void; acceptToken(): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `App` in `src/window/app.tsx`: `App(props: { env: WindowEnvironment; code: string | null }): ReactElement` (M4-S2-T03)
  - `ClientStore` in `src/window/client-state/client-store.ts`: `class ClientStore { constructor(clock: Clock); state: { objects: StateObjects; revision: string | null; connection: ConnectionStatus }; subscribe(run: () => void): () => void; apply(message: ServerMessage): Accepted; setConnection(status: ConnectionStatus["status"], cause?: string): void }` (M4-S2-T04)
  - `StateConnection` in `src/window/client-state/state-connection.ts`: `class StateConnection { constructor(env: WindowEnvironment, store: ClientStore); start(): void; stop(): void }` (M4-S2-T04)
  - `SignInScreen` in `src/window/navigation/sign-in.tsx`: `SignInScreen(props: { env: WindowEnvironment; code: string | null; onSignedIn(): void }): ReactElement` (M4-S2-T03)

**Goal.** The window has at most one state connection, retries at fixed intervals, and stops when its token is refused.

**Steps**
1. In `retry.ts`, export `RETRY_INTERVALS_MS = [1000, 2000, 4000, 8000] // CLS-10`, `RETRY_LAST_MS = 10000 // CLS-10` and `retryInterval`, which gives the pause after this number of failures in sequence, from 1. The terminal connection of M4-S5 uses the same function.
2. In `StateConnection`, give each connection try a number (`generation`). Each handler of a socket, a `fetch` and a timer compares its number with the present one in one function `isPresent(generation)` and returns if it is different (CLS-9).
3. `start()` during a connection that is open or in progress does nothing (CLS-8).
4. A failure is: the socket closes, `hello` gives no answer in 10000 ms, or the socket is not open in 10000 ms. The status becomes `lost` with the cause. The next try starts after `retryInterval`. The count goes back to 0 when the message with `recovery: true` arrived and the store has its revision.
5. A 401 answer of `hello` is a refusal: remove `mindhead.token` from the session storage, stop the retries and set the status `refused`. A browser gives no status for a refused WebSocket. Thus the `hello` of the next try gives the cause.
6. In `app.tsx`, show `SignInScreen` for the status `refused`, with `code` `null`. When this status comes, keep `env.location.hash` in a variable of `App` if it does not contain `code=`. `onSignedIn` calls `env.history.replaceState(null, "", <kept hash>)` and then `start()` (NAV-6).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-8 CLS-40: two starts give one connection` | `src/window/client-state/reconnect.test.tsx` | `server = new StandInServer()` and `new StateConnection(server.environment, new ClientStore(server.clock))`. Call `start` two times in sequence. After `waitFor` of the testing library sees one entry in `sockets`, `requests` has one `hello` and `sockets` still has one entry. |
| `CLS-9 CLS-40: a late result of an old connection has no effect` | same | `holdAnswers()`, `start()`, `clock.advance(10000)` and `clock.advance(1000)`. After `waitFor` sees a second `hello` in `requests`, `releaseAnswers()` gives the two answers. After `waitFor` sees an open entry, `sockets` has exactly one entry. |
| `CLS-10: the intervals are 1, 2, 4, 8, 10 and 10 seconds` | same | Do this 6 times: wait with `waitFor` for a new open entry of `sockets`, call `closeSockets()`, and advance the clock in steps of 1000 ms until `requests` has a new `hello`. The differences of `clock.now()` between the seven `hello` requests are 1000, 2000, 4000, 8000, 10000 and 10000. Then `sendFull({})` gives the status `current`. |
| `CLS-10 CLS-40: a loss during a recovery gives one new try` | same | After `sendFull({})`, `sendChange([], "h.9")` is a gap. Wait with `waitFor` for the second entry of `sockets`, and call `closeSockets()` before a new `sendFull`. After `advance(1000)` and `waitFor` for a third entry, `sockets` has exactly one open entry. |
| `CLS-11 CLS-40: a refusal shows the sign-in screen and stops the retries` | same | Draw `App` with `renderInPage`, `env` of the stand-in server and `code` `null`. After `sendFull({})`, call `refuseToken()` and `closeSockets()`. After `advance(1000)`, `waitFor` sees "Run `mindhead` in a terminal." After `advance(60000)`, `requests` has no new entry. Then call `acceptToken()`, type `abc` into "Sign-in code or link" and press "Sign in": `sockets` has one new open entry. |
| `NAV-6: after a new sign-in the earlier address is open` | same | The same with `environment.location.hash` = `#/agents/a1/changes` before `App` is drawn, and `#/` set after the refusal. After the sign-in, `location.hash` is `#/agents/a1/changes`. |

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
- Secondary: CLS-40
- Read: docs/specs/window/client-state.md section 4 "Continuity and recovery" and "Stale mark"
- Files: create `src/window/client-state/stale-mark.tsx`; change `src/window/client-state/state-connection.ts`; change `src/window/client-state/client-store.ts`; change `src/window/app.tsx`; create `src/window/client-state/stale-mark.test.tsx`
- Gives:
  - `StaleMark` in `src/window/client-state/stale-mark.tsx`: `StaleMark(): ReactElement | null`
- Uses:
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `StandInFaults` in `src/testing/stand-in-server.ts`: `interface StandInFaults { holdAnswers(): void; releaseAnswers(): void; closeSockets(): void; refuseToken(): void; acceptToken(): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `App` in `src/window/app.tsx`: `App(props: { env: WindowEnvironment; code: string | null }): ReactElement` (M4-S2-T03)
  - `retryInterval` in `src/window/client-state/retry.ts`: `retryInterval(failures: number): number` (M4-S2-T05)
  - `ClientStore` in `src/window/client-state/client-store.ts`: `class ClientStore { constructor(clock: Clock); state: { objects: StateObjects; revision: string | null; connection: ConnectionStatus }; subscribe(run: () => void): () => void; apply(message: ServerMessage): Accepted; setConnection(status: ConnectionStatus["status"], cause?: string): void }` (M4-S2-T04)
  - `useConnection` in `src/window/client-state/client-store.ts`: `useConnection(): ConnectionStatus` (M4-S2-T04)

**Goal.** The window tells the person when it has no data yet and when its data can be old, and it finds a silent connection in 15 seconds.

**Steps**
1. Until the first full state, `app.tsx` shows one screen with "Connecting to Mindhead". For the status `lost`, it also shows `cause` of `ConnectionStatus` and "Next try in <n> seconds." It shows no empty list.
2. In `state-connection.ts`, set `lost` when the socket closes, and `recovering` when a new one opens or a gap is found. The objects of the store stay.
3. In `client-store.ts`, `apply` keeps the revision of the message with `recovery: true`. The status becomes `current` when the revision of the store is this revision, and at no other place.
4. In `stale-mark.tsx`, export `StaleMark`. For each status other than `current` after a first full state, it shows "No contact with Mindhead. This data is old." `app.tsx` shows it at the top of the window.
5. Export `SILENT_LIMIT_MS = 14000 // CLS-15: below 15 seconds` in `state-connection.ts`. Start this timer again at each message. At its end, close the socket and start a new try at once.
6. If a message `revision` without `recovery` names a revision that the store does not have, and the store does not reach it in 2000 ms, treat it as a gap.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-12: the connection status is there before the first state` | `src/window/client-state/stale-mark.test.tsx` | Open the socket and send no state. The page shows "Connecting to Mindhead" and has no element `ul` or `table`. |
| `CLS-13: a loss keeps the last state with the mark` | same | After `sendFull` with one project, `closeSockets()`. The store has the project, and the page shows the text of the mark. The same after an update with a gap. |
| `CLS-14 CLS-40: the mark stays until the recovery point` | same | Open a new socket with the recovery point `h.5` and the store at `h.3`. The mark is there after the update to `h.4`, and gone after the one to `h.5`. |
| `CLS-15 CLS-40: a silent connection shows the mark in 15 seconds` | same | After the last message, `advance(13999)` shows no mark and `advance(1001)` shows it. |
| `CLS-15: a lost last update is found` | same | `sendRaw` a `revision` that is one higher than the store. After `advance(2000)` the mark is there. |
| `CLS-15: a healthy idle connection stays current` | same | Send the present revision each 5000 ms for 60000 ms. The mark is never on the page. |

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
- Files: change `src/server/state-feed.ts`; create `src/server/state-history.test.ts`
- Gives: none
- Uses:
  - `StateFeed` in `src/server/state-feed.ts`: `class StateFeed { constructor(source: StateSource, clock: Clock, ids: IdSource); present(): { revision: string; objects: StateObjects }; since(revision: string | null): ServerMessage[]; subscribe(listener: (message: ServerMessage) => void): () => void }` (M4-S1-T02)
  - `eventsRoute` in `src/server/state-feed.ts`: `eventsRoute(feed: StateFeed, clock: Clock): SocketRoute` (M4-S1-T01c)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `EventsProbe` in `src/testing/test-server.ts`: `type EventsProbe = { messages: ServerMessage[]; next(): Promise<ServerMessage>; closed: Promise<number>; close(): void }` (M4-S1-T01c)
  - `ServerParts` in `src/testing/test-server.ts`: `type ServerParts = { stateSource: StateSource; handlers: Map<string, Handler> }` (M4-S1-T01)
  - `createProjectRecord` in `src/controller/data-model/create.ts`: `createProjectRecord(store: Store, ids: IdSource, record: Omit<ProjectRecord, "id">): Promise<Outcome<ProjectRecord, StoreRefusal | "no_free_identifier">>` (M0-S3-T03)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `Store.put` in `src/controller/store/store.ts`: `put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>` (M0-S2-T01b)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `Transaction` in `src/controller/store/store.ts`: `interface Transaction { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): void; delete(key: RecordKey): void }` (M0-S2-T03)

**Goal.** Each state connection gets a sign of life, and a short loss costs only the missed updates.

**Steps**
1. In `state-feed.ts`, export `REVISION_INTERVAL_MS = 5000 // CLS-48`, `HISTORY_KEEP_MS = 300000 // CLS-49` and `HISTORY_LIMIT_BYTES = 8388608 // CLS-49`.
2. In `eventsRoute`, each connection sends `{type:"revision",revision}` with the present revision each `REVISION_INTERVAL_MS`. Use `clock.after`, and cancel the timer when the connection closes.
3. Keep the time and the size of the JSON text of each update in the history. Remove the oldest updates that are older than `HISTORY_KEEP_MS` or that make the total larger than `HISTORY_LIMIT_BYTES`.
4. `since(revision)` gives the full state if an update after `revision` is not in the history any more. An update exactly 5 minutes old is still there.
5. Send the first `revision` with `recovery: true` as before. A periodic message has no `recovery`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-1: a window without a revision gets a full state` | `src/server/state-history.test.ts` | `openEvents(null)` gives the recovery point and then one `state` message with `objects`. |
| `CLS-2 CLS-3: updates have only the differences and join` | same | Add a project record with `createProjectRecord`, rename it with `store.put(projectKind, ...)`, and delete it with `delete` in `store.transact`, with `clock.advance(50)` after each. Each of the three updates has one change, and its `from` is the `revision` of the one before. |
| `CLS-48: two idle connections get the revision each 5 seconds` | same | Advance the clock by 60 seconds in steps of 1 second without a change. Each connection got 12 messages `revision` with the present revision, and the times between them are 5000 ms. |
| `CLS-49: after 4 minutes a client gets updates` | same | Disconnect, make 3 changes, advance 4 minutes, connect. After the recovery point, the client gets 3 messages with `changes` and none with `objects`. |
| `CLS-49 CLS-7: after 6 minutes a client gets a full state` | same | The same with 6 minutes gives one message with `objects`. |
| `CLS-49 CLS-7: more than 8 MiB of updates give a full state` | same | A `stateSource` of the test makes 9 updates of 1 MiB in 1 minute. `since` of the first revision gives one message with `objects`; `since` of the revision before the last gives one message with `changes`. |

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
- Gives:
  - `Sign` in `src/window/client-state/signs.ts`: `type Sign = { word: string; shape: Shape; color: "blue" | "green" | "amber" | "red" | "gray" }`
  - `workspaceSign` in `src/window/client-state/signs.ts`: `workspaceSign(shown: string): Sign`
  - `hostSign` in `src/window/client-state/signs.ts`: `hostSign(state: string): Sign`
  - `agentSign` in `src/window/client-state/signs.ts`: `agentSign(agent: { state: string; waitsFor?: "person" | "agent" }, unseenResult: boolean): Sign`
  - `OTHER_SIGNS` in `src/window/client-state/signs.ts`: `const OTHER_SIGNS: Record<"network-fault" | "adopted" | "archived" | "containers-not-known" | "not-known", Sign>`
  - `STALE_TEXT` in `src/window/client-state/signs.ts`: `const STALE_TEXT: "No contact with Mindhead. This data is old."`
  - `SignView` in `src/window/client-state/sign.tsx`: `SignView(props: { sign: Sign; cause?: string }): ReactElement`
- Uses:
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `StaleMark` in `src/window/client-state/stale-mark.tsx`: `StaleMark(): ReactElement | null` (M4-S2-T06)

**Goal.** Each state has one sign with a word, a shape and a color, and all pages use the same component.

**Steps**
1. In `signs.ts`, export `Sign` with `type Shape`, one word for each different text of the column "Shape", and the constants `WORKSPACE_SIGNS`, `HOST_SIGNS` and `AGENT_SIGNS` from a state to its sign. The words are exactly those of tables 1 and 2.
2. Export `OTHER_SIGNS` for the rows of table 1 that are not a state, and `STALE_TEXT`. `StaleMark` uses `STALE_TEXT`.
3. Export `workspaceSign`, `hostSign` and `agentSign`. `idle` with `unseenResult` gives "Done". `waiting` gives "Needs you", or "Waits for an agent" for `waitsFor: "agent"`. A state that is not in the table gives "Not known", and for an agent "Agent state not known".
4. In `sign.tsx`, export `SignView`. It shows an inline SVG with the shape, `aria-hidden="true"`, and the word as text. With a cause, it shows `<word>: <cause>`.
5. In `window.css`, define the custom properties `--sign-blue`, `--sign-green`, `--sign-amber`, `--sign-red` and `--sign-gray` for the dark theme and, below `@media (prefers-color-scheme: light)`, for the light theme. The contrast to the background is at least 3:1 for the shape and 4.5:1 for the word.
6. The SVG uses `currentColor` for its lines and fills. In `@media (forced-colors: active)`, set `forced-color-adjust: auto`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-50: the signs are those of tables 1 and 2` | `src/window/client-state/signs.test.tsx` | Read the two tables of `docs/specs/window/client-state.md`. Each row has a sign with the same word and color. Two rows have the same `shape` exactly if their texts of the column "Shape" are equal. |
| `CLS-42: each workspace state has its own word` | same | The words of `workspaceSign` for the seven states are seven different texts. |
| `CLS-43: no agent word is the word of a different workspace state` | same | No word of `AGENT_SIGNS` is the word of `creating`, `stopping`, `stopped`, `error`, `removing` or `unreachable`. |
| `CLS-45 CLS-46 CLS-47: the other words are different` | same | `STALE_TEXT`, the word of `unreachable`, the three host words and the word of `containers-not-known` are six different texts. |
| `CLS-50: an unknown value shows not known` | same | `workspaceSign("zz").word` is "Not known" and `agentSign({ state: "zz" }, false).word` is "Agent state not known". |
| `CLS-50: the signs differ without color` | `tests/browser/signs.test.ts` | Put the HTML of all signs into the page with `page.setContent`, in the two themes, with the CSS filter `grayscale(1)` and with forced colors. More than 20 pixels of each shape differ from the background. Two signs of one table with an equal picture have different words. |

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
- Secondary: CLS-42, CLS-43, CLS-46, CLS-47
- Read: docs/specs/window/client-state.md section 4 "Signs for states", the paragraphs after table 2
- Files: create `src/window/client-state/workspace-state.tsx`; create `src/window/client-state/first-page.tsx`; change `src/window/app.tsx`; create `src/window/client-state/workspace-state.test.tsx`
- Gives:
  - `workspaceSigns` in `src/window/client-state/workspace-state.tsx`: `workspaceSigns(workspace: Workspace, unseenResult: boolean): { sign: Sign; cause?: string }[]`
  - `WorkspaceState` in `src/window/client-state/workspace-state.tsx`: `WorkspaceState(props: { workspace: Workspace; unseenResult?: boolean }): ReactElement`
  - `HostStateView` in `src/window/client-state/workspace-state.tsx`: `HostStateView(props: { host: Host }): ReactElement`
  - `FirstPage` in `src/window/client-state/first-page.tsx`: `FirstPage(): ReactElement`
- Uses:
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `Host` in `src/shared/api/state.ts`: `type Host // the fields of table 16` (M3-S1-T10)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `App` in `src/window/app.tsx`: `App(props: { env: WindowEnvironment; code: string | null }): ReactElement` (M4-S2-T03)
  - `SignView` in `src/window/client-state/sign.tsx`: `SignView(props: { sign: Sign; cause?: string }): ReactElement` (M4-S2-T08)
  - `OTHER_SIGNS` in `src/window/client-state/signs.ts`: `const OTHER_SIGNS: Record<"network-fault" | "adopted" | "archived" | "containers-not-known" | "not-known", Sign>` (M4-S2-T08)
  - `workspaceSign` in `src/window/client-state/signs.ts`: `workspaceSign(shown: string): Sign` (M4-S2-T08)
  - `AGENT_STATES` in `src/shared/agent-status.ts`: `const AGENT_STATES: readonly ["starting", "working", "idle", "waiting", "signed-out", "limited", "failed", "exited", "unknown"]` (M2-S5-T13b)
  - `agentSign` in `src/window/client-state/signs.ts`: `agentSign(agent: { state: string; waitsFor?: "person" | "agent" }, unseenResult: boolean): Sign` (M4-S2-T08)

**Goal.** The first page lists each host and each workspace with its present state, and never shows an old agent state as current.

**Steps**
1. In `workspace-state.tsx`, export `workspaceSigns` and its component `WorkspaceState`. Each page that names a workspace uses `WorkspaceState`.
2. For `controlled: false` (an adopted workspace), give the sign `adopted` and one text for its containers: `state` `running` gives "Containers run", `stopped` gives "Containers stopped", each other value "Containers not known". Give no agent state and no `unreachable`.
3. For a `shown` state other than `running`, give only the sign of this state. Thus an `unreachable` workspace shows no agent state.
4. For `running` with an agent state, give the agent sign with `message` as its cause. Show the source and the age as text adjacent to it, for example `event, 12 s`. For `running` without `agent`, give the sign of `running`.
5. For `running` with `route: "fail"`, add `OTHER_SIGNS["network-fault"]` with its cause as a second sign. For `route: "not known"`, add `OTHER_SIGNS["not-known"]` with the cause `network`.
6. Export `HostStateView`: the sign of the host state with its cause, and for an `online` host with `containersKnown: false` also `OTHER_SIGNS["containers-not-known"]`.
7. In `first-page.tsx`, export `FirstPage`: a list of the hosts with `HostStateView`, and below each host its workspaces with name, project name and `WorkspaceState`. `app.tsx` shows it after the first full state. M4-S3 makes this list a part of its Overview.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-41 CLS-42: each shown state has its words in the list` | `src/window/client-state/workspace-state.test.tsx` | `sendFull` with seven workspaces, one in each shown state of table "States of workspaces and hosts". The row of each has the word of `workspaceSign`; `running` has no `agent`. |
| `CLS-43: a running workspace shows the words of its agent` | same | One workspace for each state of `AGENT_STATES`. Its row has the word of `agentSign` and none of the words of the six other workspace states. |
| `CLS-44: an unreachable workspace shows no agent state` | same | A workspace with the agent state `working` becomes `unreachable`. "Working" is gone, "Cannot be reached" is there. |
| `CLS-51: a network fault is adjacent to the agent state` | same | With `route: "fail"`, "Working" and "No network" are there. With `route: "ok"`, only "Working" stays. |
| `CLS-52 CLS-53: an adopted workspace shows its containers and no agent` | same | With `controlled: false` and `state` `running`, the row has "Adopted" and "Containers run". With `stopped`, it has "Containers stopped". It has no word of `AGENT_SIGNS`, although the object has an `agent`. |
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

**Common mistakes.** Do not write a word of a sign as a literal in this file. Take it from `signs.ts`.

### M4-S2-T10 Send actions and show their errors

- Size: medium
- Depends on: M4-S2-T06
- Implements: CLS-36
- Read: docs/specs/interfaces/server-interface.md section 4 "Calls, results and errors", tables 27 and 28
- Files: create `src/window/client-state/calls.ts`; create `src/window/client-state/use-action.tsx`; change `src/window/client-state/client-store.ts`; change `src/window/app.tsx`; change `src/testing/page.tsx`; create `src/window/client-state/calls.test.tsx`
- Gives:
  - `CallResult` in `src/window/client-state/calls.ts`: `type CallResult<T> = Outcome<T, ErrorCode> & { error?: ApiError }`
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }`
  - `ActionState` in `src/window/client-state/use-action.tsx`: `type ActionState = { kind: "idle" } | { kind: "busy" } | { kind: "done"; result: unknown } | { kind: "failed"; error: ApiError } | { kind: "not-known"; cause: string; error?: ApiError }`
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }`
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null`
  - `WindowParts` in `src/window/client-state/client-store.ts`: `type WindowParts = { env: WindowEnvironment; store: ClientStore; calls: ServerCalls }`
- Uses:
  - `ChangeCall` in `src/shared/api/change-call.ts`: `class ChangeCall<T, R extends string> { constructor(id: string, send: (operationId: string) => Promise<Outcome<T, R>>); run(): Promise<Outcome<T, R>> }` (M4-S1-T05)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `methodEntry` in `src/shared/api/method.ts`: `methodEntry(name: string): Found<MethodDefinition>` (M4-S1-T07)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `StandInFaults` in `src/testing/stand-in-server.ts`: `interface StandInFaults { holdAnswers(): void; releaseAnswers(): void; closeSockets(): void; refuseToken(): void; acceptToken(): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `App` in `src/window/app.tsx`: `App(props: { env: WindowEnvironment; code: string | null }): ReactElement` (M4-S2-T03)

**Goal.** Each action of a person is one call with one operation identifier, and its error is in the place where the person started it.

**Steps**
1. In `calls.ts`, export `ServerCalls`. It sends the headers `Authorization`, `Mindhead-Version`, `Mindhead-Client` and, for each class except `read` in `methodEntry`, `Mindhead-Operation` with `operationId` or a new `newOperationId`.
2. A result that the result schema of the method refuses gives `unknown("bad_answer")`. No answer in 30000 ms gives `unknown("timeout")`, a broken connection `unknown("connection_lost")`. An error with `outcome: "not known"` gives `unknown` with `error`. An error with `outcome: "failure"` gives `failure` with its code and `error`.
3. In `client-store.ts`, add `calls` to `WindowParts`. `app.tsx` and `renderInPage` make it from `env`.
4. In `use-action.tsx`, export `ActionState` and `useAction`. `run` makes one `ChangeCall` and sets `busy`, then `done`, `failed` or `not-known`. `retry` runs the same `ChangeCall` again, thus with the same identifier.
5. Export `ActionResult`. For `failed` it shows `what`, `cause` and `next` in this sequence, then `external` in a `blockquote`, then `Request <request>`. For `not-known` it shows "Mindhead did not answer. It is not known if this occurred." and the control "Try again" if there is an `onRetry`.
6. It stays until the next `run` or until the person selects its control "Close". No timer removes it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-36: a refused action shows its error where it started` | `src/window/client-state/calls.test.tsx` | Two test components `Row` use `useAction("workspace.stop")`. `answerError("workspace.stop", { what: "W", cause: "C", next: "N", code: "host-no-answer" })`. The first row shows `W`, `C` and `N`; the second row does not. |
| `CLS-36: an action without an answer is not known` | same | `closeSockets()` and a `fetch` that rejects one time. The row shows "It is not known if this occurred." "Try again" sends a second request with the same `Mindhead-Operation`, and the state is `done`. |
| `CLS-36: a sign-in error is on the sign-in screen` | same | `App` without a token and a `/login` that answers 429 with `rate-limit` and the cause `C`. `C` is inside the element with the field "Sign-in code or link". |

**Acceptance**

```sh
bun test src/window/client-state/calls.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No timer removes an error.
- [ ] `calls.ts` is the only file of the window that sends a call. `hello` and `/login` are the two exceptions.

**Common mistakes.** Do not show the state of the object as changed before the state says so.

### M4-S2-T10b Stop and start a workspace from the first page

- Size: small
- Depends on: M4-S2-T10, M4-S2-T09
- Implements: CLS-56
- Secondary: CLS-36
- Read: docs/specs/window/client-state.md section 4 "Language"; docs/specs/interfaces/server-interface.md section 4 "Errors"
- Files: change `src/window/client-state/first-page.tsx`; create `src/window/client-state/first-page.test.tsx`; create `tests/browser/language.test.ts`
- Gives: none
- Uses:
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `FirstPage` in `src/window/client-state/first-page.tsx`: `FirstPage(): ReactElement` (M4-S2-T09)
  - `SignInScreen` in `src/window/navigation/sign-in.tsx`: `SignInScreen(props: { env: WindowEnvironment; code: string | null; onSignedIn(): void }): ReactElement` (M4-S2-T03)

**Goal.** A person stops and starts a workspace in its row, and all texts of the window are English in each browser.

**Steps**
1. In `first-page.tsx`, add "Stop" to the row of each controlled workspace with the state `running` and "Start" for `stopped` and `error`. They run `workspace.stop` and `workspace.start` with `useAction`, and show `ActionResult` in the same row.
2. During `busy`, set the control to off. Do not change the shown state before the state from the server changes.
3. Write all texts of the window in English in the code. Format times and numbers with the locale `en`, never with the locale of the browser.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-36: a refused stop shows its error in the row of the workspace` | `src/window/client-state/first-page.test.tsx` | Two workspaces run. `answerError("workspace.stop", ...)` with the cause `C`. "Stop" of the first one shows `C` in its row, and the row of the second one does not contain it. The word of the state stays "Ready". |
| `CLS-56: the texts are English in a browser with a different language` | `tests/browser/language.test.ts` | Open the sign-in screen with `signedIn: false` and the first page, each with `language: "de"` and `"en"`. `document.body.innerText` of the two is equal, and `document.documentElement.lang` is `en`. |

**Acceptance**

```sh
bun test src/window/client-state/first-page.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/language.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The first page has no text from `navigator.language`.

### M4-S2-T11 Measure the state traffic and the display time

- Size: medium
- Depends on: M4-S2-T07, M4-S2-T10b
- Implements: CLS-38, CLS-39
- Read: docs/specs/window/client-state.md section 4 "The limits"; docs/specs/quality/performance.md section 4.1, table 1
- Files: create `src/testing/reference-state.ts`; change `src/server/state-feed.ts`; create `src/server/state-traffic.test.ts`; create `tests/browser/display-time.test.ts`
- Gives:
  - `referenceObjects` in `src/testing/reference-state.ts`: `referenceObjects(): StateObjects`
  - `referenceChanges` in `src/testing/reference-state.ts`: `referenceChanges(second: number): StateObjectChange[]`
  - `TRAFFIC_LIMIT_BYTES` in `src/testing/reference-state.ts`: `const TRAFFIC_LIMIT_BYTES = 102400`
- Uses:
  - `StateObjectChange` in `src/shared/api/state.ts`: `type StateObjectChange = { action: "add" | "replace"; kind: StateKind; id: string; object: { id: string } } | { action: "delete"; kind: StateKind; id: string }` (M4-S1-T01c)
  - `ServerParts` in `src/testing/test-server.ts`: `type ServerParts = { stateSource: StateSource; handlers: Map<string, Handler> }` (M4-S1-T01)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `EventsProbe` in `src/testing/test-server.ts`: `type EventsProbe = { messages: ServerMessage[]; next(): Promise<ServerMessage>; closed: Promise<number>; close(): void }` (M4-S1-T01c)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `StateSource` in `src/shared/api/state.ts`: `interface StateSource { read(): StateObjects; onChange(run: () => void): () => void }` (M4-S1-T01)
  - `StateFeed` in `src/server/state-feed.ts`: `class StateFeed { constructor(source: StateSource, clock: Clock, ids: IdSource); present(): { revision: string; objects: StateObjects }; since(revision: string | null): ServerMessage[]; subscribe(listener: (message: ServerMessage) => void): () => void }` (M4-S1-T02)

**Goal.** Tests with the size of the reference workload show that the updates are small and that the window shows them in time.

**Steps**
1. In `reference-state.ts`, export `referenceObjects` with 60 workspaces, 240 tasks, 4 hosts and 10 projects, and `referenceChanges` with 25 changes of one record each for one second: 15 agent states, 5 terminals or change summaries, 5 tasks. The contents are fixed for each second.
2. Export `TRAFFIC_LIMIT_BYTES = 102400 // CLS-38`, `DISPLAY_LIMIT_MS = 250 // CLS-39` and `INPUT_LIMIT_MS = 100 // CLS-39` in the same file.
3. Run the first test. If the traffic is above the limit, change `StateFeed`: wait 100 ms in the place of 50 ms after `onChange`, so that one update has all changes of 100 ms. Do not remove a field.
4. In the browser test, give the server a stand-in `StateSource` with the reference objects through `parts`. Run 10 seconds of changes, 25 in each second. Put the time of the server into the name of the changed workspace, and read the time at which the text appears with a `MutationObserver`.
5. Measure the input: click "Stop" of a row 100 times and read the time to the next animation frame that shows the control as off. The handler of `workspace.stop` in `parts` answers at once.
6. A test passes if 95 of 100 values are below the limit of CLS-39.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-38: no second has more than 100 KiB for one window` | `src/server/state-traffic.test.ts` | 60 seconds of `referenceChanges` with the test clock and two connections. The bytes of the messages of each connection in each second are less than `TRAFFIC_LIMIT_BYTES`. |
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

### M4-S2-T11b Keep only preferences and unsent text in the local storage

- Size: small
- Depends on: M4-S2-T11
- Implements: CMP-17, CMP-40, CMP-43
- Read: docs/specs/controller/components.md section 5, CMP-17, CMP-40 and CMP-43; docs/specs/window/client-state.md section 4 "Data in the browser"
- Files: change `src/window/client-state/first-page.tsx`; create `src/window/client-state/storage.test.tsx`; create `tests/browser/session.test.ts`
- Gives: none
- Uses:
  - `browserEnvironment` in `src/window/client-state/environment.ts`: `browserEnvironment(): WindowEnvironment` (M4-S2-T03)
  - `createClientStorage` in `src/shared/client-storage.ts`: `createClientStorage(backend: StorageBackend): ClientStorage` (M0-S3-T14)
  - `ClientStorage` in `src/shared/client-storage.ts`: `interface ClientStorage { viewPreference(name: string): Found<string>; setViewPreference(name: string, value: string): void; unsentText(field: string): Found<string>; setUnsentText(field: string, text: string): void; clear(): void }` (M0-S3-T14)
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** The first view preference stays in the browser, and the token does not leave its tab.

**Steps**
1. In `first-page.tsx`, add the check box "Show stopped workspaces", on at the start. Off hides each workspace with the shown state `stopped`, and the text "<n> stopped workspaces are hidden." is there.
2. Keep its value with `createClientStorage(env.local)` and `setViewPreference("show-stopped", "on" or "off")`. Read it one time when the page appears. Each other value counts as `on`.
3. In `storage.test.tsx`, read each file of `src/window/` and look for `localStorage` and `env.local`. Only `environment.ts` can contain the first one, and the second one only as the argument of `createClientStorage`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-17: the preference stays after a new page` | `src/window/client-state/storage.test.tsx` | Switch the check box off. The local storage has `view.show-stopped` with `off`. Render the page again with the same storage: the check box is off. |
| `CMP-40: the window writes the local storage at one place` | same | The search of step 3 finds no other line. It finds a line of a text of the test with `localStorage.setItem`. |
| `CMP-43 CMP-40: the session stays in its tab only` | `tests/browser/session.test.ts` | After a reload, the page shows the first page. A second page of the same browser shows "Sign-in code or link". The session storage of the first has `mindhead.token`. `document.cookie` is empty, and each key of the local storage starts with `view.` or `draft.`. |

**Acceptance**

```sh
bun test src/window/client-state/storage.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/session.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The token is in no value of the local storage and in no cookie.

### M4-S2-T12 Demonstrate the window

- Size: small
- Depends on: M4-S2-T11b
- Implements: none
- Secondary: CLS-10, CLS-14
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m4-s2.ts`; change `tests/browser/session.test.ts`
- Gives: none
- Uses:
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `findBrowser` in `src/testing/browser.ts`: `findBrowser(env: Record<string, string | undefined>, exists: (path: string) => boolean): Outcome<{ program: string } | { address: string }, "no_browser">` (M4-S2-T02)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; stateSource?: StateSource; handlers?: Map<string, Handler>; versions?: readonly number[] }): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S1-T01)

**Goal.** One script shows the window from the sign-in to the recovery, and a person can open the same window.

**Steps**
1. In the browser test, stop the server of the target and start a second `serveController` on the same port with the same controller, so that the token stays.
2. In `demo-m4-s2.ts`, run `bun run build`, start `dist/mindhead serve --port 0` on a temporary `MINDHEAD_HOME`, and add a project from `makeGitRepository` with `dist/mindhead project add`. Use a headless browser of `findBrowser` with `puppeteer-core`.
3. Step 1 of the script gets a sign-in link with `login.code`, opens it and prints the text of the page. Step 2 renames the project with `dist/mindhead project set` and prints the new name from the page.
4. Step 3 ends the server with `SIGKILL`, waits for the stale mark and prints its text. Step 4 starts the server again on the same port, and prints `mark gone` when the mark is away. Step 5 prints the names of the keys in the local storage and the session storage.
5. With the argument `--keep`, the script prints a sign-in link and waits for Enter, so that a person can look at the window.
6. Print `STEP <n> OK: <text>` for each step and `M4-S2 DEMO PASSED` as the last line. Exit with 1 at the first step that fails, and remove the processes and the directory in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-10 CLS-14: the window recovers after a server restart` | `tests/browser/session.test.ts` | After the stop, the page shows "No contact with Mindhead. This data is old." in 15 seconds. After the second start, the text is gone in 15 seconds, and a project that was added in between is on the page. |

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
