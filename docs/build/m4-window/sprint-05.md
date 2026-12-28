# M4-S5 Terminal

Milestone: M4 window
Sprint: M4-S5
Depends on: M4-S4
Requirements: API 27-30; ACC 32-36, 51-52; CLS 19-27
Specifications: docs/specs/interfaces/server-interface.md, docs/specs/quality/accessibility.md, docs/specs/window/client-state.md
Tasks: 14
New dependencies: @xterm/xterm (terminal in the window, conventions.md section 2)

## Goal

A person opens the terminal of an agent or a shell in the window, types into it and sees its output.
The window never sends input into a terminal that it does not show, and never keeps input for later.
A screen reader finds the same lines as text.

## Prerequisites

```sh
bun run check
bun run trace M4-S4
podman info --format '{{.Host.Security.Rootless}}'
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
```

Expected: exit code 0 for each; the trace prints `0 requirements without a test`; `true`.

## Deliveries

- D1: A terminal connection gives the present screen and then the new output (M4-S5-T01, M4-S5-T01b, M4-S5-T02).
- D2: The window keeps a terminal across a loss of its connection and a reload (M4-S5-T03, M4-S5-T03b, M4-S5-T04, M4-S5-T05, M4-S5-T06).
- D3: The terminal can be used with a keyboard and a screen reader (M4-S5-T07, M4-S5-T08).
- D4: A browser test types a command and reads its output (M4-S5-T03b, M4-S5-T10).
- D5: A person opens and ends shells, and drops a file into a terminal (M4-S5-T09, M4-S5-T09b, M4-S5-T09c).

## Tasks

### M4-S5-T01 Connect a client to one terminal

- Size: medium
- Depends on: none
- Implements: API-27, API-28
- Read: docs/specs/interfaces/server-interface.md section 4 "Terminal connections"; docs/specs/interfaces/link-messages.md section 4, the table "Terminals"
- Files: change `src/shared/api/terminals.ts`; change `src/server/terminal-socket.ts`; change `src/server/serve.ts`; change `src/testing/test-server.ts`; create `src/testing/pty-terminals.ts`; create `src/server/terminal-screen.test.ts`
- Gives:
  - `TerminalSource` in `src/shared/api/terminals.ts`: `interface TerminalSource { attach(workspaceId: string, terminal: string, listener: TerminalListener): Promise<Outcome<Attachment, "object-not-known" | "workspace-no-answer">> }`
  - `TerminalListener` in `src/shared/api/terminals.ts`: `interface TerminalListener { screen(snapshot: string, cols: number, rows: number): void; output(bytes: Uint8Array): void; ended(exitCode?: number): void; lost(why: "contact-lost" | "link-closed"): void }`
  - `Attachment` in `src/shared/api/terminals.ts`: `interface Attachment { write(bytes: Uint8Array): Promise<Outcome<true, string>>; resize(cols: number, rows: number): Promise<Outcome<true, string>>; detach(): void }`
  - `terminalRoute` in `src/server/terminal-socket.ts`: `terminalRoute(source: TerminalSource): SocketRoute`
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>`
  - `ServerParts` in `src/testing/test-server.ts`: `type ServerParts = { stateSource: StateSource; handlers: Map<string, Handler>; terminalSource: TerminalSource }`
  - `PtyTerminals` in `src/testing/pty-terminals.ts`: `class PtyTerminals implements TerminalSource { constructor(clock: Clock); open(workspaceId: string, argv?: string[]): Promise<{ terminal: string; pid: number }>; lag(terminal: string): void; loseLink(why: "contact-lost" | "link-closed"): void; restoreLink(): void; failInput(): void; stop(): void }`
- Uses:
  - `terminalRoute` in `src/server/terminal-socket.ts`: `terminalRoute(controller: Controller): SocketRoute` (M3-S2-T13b)
  - `SocketRoute` in `src/server/sockets.ts`: `type SocketRoute = { open(socket: ServerSocket, query: URLSearchParams): void; message(socket: ServerSocket, data: string | Uint8Array): void; close(socket: ServerSocket): void }` (M3-S1-T07)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `TestServer` in `src/testing/test-server.ts`: `type TestServer = { address: string; token: string; clock: TestClock; controller: Controller; engine: FakeEngine; call(method: string, params?: object, headers?: object): Promise<{ status: number; body: unknown }>; openEvents(revision?: string | null): Promise<EventsProbe>; stop(): Promise<void> }` (M4-S1-T01c)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `TerminalClient` in `src/controller/transport/terminal-clients.ts`: `type TerminalClient = { onScreen(screen: string, cols: number, rows: number): void; onOutput(bytes: Uint8Array): void; onTerminalEnded(exitCode?: number): void; onLinkClosed(): void }` (M3-S2-T13)
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void; attach(link: WorkspaceLink, terminal: { id: string; generation: number }, client: TerminalClient): Promise<Outcome<OpenTerminal, string>>; onData(frame: Frame): void }` (M3-S2-T13)
  - `OpenTerminal` in `src/controller/transport/terminal-clients.ts`: `interface OpenTerminal { input(bytes: Uint8Array): Outcome<true, "too_large" | "not_open">; resize(cols: number, rows: number): Promise<Outcome<true, string>>; detach(): Promise<void> }` (M3-S2-T13)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)

**Goal.** `/ws/terminal` gives the present screen of one terminal and then its output, from a source that a test can replace. This is the thin slice. T01b connects the real link.

**Steps**
1. In `terminals.ts`, export `TerminalSource`, `TerminalListener` and `Attachment`. The messages `reset`, `ended` and `size` stay as M3-S2-T13 made them. Output and input are binary messages.
2. In `terminal-socket.ts`, let `terminalRoute` take a `TerminalSource` in the place of the controller. Put its present code for the link (`linkToWorkspace` and `TerminalClients.attach`) into a local `TerminalSource` in `serve.ts`. `onScreen` calls `screen`, `onOutput` calls `output`, `onTerminalEnded` calls `ended`, and `onLinkClosed` calls `lost("link-closed")`.
3. On `open`, call `attach` with the workspace and the terminal of the address. A failure closes the socket with the code 1008 and the cause, before a message.
4. `screen` sends `reset`, `output` sends a binary message. The source calls `screen` first. The socket sends no output before the first `reset`: it keeps it and sends it after.
5. In `serve.ts`, add the option `terminalSource`, and in `test-server.ts` the part `terminalSource`. An address below `/ws/` that is not a route gives 404, as M3-S1-T07 built it.
6. In `pty-terminals.ts`, export `PtyTerminals`. `open` starts `argv`, by default `["sh"]`, with the option `terminal` of `Bun.spawn` in a temporary directory, 80 columns and 24 rows. It keeps the screen with `@xterm/headless` and `@xterm/addon-serialize`, and `attach` gives the serialized screen after all output before it.
7. `lag` drops the output of 1 second and calls `screen` again. `loseLink` calls `lost`, and each `write` fails until `restoreLink`. After `failInput`, the next `write` gives `unknown("no_answer")`. `stop` ends all processes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-28: each connection gets the screen before all output` | `src/server/terminal-screen.test.ts` | Run `echo abc` in a shell of `PtyTerminals`. Open two connections one after the other. The first message of each is `reset` with `cols` 80, `rows` 24 and a `snapshot` that contains `abc`. The output of `echo def` then comes to each in binary messages. |
| `API-27: a terminal of a different workspace is refused` | same | The workspace `w1` with the terminal of `w2` closes with 1008 and no message. `/ws/zz` gives 404. |
| `API-28: output during the attachment comes one time` | same | The shell prints the numbers 1 to 5000. A connection that opens during this gets each number one time in the text of `snapshot` and output, after `@xterm/headless` drew both. |

**Acceptance**

```sh
bun test src/server/terminal-screen.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One connection has exactly one attachment, and a closed connection calls `detach`.
- [ ] `src/server/` contains no engine command.

**Common mistakes.** Do not send output of the first milliseconds before `reset`.

### M4-S5-T01b Read the terminals of a workspace through the link

- Size: medium
- Depends on: M4-S5-T01
- Implements: none
- Secondary: API-27, API-28, CMP-25
- Read: docs/specs/interfaces/link-messages.md section 4, the table "Terminals", and LNK-21 and LNK-25; docs/specs/hosts/transport.md TRN-57
- Files: create `src/controller/components/terminal-source.ts`; change `src/server/serve.ts`; create `src/controller/components/terminal-source.test.ts`; create `tests/e2e/terminal.test.ts`
- Gives:
  - `linkTerminalSource` in `src/controller/components/terminal-source.ts`: `linkTerminalSource(controller: Controller): TerminalSource`
- Uses:
  - `TerminalSource` in `src/shared/api/terminals.ts`: `interface TerminalSource { attach(workspaceId: string, terminal: string, listener: TerminalListener): Promise<Outcome<Attachment, "object-not-known" | "workspace-no-answer">> }` (M4-S5-T01)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void; attach(link: WorkspaceLink, terminal: { id: string; generation: number }, client: TerminalClient): Promise<Outcome<OpenTerminal, string>>; onData(frame: Frame): void }` (M3-S2-T13)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S5-T01)
  - `WorkspaceLink.onStatusChange` in `src/controller/transport/workspace-link.ts`: `onStatusChange(listener: (status: LinkStatus) => void): () => void` (M2-S6-T08b)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `readConnection` in `src/cli/server-connection.ts`: `readConnection(directories: MindheadDirectories): Promise<Outcome<Found<ServerConnection>, "contact-file-not-readable">>` (M3-S2-T02)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)

**Goal.** The real server gives the terminals of a workspace through its link, and tells a client why a terminal connection ended.

**Steps**
1. In `terminal-source.ts`, export `linkTerminalSource`. Move the local source of `serve.ts` here. `serveController` uses it if there is no option `terminalSource`.
2. A workspace without a record of `workspaceKind` gives `object-not-known`. A `failure` of `linkToWorkspace` gives `workspace-no-answer`. A terminal that is not in the terminal list of this link gives `object-not-known` without a request on the link. The moved code reads this list already.
3. `attach` calls `attach` of `link.terminals`. `write` calls `input` of the object that it gives one time and returns its result: `too_large` and `not_open` are a `failure`, and there is no second try (LNK-21). `resize` and `detach` call the functions with the same name.
4. `TerminalClients` attaches again after the event `terminal.lagged` and calls `onScreen` before more output (LNK-25, M2-S6-T09b). Give each such call to `screen`, and send no `term.attach` of your own.
5. Listen with `onStatusChange` of the link. At the state `down`, call `detach()` of the terminal, so that the link does not attach this client again, and then `lost("contact-lost")`. If the controller closes the link, `TerminalClients` calls `onLinkClosed`: call `lost("link-closed")` (TRN-57). The attachment ends in both cases.
6. In the unit test, connect `startTestSupervisor(defaultScript())` with `connect(workspaceId, supervisor)` of `startTestController`.
7. In the end-to-end test, call `terminal.shell` with `{ id }` through the field `client` of the workspace. Open `/ws/terminal` for this terminal at the address of `readConnection`, with the subprotocols `mindhead` and the token, as "src/testing/scripted-workspace.ts" does it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-28: a lagged terminal gets a new screen before more output` | `src/controller/components/terminal-source.test.ts` | The test supervisor of a workspace of `seed()` sends output, `terminal.lagged` and more output. The listener gets `output`, `screen`, `output`, and nothing between the event and `screen`. |
| `API-27: a foreign terminal makes no request` | same | For the workspace of `seed()`, `attach` with a terminal that its test supervisor did not name gives `object-not-known`, and the test supervisor got no `term.attach`. |
| `API-28: a closed link and a broken link are different` | same | End the process of the link: `lost` gets `contact-lost`. Close the link with `close()` in a second case: `lost` gets `link-closed`, one time. |
| `API-28 CMP-25: a real workspace terminal stays after its client leaves` | `tests/e2e/terminal.test.ts` | Start `sleep 1000` in a shell of a scripted workspace, close the connection and open a second one. The screen has `sleep 1000`, and `pgrep -f "sleep 1000"` in the workspace gives the same number. |

**Acceptance**

```sh
bun test src/controller/components/terminal-source.test.ts
bun test tests/e2e/terminal.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No file of `src/server/` sends a request on the link.

### M4-S5-T02 Send input and size to one terminal

- Size: medium
- Depends on: M4-S5-T01b
- Implements: API-29, API-30
- Secondary: API-28
- Read: docs/specs/interfaces/server-interface.md section 4 "Terminal connections"
- Files: change `src/server/terminal-socket.ts`; change `src/shared/api/terminals.ts`; create `src/server/terminal-input.test.ts`
- Gives:
  - `TERMINAL_CLOSE` in `src/shared/api/terminals.ts`: `const TERMINAL_CLOSE: { ended: 4000; inputFailed: 4001; contactLost: 4002; linkClosed: 4003 }`
- Uses:
  - `terminalRoute` in `src/server/terminal-socket.ts`: `terminalRoute(source: TerminalSource): SocketRoute` (M4-S5-T01)
  - `TerminalSource` in `src/shared/api/terminals.ts`: `interface TerminalSource { attach(workspaceId: string, terminal: string, listener: TerminalListener): Promise<Outcome<Attachment, "object-not-known" | "workspace-no-answer">> }` (M4-S5-T01)
  - `Attachment` in `src/shared/api/terminals.ts`: `interface Attachment { write(bytes: Uint8Array): Promise<Outcome<true, string>>; resize(cols: number, rows: number): Promise<Outcome<true, string>>; detach(): void }` (M4-S5-T01)
  - `PtyTerminals` in `src/testing/pty-terminals.ts`: `class PtyTerminals implements TerminalSource { constructor(clock: Clock); open(workspaceId: string, argv?: string[]): Promise<{ terminal: string; pid: number }>; lag(terminal: string): void; loseLink(why: "contact-lost" | "link-closed"): void; restoreLink(): void; failInput(): void; stop(): void }` (M4-S5-T01)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `ServerParts` in `src/testing/test-server.ts`: `type ServerParts = { stateSource: StateSource; handlers: Map<string, Handler>; terminalSource: TerminalSource }` (M4-S5-T01)

**Goal.** Input goes to exactly one terminal one time, or the client learns that it did not.

**Steps**
1. In `terminals.ts`, export `TERMINAL_CLOSE`. These numbers are an addition to the specification.
2. In `terminal-socket.ts`, give each binary message of the client to `Attachment.write` in the sequence of arrival, one after the other.
3. If `write` gives `failure` or `unknown`, close the connection with `inputFailed` and the reason `input-failed`. Drop all input that waits for this connection, and send none of it again (API-30).
4. A text message must be `{ "type": "size", "cols", "rows" }` with integers from 2 to 1000 for `cols` and 1 to 1000 for `rows`. A different message changes nothing and closes only this connection with the code 1007.
5. If two clients show one terminal, the size of the last message applies. Each client gets a `reset` with the new size.
6. The end of the program sends all output, then `ended`, and closes with `ended`. `lost` closes with `contactLost` or `linkClosed`, and its text as the reason.
7. These codes replace 1011 and 1008 of M3-S2-T13 for the end of a connection. The command `attach` treats each of them as a break of the connection and needs no change.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-29: input and size reach only their terminal` | `src/server/terminal-input.test.ts` | Two shells. `echo one` and the size 100 by 30 go to the first. `stty size` in the first prints `30 100`, and in the second `24 80`. The second screen has no `one`. |
| `API-29: an incorrect size changes nothing` | same | `{"type":"size","cols":-1,"rows":10}` and `{"type":"size","cols":"a","rows":10}` close their connection with 1007, and `stty size` in a new connection prints `24 80`. |
| `API-30: failed input closes the connection and is not repeated` | same | After `failInput()`, send `echo x >> file` and Enter in one message. The connection closes with 4001. After 1 second, `file` has at most one line, and a new connection gets no input of the old one. |
| `API-30: input after a failure is dropped` | same | Send three messages in sequence after `failInput()`. `write` was called one time. |
| `API-28: each end has its own close code` | same | The end of the shell gives `ended` and 4000. `loseLink("contact-lost")` gives 4002, and `loseLink("link-closed")` gives 4003. |

**Acceptance**

```sh
bun test src/server/terminal-input.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A slow terminal does not stop the input of a different one.

### M4-S5-T03 Show a terminal and accept input

- Size: medium
- Depends on: M4-S5-T02
- Implements: none
- Secondary: CLS-19, CLS-20
- Read: docs/specs/window/client-state.md section 4 "Terminal connection and input"
- Files: create `src/window/client-state/terminal-connection.ts`; create `src/window/client-state/terminal-display.ts`; change `package.json`; change `bun.lock`; create `src/window/client-state/terminal-connection.test.ts`
- Gives:
  - `TerminalDisplay` in `src/window/client-state/terminal-display.ts`: `interface TerminalDisplay { reset(snapshot: string, cols: number, rows: number, done: () => void): void; write(bytes: Uint8Array, done: () => void): void; lines(): string[]; focus(): void; blur(): void; size(): Size; onInput(run: (bytes: Uint8Array) => void): void; dispose(): void }`
  - `xtermDisplay` in `src/window/client-state/terminal-display.ts`: `xtermDisplay(element: HTMLElement): TerminalDisplay`
  - `memoryDisplay` in `src/window/client-state/terminal-display.ts`: `memoryDisplay(): TerminalDisplay`
  - `TerminalStatus` in `src/window/client-state/terminal-connection.ts`: `type TerminalStatus = { status: "connecting" | "live" | "lost" | "ended" | "closed"; since: number; cause?: string; exitCode?: number }`
  - `WindowTerminalConnection` in `src/window/client-state/terminal-connection.ts`: `class WindowTerminalConnection { constructor(env: WindowEnvironment, id: string, terminal: string, display: TerminalDisplay); status: TerminalStatus; subscribe(run: () => void): () => void; send(bytes: Uint8Array): boolean; resize(cols: number, rows: number): void; start(): void; stop(): void }`
- Uses:
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }` (M4-S2-T03)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `testEnvironment` in `src/testing/page.tsx`: `testEnvironment(overrides?: Partial<WindowEnvironment>): WindowEnvironment` (M4-S2-T03)

**Goal.** One class in the window owns a terminal connection, and it accepts input only when the present screen is drawn. T03b shows it.

**Steps**
1. Run `bun add --exact @xterm/xterm`.
2. In `terminal-display.ts`, export `type Size = { cols: number; rows: number }`, `TerminalDisplay` and `xtermDisplay` with `@xterm/xterm`. `lines` gives all lines of the buffer, history first, without spaces at the end; a wrapped line is one line. Export `memoryDisplay`, which keeps lines of text and calls `done` at once, for the unit tests.
3. In `terminal-connection.ts`, export `TerminalStatus` and `WindowTerminalConnection`. `start` opens `/ws/terminal?workspace=&terminal=&version=&client=` with `env.openSocket` and the protocols of `StateConnection`.
4. `reset` goes to `display.reset`. The status is `live` only after the display called `done` for the `reset` of the present connection. Output before that waits.
5. `send` writes one binary message and gives `true` only in the status `live`. Else it gives `false` and keeps nothing.
6. `resize` sends `{ type: "size", cols, rows }` in the status `live`. A display that fits a new area calls it 100 ms after the last change.
7. `stop` closes the socket and removes each listener. `StandInServer` gives each socket of `/ws/terminal` in `sockets`, and `sendRaw` sends to the newest one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-19: the status is live only after the screen is drawn` | `src/window/client-state/terminal-connection.test.ts` | With a display that keeps `done`, the status is `connecting` after `reset`, and `live` after `done`. |
| `CLS-20: input before the screen is not sent` | same | `send` before `reset` gives `false`. After `live`, `sent` of the socket has no binary message. `send` of `61` then gives `true` and one message. |
| `CLS-19: output before the screen waits` | same | Send output, then `reset` with `abc`. The first call to the display is `reset`. |

**Acceptance**

```sh
bun test src/window/client-state/terminal-connection.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `WindowTerminalConnection.send` writes input to a socket.

**Out of scope.** The loss of a connection (M4-S5-T04), much output (M4-S5-T05, M4-S5-T06) and the text copy (M4-S5-T07).

### M4-S5-T03b Show a terminal and accept input in the page

- Size: medium
- Depends on: M4-S5-T03
- Implements: CLS-19, CLS-20
- Secondary: NAV-49
- Read: docs/specs/window/client-state.md section 4 "Terminal connection and input"
- Files: create `src/window/client-state/terminal-view.tsx`; change `src/window/navigation/agent-page.tsx`; change `scripts/build-window.ts`; create `src/window/client-state/terminal-view.test.tsx`; create `tests/browser/terminal.test.ts`
- Gives:
  - `TerminalView` in `src/window/client-state/terminal-view.tsx`: `TerminalView(props: { workspace: Workspace; terminal: string; display?: (element: HTMLElement) => TerminalDisplay }): ReactElement`
- Uses:
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `xtermDisplay` in `src/window/client-state/terminal-display.ts`: `xtermDisplay(element: HTMLElement): TerminalDisplay` (M4-S5-T03)
  - `memoryDisplay` in `src/window/client-state/terminal-display.ts`: `memoryDisplay(): TerminalDisplay` (M4-S5-T03)
  - `WindowTerminalConnection` in `src/window/client-state/terminal-connection.ts`: `class WindowTerminalConnection { constructor(env: WindowEnvironment, id: string, terminal: string, display: TerminalDisplay); status: TerminalStatus; subscribe(run: () => void): () => void; send(bytes: Uint8Array): boolean; resize(cols: number, rows: number): void; start(): void; stop(): void }` (M4-S5-T03)
  - `registerView` in `src/window/navigation/agent-views.ts`: `registerView(view: string, component: (props: AgentViewProps) => ReactNode): void` (M4-S3-T03)
  - `TouchKeys` in `src/window/navigation/touch-keys.tsx`: `TouchKeys(props: { disabled: boolean; applicationCursor?: boolean; onBytes(bytes: Uint8Array): void }): ReactElement` (M4-S3-T14b)
  - `PtyTerminals` in `src/testing/pty-terminals.ts`: `class PtyTerminals implements TerminalSource { constructor(clock: Clock); open(workspaceId: string, argv?: string[]): Promise<{ terminal: string; pid: number }>; lag(terminal: string): void; loseLink(why: "contact-lost" | "link-closed"): void; restoreLink(): void; failInput(): void; stop(): void }` (M4-S5-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** The view `terminal` of an agent shows its screen, and it accepts input only when this screen is there.

**Steps**
1. In `terminal-view.tsx`, export `TerminalView`. It makes one display and one `WindowTerminalConnection` for its terminal, and stops them when it goes away. `display` is `xtermDisplay` if it is absent.
2. For a status other than `live`, it shows "Input is not available." with the cause, and sets the keyboard, the paste, the file drop and `TouchKeys` to off. The keys and a paste go to `send`.
3. Register the view `terminal` with `registerView`. The terminal of the agent is the entry of `terminals` with `kind` `agent`. The item `terminal` of the address selects a different one. Without a terminal, show "This workspace has no agent terminal."
4. Remove the disabled `TouchKeys` of `AgentPage`: `TerminalView` shows them below the terminal, with `applicationCursor` from the mode of `@xterm/xterm`.
5. When the area changes its size, wait 100 ms and call `resize` with the columns and rows that fit. `build-window.ts` adds the CSS file of `@xterm/xterm` to the end of `window.css`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-19: input is not available before the screen` | `src/window/client-state/terminal-view.test.tsx` | Before `reset`, the view shows "Input is not available." After it, the text is gone. After the socket closes, it is there again. |
| `CLS-20: no control sends input before the screen` | same | Before `reset`, press a key, paste `abc` and press each of the eight touch keys. Each touch key is off, and the socket has no binary message. |
| `CLS-19: a reload shows the present screen again` | same | Render the view a second time. `sockets` has a second entry for `/ws/terminal`, and the view shows "Input is not available." until its `reset`. |
| `CLS-19 CLS-20: a person types a command and reads its output` | `tests/browser/terminal.test.ts` | With `PtyTerminals`, type `echo $((6*7))` and Enter. The text of the terminal has a line `42`. |
| `CLS-20 NAV-49: the touch keys send their bytes` | same | With `touch: true` and the program `cat -v`, press Escape, Up and Enter. The screen has `^[^[[A`. |

**Acceptance**

```sh
bun test src/window/client-state/terminal-view.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/terminal.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The terminal of a hidden view has no open connection.

**Out of scope.** The loss of a connection (M4-S5-T04), much output (M4-S5-T05, M4-S5-T06) and the text copy (M4-S5-T07).

### M4-S5-T04 Handle the loss of a terminal connection

- Size: medium
- Depends on: M4-S5-T03b
- Implements: CLS-21, CLS-22, CLS-23
- Secondary: CLS-9, CLS-19, CLS-40, TRN-57
- Read: docs/specs/window/client-state.md section 4 "Terminal connection and input", and section 6, the list of the terminal connection cases for CLS-40; docs/specs/hosts/transport.md TRN-57
- Files: change `src/window/client-state/terminal-connection.ts`; change `src/window/client-state/terminal-view.tsx`; create `src/window/client-state/terminal-lifecycle.test.tsx`
- Gives: none
- Uses:
  - `WindowTerminalConnection` in `src/window/client-state/terminal-connection.ts`: `class WindowTerminalConnection { constructor(env: WindowEnvironment, id: string, terminal: string, display: TerminalDisplay); status: TerminalStatus; subscribe(run: () => void): () => void; send(bytes: Uint8Array): boolean; resize(cols: number, rows: number): void; start(): void; stop(): void }` (M4-S5-T03)
  - `TerminalStatus` in `src/window/client-state/terminal-connection.ts`: `type TerminalStatus = { status: "connecting" | "live" | "lost" | "ended" | "closed"; since: number; cause?: string; exitCode?: number }` (M4-S5-T03)
  - `TerminalView` in `src/window/client-state/terminal-view.tsx`: `TerminalView(props: { workspace: Workspace; terminal: string; display?: (element: HTMLElement) => TerminalDisplay }): ReactElement` (M4-S5-T03b)
  - `memoryDisplay` in `src/window/client-state/terminal-display.ts`: `memoryDisplay(): TerminalDisplay` (M4-S5-T03)
  - `retryInterval` in `src/window/client-state/retry.ts`: `retryInterval(failures: number): number` (M4-S2-T05)
  - `TERMINAL_CLOSE` in `src/shared/api/terminals.ts`: `const TERMINAL_CLOSE: { ended: 4000; inputFailed: 4001; contactLost: 4002; linkClosed: 4003 }` (M4-S5-T02)
  - `useConnection` in `src/window/client-state/client-store.ts`: `useConnection(): ConnectionStatus` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInFaults` in `src/testing/stand-in-server.ts`: `interface StandInFaults { holdAnswers(): void; releaseAnswers(): void; closeSockets(): void; refuseToken(): void; acceptToken(): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** After a loss, no typed key reaches the program later, and the person knows that a command can be incomplete.

**Steps**
1. In `terminal-connection.ts`, use `retryInterval` for the tries. Give each try a number, and let each event of an older socket return without an effect.
2. When a live connection is lost, set the status `lost` first, and then call `display.blur()`. The view moves the focus to its message, and does not give it back to the terminal by itself.
3. Drop each input event in each status other than `live`. The class has no list of input that waits.
4. If the lost connection sent any input, show "The connection was lost. The terminal can contain incomplete input. Look at it before you type." It stays until the person closes it or types into the new screen.
5. `TERMINAL_CLOSE.ended` gives the status `ended` with the exit code of the message `ended`, and no new try. `inputFailed`, `contactLost` and each other loss start new tries.
6. `TERMINAL_CLOSE.linkClosed` gives the status `closed` and no new try. The view shows "Mindhead closed the link to this workspace. The terminal gets no more output." (TRN-57). It starts again when the shown state of the workspace becomes `running`, or with "Try again".
7. If the status of the state connection is `refused`, stop the tries.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-21: a loss takes the focus out of the terminal` | `src/window/client-state/terminal-lifecycle.test.tsx` | With the focus in the display, close the socket. `blur` ran one time, and `document.activeElement` is the message of the view. |
| `CLS-22 CLS-40: input during the interruption is never sent` | same | Type three keys during the loss. After the new `reset` and `clock.advance(10000)`, the new socket has no binary message. |
| `CLS-23 CLS-40: the message about incomplete input is there` | same | Type `rm -r` and close the socket. "The terminal can contain incomplete input." is there after the new `reset`. Without earlier input, it is not there. |
| `CLS-19 CLS-40: a loss before the first screen starts a new try` | same | Close the socket before `reset`. The status was never `live`. After `clock.advance(1000)`, `sockets` has one new entry. |
| `CLS-22 CLS-40: a new connection before its screen accepts no input` | same | Open the second socket without a `reset` and press a key. The socket has no binary message, also after its `reset`. |
| `CLS-9 CLS-40: a late event of an old connection has no effect` | same | After the new socket is live, send output `old` and a `reset` on the old one. `lines()` of the display is unchanged. |
| `TRN-57: a closed link is shown and starts no new try` | same | Close the socket with 4003. The view shows "Mindhead closed the link to this workspace." After `clock.advance(60000)`, `sockets` has no new entry. A new state `running` after `stopped` gives one. |

**Acceptance**

```sh
bun test src/window/client-state/terminal-lifecycle.test.tsx
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The retry times come from `retry.ts` only.
- [ ] After `stop()`, no timer and no socket stays.

**Common mistakes.** Do not send the input again after a loss, also not the last key.

### M4-S5-T05 Draw output in small parts

- Size: medium
- Depends on: M4-S5-T04
- Implements: CLS-24, CLS-25
- Secondary: CLS-39
- Read: docs/specs/window/client-state.md section 4 "Output that is faster than the display"
- Files: create `src/window/client-state/terminal-output.ts`; change `src/window/client-state/terminal-connection.ts`; change `src/window/client-state/environment.ts`; change `src/testing/page.tsx`; create `src/window/client-state/terminal-output.test.ts`; create `tests/browser/terminal-burst.test.ts`
- Gives:
  - `FrameParts` in `src/window/client-state/environment.ts`: `interface FrameParts { frame(run: () => void): () => void; workTime(): number }`
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment extends FrameParts { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }`
  - `WindowTerminalOutput` in `src/window/client-state/terminal-output.ts`: `class WindowTerminalOutput { constructor(parts: FrameParts, display: TerminalDisplay, onOverflow: () => void); push(bytes: Uint8Array): void; waiting(): number; clear(): void; stop(): void }`
- Uses:
  - `TerminalDisplay` in `src/window/client-state/terminal-display.ts`: `interface TerminalDisplay { reset(snapshot: string, cols: number, rows: number, done: () => void): void; write(bytes: Uint8Array, done: () => void): void; lines(): string[]; focus(): void; blur(): void; size(): Size; onInput(run: (bytes: Uint8Array) => void): void; dispose(): void }` (M4-S5-T03)
  - `WindowTerminalConnection` in `src/window/client-state/terminal-connection.ts`: `class WindowTerminalConnection { constructor(env: WindowEnvironment, id: string, terminal: string, display: TerminalDisplay); status: TerminalStatus; subscribe(run: () => void): () => void; send(bytes: Uint8Array): boolean; resize(cols: number, rows: number): void; start(): void; stop(): void }` (M4-S5-T03)
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }` (M4-S2-T03)
  - `testEnvironment` in `src/testing/page.tsx`: `testEnvironment(overrides?: Partial<WindowEnvironment>): WindowEnvironment` (M4-S2-T03)
  - `PtyTerminals` in `src/testing/pty-terminals.ts`: `class PtyTerminals implements TerminalSource { constructor(clock: Clock); open(workspaceId: string, argv?: string[]): Promise<{ terminal: string; pid: number }>; lag(terminal: string): void; loseLink(why: "contact-lost" | "link-closed"): void; restoreLink(): void; failInput(): void; stop(): void }` (M4-S5-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** A program that writes much does not stop the input of the window.

**Steps**
1. In `environment.ts`, export `FrameParts` and add it to `WindowEnvironment`: `frame` is `requestAnimationFrame`, and `workTime` is `performance.now`. In `page.tsx`, `testEnvironment` gives a `frame` that runs at the next `clock.advance` of 16 ms, and `workTime` from a number that a test display increases.
2. In `terminal-output.ts`, export `FRAME_BUDGET_MS = 4 // CLS-24`, `OUTPUT_LIMIT_BYTES = 262144 // CLS-25` and `WindowTerminalOutput`.
3. In each frame, write parts of 4096 bytes in the sequence of arrival with `display.write`. Start the next part only after `done`. Stop if the work time of this frame plus the time of the largest part so far is above `FRAME_BUDGET_MS`. Continue in the next frame.
4. If one part alone needs more than 4 ms, use half its size for the next parts, down to 256 bytes. Double it again after 10 frames below 2 ms, up to 4096.
5. If a `push` makes `waiting()` larger than `OUTPUT_LIMIT_BYTES`, do not keep the new bytes, and call `onOverflow` one time until `clear`. M4-S5-T06 handles it.
6. `WindowTerminalConnection` gives all output to one `WindowTerminalOutput`. A hidden page has no frames: after 1000 ms with `document.hidden`, close the connection, and open it again when the page is visible.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-24: output is written in its sequence in at most 4 ms of a frame` | `src/window/client-state/terminal-output.test.ts` | With a display that needs 1 ms for 4096 bytes, 200 KiB of numbered lines come out equal to the input, and the work time of each frame is at most 4 ms. |
| `CLS-24: a slow display gets smaller parts` | same | With a display that needs 6 ms for 4096 bytes, the first part has 4096 bytes and the second 2048. From the second frame, the work time of each frame is at most 4 ms. |
| `CLS-25: at most 256 KiB wait` | same | Push 1 MiB without a frame. `waiting()` is never above 262144, and `onOverflow` ran one time. |
| `CLS-24 CLS-39: the window reacts during a burst` | `tests/browser/terminal-burst.test.ts` | A program writes 1 MiB in each second for 5 seconds. Of 100 clicks on a tab of the agent, 95 change `aria-selected` in at most 100 ms. Of 100 measured frames, 95 use at most 4 ms for `WindowTerminalOutput`. |

**Acceptance**

```sh
bun test src/window/client-state/terminal-output.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/terminal-burst.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `display.write` is called in `terminal-output.ts` only.
- [ ] No output is written outside a frame.

### M4-S5-T06 Mark omitted output and get a new screen

- Size: small
- Depends on: M4-S5-T05
- Implements: CLS-26, CLS-27
- Read: docs/specs/window/client-state.md section 4 "Output that is faster than the display", last paragraphs
- Files: change `src/window/client-state/terminal-connection.ts`; change `src/window/client-state/terminal-view.tsx`; create `src/window/client-state/terminal-gap.test.tsx`
- Gives: none
- Uses:
  - `WindowTerminalOutput` in `src/window/client-state/terminal-output.ts`: `class WindowTerminalOutput { constructor(parts: FrameParts, display: TerminalDisplay, onOverflow: () => void); push(bytes: Uint8Array): void; waiting(): number; clear(): void; stop(): void }` (M4-S5-T05)
  - `WindowTerminalConnection` in `src/window/client-state/terminal-connection.ts`: `class WindowTerminalConnection { constructor(env: WindowEnvironment, id: string, terminal: string, display: TerminalDisplay); status: TerminalStatus; subscribe(run: () => void): () => void; send(bytes: Uint8Array): boolean; resize(cols: number, rows: number): void; start(): void; stop(): void }` (M4-S5-T03)
  - `TerminalView` in `src/window/client-state/terminal-view.tsx`: `TerminalView(props: { workspace: Workspace; terminal: string; display?: (element: HTMLElement) => TerminalDisplay }): ReactElement` (M4-S5-T03b)
  - `memoryDisplay` in `src/window/client-state/terminal-display.ts`: `memoryDisplay(): TerminalDisplay` (M4-S5-T03)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** After omitted output, the person sees a gap mark, and the terminal shows a correct screen before more output.

**Steps**
1. When `onOverflow` runs, call `clear()`, set the status to `connecting` and close the socket. Open a new connection at once, not after a retry interval. Its `reset` is the new terminal screen (API-28). Output of the old socket has no effect.
2. Input is not available from the overflow until the new `reset` is drawn (CLS-19).
3. After the new screen, show the gap mark above the terminal: "Mindhead omitted output here at <time>. The program wrote faster than the window can show it." It stays until the person closes it.
4. Two gaps in 10 seconds give one mark with "2 gaps". After three overflows in 10 seconds, wait 1000 ms before the next connection.
5. A `reset` in a live connection (after `terminal.lagged`) is a gap too: clear the waiting output, draw the screen, show the mark, then show later output.
6. A gap shows the message about incomplete input only if this connection sent input in the last 1000 ms.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-26: omitted output shows the gap mark` | `src/window/client-state/terminal-gap.test.tsx` | Send 300 KiB of output without a frame. After the new `reset`, the view has "Mindhead omitted output here at". |
| `CLS-27: the new screen comes before more output` | same | After the overflow, send the output `old` on the old socket: `lines()` has no `old`. Send `reset` with `abc` and the output `def` on the new one: `lines()` has `abc`, then `def`. |
| `CLS-26 CLS-27: a reset of the server is a gap` | same | With 1000 bytes that wait, a second `reset` with `xyz` arrives. `waiting()` is 0, `lines()` starts with `xyz`, and the mark is there. |

**Acceptance**

```sh
bun test src/window/client-state/terminal-gap.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The screen after a gap is equal to the screen of the supervisor.

### M4-S5-T07 Give the terminal a text copy

- Size: medium
- Depends on: M4-S5-T06
- Implements: ACC-32, ACC-33, ACC-51, ACC-52
- Read: docs/specs/quality/accessibility.md section 4.6
- Files: create `src/window/client-state/text-copy.tsx`; change `src/window/client-state/terminal-view.tsx`; change `src/window/client-state/terminal-connection.ts`; change `src/window/window.css`; create `src/window/client-state/text-copy.test.tsx`; create `tests/browser/text-copy.test.ts`
- Gives:
  - `TextCopy` in `src/window/client-state/text-copy.tsx`: `TextCopy(props: { connection: WindowTerminalConnection; display: TerminalDisplay }): ReactElement`
  - `onDrawn` in `src/window/client-state/terminal-connection.ts`: `onDrawn(connection: WindowTerminalConnection, run: () => void): () => void`
- Uses:
  - `WindowTerminalConnection` in `src/window/client-state/terminal-connection.ts`: `class WindowTerminalConnection { constructor(env: WindowEnvironment, id: string, terminal: string, display: TerminalDisplay); status: TerminalStatus; subscribe(run: () => void): () => void; send(bytes: Uint8Array): boolean; resize(cols: number, rows: number): void; start(): void; stop(): void }` (M4-S5-T03)
  - `TerminalDisplay` in `src/window/client-state/terminal-display.ts`: `interface TerminalDisplay { reset(snapshot: string, cols: number, rows: number, done: () => void): void; write(bytes: Uint8Array, done: () => void): void; lines(): string[]; focus(): void; blur(): void; size(): Size; onInput(run: (bytes: Uint8Array) => void): void; dispose(): void }` (M4-S5-T03)
  - `TerminalView` in `src/window/client-state/terminal-view.tsx`: `TerminalView(props: { workspace: Workspace; terminal: string; display?: (element: HTMLElement) => TerminalDisplay }): ReactElement` (M4-S5-T03b)
  - `memoryDisplay` in `src/window/client-state/terminal-display.ts`: `memoryDisplay(): TerminalDisplay` (M4-S5-T03)
  - `PtyTerminals` in `src/testing/pty-terminals.ts`: `class PtyTerminals implements TerminalSource { constructor(clock: Clock); open(workspaceId: string, argv?: string[]): Promise<{ terminal: string; pid: number }>; lag(terminal: string): void; loseLink(why: "contact-lost" | "link-closed"): void; restoreLink(): void; failInput(): void; stop(): void }` (M4-S5-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** A screen reader finds each line of the terminal and its history as text, without a setting.

**Steps**
1. In `terminal-connection.ts`, export `onDrawn`. It calls `run` after each part of output and each screen that the display drew.
2. In `text-copy.tsx`, export `TextCopy`: a `<div role="document" aria-label="Terminal text">` with one `<div>` for each entry of `display.lines()`. `TerminalView` always draws it.
3. Compute the copy again `TEXT_COPY_DELAY_MS = 900 // ACC-33: 1 second with the time to draw` after the last `onDrawn`. During continuous output, compute it at most each 5000 ms.
4. Change only the lines that are different. Keep the elements of equal lines, so that the position of a screen reader stays.
5. In `window.css`, the class `only-screen-reader` puts the copy out of sight with `clip-path: inset(50%)`, `position: absolute`, 1 pixel of size and `overflow: hidden`. Do not use `display: none`, `visibility: hidden` or `aria-hidden`.
6. The drawn area of the terminal library has `aria-hidden="true"`, except its input field. The input field has the name "Terminal input of <agent>".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-32 ACC-33: the copy has each line 1 second after the output stops` | `src/window/client-state/text-copy.test.tsx` | Write 500 numbered lines. After `clock.advance(1000)`, the texts of the lines of the copy are equal to `display.lines()`. |
| `ACC-33: equal lines keep their element` | same | One more line of output. The elements of the 500 earlier lines are the same objects. |
| `ACC-51: the copy is there without a setting` | same | With empty storages, the copy is in the page at the first screen. |
| `ACC-32 ACC-51: a new profile has the text copy in the accessibility tree` | `tests/browser/text-copy.test.ts` | Print 500 lines in a real shell. The accessibility tree of the browser has the first and the last line. |
| `ACC-52: the copy is not visible` | same | The picture of the view with the copy is equal to the picture after the copy is removed from the page. |

**Acceptance**

```sh
bun test src/window/client-state/text-copy.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/text-copy.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The copy adds no second scroll area, no Tab stop and no live region.
- [ ] The copy of 10000 lines is computed in parts of at most 1000 lines for each frame.

### M4-S5-T08 Speak new output and the loss of input

- Size: medium
- Depends on: M4-S5-T07
- Implements: ACC-34, ACC-35, ACC-36
- Read: docs/specs/quality/accessibility.md section 4.5 with table 1, and section 4.6
- Files: create `src/window/accessibility/announcer.tsx`; create `src/window/client-state/spoken-output.tsx`; change `src/window/client-state/terminal-view.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/client-state/spoken-output.test.tsx`; create `tests/browser/terminal-speech.test.ts`
- Gives:
  - `Announcer` in `src/window/accessibility/announcer.tsx`: `Announcer(): ReactElement`
  - `announce` in `src/window/accessibility/announcer.tsx`: `announce(text: string, kind: "polite" | "assertive"): void`
  - `SpokenOutput` in `src/window/client-state/spoken-output.tsx`: `SpokenOutput(props: { connection: WindowTerminalConnection; display: TerminalDisplay }): ReactElement`
- Uses:
  - `WindowTerminalConnection` in `src/window/client-state/terminal-connection.ts`: `class WindowTerminalConnection { constructor(env: WindowEnvironment, id: string, terminal: string, display: TerminalDisplay); status: TerminalStatus; subscribe(run: () => void): () => void; send(bytes: Uint8Array): boolean; resize(cols: number, rows: number): void; start(): void; stop(): void }` (M4-S5-T03)
  - `TerminalDisplay` in `src/window/client-state/terminal-display.ts`: `interface TerminalDisplay { reset(snapshot: string, cols: number, rows: number, done: () => void): void; write(bytes: Uint8Array, done: () => void): void; lines(): string[]; focus(): void; blur(): void; size(): Size; onInput(run: (bytes: Uint8Array) => void): void; dispose(): void }` (M4-S5-T03)
  - `TerminalView` in `src/window/client-state/terminal-view.tsx`: `TerminalView(props: { workspace: Workspace; terminal: string; display?: (element: HTMLElement) => TerminalDisplay }): ReactElement` (M4-S5-T03b)
  - `onDrawn` in `src/window/client-state/terminal-connection.ts`: `onDrawn(connection: WindowTerminalConnection, run: () => void): () => void` (M4-S5-T07)
  - `memoryDisplay` in `src/window/client-state/terminal-display.ts`: `memoryDisplay(): TerminalDisplay` (M4-S5-T03)
  - `PtyTerminals` in `src/testing/pty-terminals.ts`: `class PtyTerminals implements TerminalSource { constructor(clock: Clock); open(workspaceId: string, argv?: string[]): Promise<{ terminal: string; pid: number }>; lag(terminal: string): void; loseLink(why: "contact-lost" | "link-closed"): void; restoreLink(): void; failInput(): void; stop(): void }` (M4-S5-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** A person with a screen reader can let the window speak new output, and always hears when the terminal does not accept input.

**Steps**
1. In `announcer.tsx`, export `Announcer` with one polite and one assertive live region, which `Shell` draws one time, and `announce`. The region is empty for 100 ms before each text, so that an equal text is spoken again. M4-S11 uses this file for all announcements.
2. In `spoken-output.tsx`, export `SpokenOutput`: a button "Speak new output" with `aria-pressed`. It is off when the view opens, and it is not in the preferences.
3. With the button on, wait until `onDrawn` is silent for 1000 ms. Then announce the lines that are new since the last announcement, at most the last 10 (`SPOKEN_LINES = 10 // ACC-35`). If there were more, start with "<n> lines omitted."
4. A line that changed in place, for example a progress bar, counts one time with its last text.
5. When the status of the terminal connection leaves `live` and the terminal had the focus, announce "Terminal input is not available." one time as polite. When it is `live` again, announce "Terminal input is available."
6. The input field gets `aria-disabled="true"` and `aria-describedby` with the message of the view when the input is not available.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-34: new output is silent until the control is on` | `src/window/client-state/spoken-output.test.tsx` | 100 lines with the control off and `clock.advance(2000)`: the two regions are empty. After a new render, `aria-pressed` is `false`. |
| `ACC-35: one announcement has at most 10 lines` | same | With the control on, 100 lines and `clock.advance(1100)`: the polite region has "90 lines omitted." and exactly the last 10 lines. |
| `ACC-35: continuous output is not spoken` | same | A line each 200 ms for 10 seconds. The regions stay empty until 1000 ms after the last line. |
| `ACC-36: a loss of input is spoken one time` | same | With the focus in the terminal, close the socket and let three tries fail. The polite region got "Terminal input is not available." one time, and the input field has `aria-disabled` `true`. |
| `ACC-34 ACC-36: the accessibility tree has the control and the state` | `tests/browser/terminal-speech.test.ts` | `page.accessibility.snapshot()` has the button "Speak new output" with `pressed` `false`. After `loseLink("contact-lost")`, the input field has `disabled` `true`. |

**Acceptance**

```sh
bun test src/window/client-state/spoken-output.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/terminal-speech.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window has exactly two live regions.
- [ ] No terminal output is in a live region with the control off.

### M4-S5-T09 Open shells and drop files

- Size: medium
- Depends on: M4-S5-T08
- Implements: none
- Secondary: CLS-19
- Read: docs/specs/window/client-state.md section 4 "Terminal connection and input", last paragraph; docs/specs/interfaces/server-interface.md tables 9 and 21, rows `terminal.shell` and `terminal.close`
- Files: create `src/window/client-state/shell-view.tsx`; change `src/controller/lifecycle/calls.ts`; change `src/window/app.tsx`; create `src/window/client-state/shell-view.test.tsx`; change `tests/e2e/terminal.test.ts`
- Gives:
  - `ShellView` in `src/window/client-state/shell-view.tsx`: `ShellView(props: AgentViewProps): ReactElement`
- Uses:
  - `AgentViewProps` in `src/window/navigation/agent-views.ts`: `type AgentViewProps = { workspace: Workspace; item: Record<string, string> }` (M4-S3-T03)
  - `registerView` in `src/window/navigation/agent-views.ts`: `registerView(view: string, component: (props: AgentViewProps) => ReactNode): void` (M4-S3-T03)
  - `TerminalView` in `src/window/client-state/terminal-view.tsx`: `TerminalView(props: { workspace: Workspace; terminal: string; display?: (element: HTMLElement) => TerminalDisplay }): ReactElement` (M4-S5-T03b)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)

**Goal.** A person opens and ends shells of a workspace. The file drop follows in T09b and T09c.

**Steps**
1. In `shell-view.tsx`, export `ShellView` and register it for the view `shell`. `app.tsx` imports the file. It shows a tab for each entry of `terminals` with the kind `shell`, `setup` or `command`, with its title and, after its end, "ended with <exit code>".
2. "New shell" sends `terminal.shell`, and then selects the new terminal through the item `terminal` of the address with `go`. The selected tab shows `TerminalView`.
3. "End" sends `terminal.close`. If the program runs, a `Dialog` asks first: "End the program in this terminal?" with "End" and "Cancel".
4. A terminal that ended stays with its last screen until the state does not have it.
5. In `src/controller/lifecycle/calls.ts`, add the handler `terminal.close`. It gets the link with `linkToWorkspace` and sends `term.close` with `requestChange` and `context.operation`. A `failure` of `linkToWorkspace` gives `workspace-no-answer`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-19: a new shell opens in its own tab` | `src/window/client-state/shell-view.test.tsx` | "New shell" sends one `terminal.shell`. After its answer and the new state, `location.hash` has `terminal=<id>`, and the tab is selected and shows "Input is not available." until its `reset`. |
| `CLS-19: a running shell ends only after a question` | same | "End" opens the dialog, and `requests` has no `terminal.close`. "End" in the dialog sends one. For a terminal with `running: false`, "End" sends it at once. |
| `CLS-19: an ended shell shows its exit code` | same | A terminal with `running: false` and `exitCode` 3 has "ended with 3" in its tab. |
| `CLS-19: a real shell ends` | `tests/e2e/terminal.test.ts` | `terminal.shell`, then `terminal.close` in a scripted workspace. `call("state")` has this terminal with `running` `false`, or not at all. |

**Acceptance**

```sh
bun test src/window/client-state/shell-view.test.tsx
bun test tests/e2e/terminal.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The view `terminal` shows only the terminal of the agent, except if the address names a different one.

**Common mistakes.** Do not remove the tab of a terminal before the state does it.

### M4-S5-T09b Write one file of a workspace

- Size: small
- Depends on: M4-S5-T09
- Implements: none
- Secondary: CLS-35
- Read: docs/specs/interfaces/server-interface.md tables 10 and 22, row `file.write`; docs/specs/interfaces/link-messages.md section 4, row `fs.write`, and LNK-28
- Files: create `src/controller/files/calls.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/files/calls.test.ts`; create `tests/e2e/drop.test.ts`
- Gives:
  - `controllerFileHandlers` in `src/controller/files/calls.ts`: `controllerFileHandlers(controller: Controller): Map<string, Handler>`
- Uses:
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `ALL_METHODS` in `src/shared/api/all-methods.ts`: `const ALL_METHODS: ReadonlyMap<string, MethodDefinition>` (M4-S1-T07b)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `seedWorkspaces` in `src/testing/test-server.ts`: `seedWorkspaces(server: TestServer, names: string[]): Promise<{ projectId: string; workspaceIds: string[] }>` (M4-S1-T01)
  - `connectSupervisor` in `src/testing/test-server.ts`: `connectSupervisor(server: TestServer, workspaceId: string, supervisor: TestSupervisor): Promise<Outcome<HelloAnswer>>` (M4-S1-T01)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)

**Goal.** The thin form of `file.write` stores a file in a workspace, and never replaces a file that the client did not read.

**Steps**
1. In `calls.ts`, export `controllerFileHandlers` with `file.write`, and add it to `productHandlers`. M4-S7 adds file reads and replaces this thin handler when it adds the editor. The definition is in `ALL_METHODS`.
2. The handler gets the link with `linkToWorkspace` and sends `fs.write` with `requestChange`: `path`, `contents` in Base64 and `saveVersion`, which is the save version of the call. A call without a version sends `absent`, so that the supervisor refuses it if the file exists.
3. An error that starts with `version_changed` gives `file-conflict`, a `failure` of `linkToWorkspace` gives `workspace-no-answer`, and an answer that does not come gives `unknown`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-35: a conflict and a lost answer are different` | `src/controller/files/calls.test.ts` | A test supervisor that `connectSupervisor` linked to a workspace of `seedWorkspaces` answers `fs.write` with the error `version_changed`: 409 and `file-conflict`. It does not answer: `outcome` is `not known`. The supervisor got one `fs.write` in each case. |
| `CLS-35: a dropped file is in the workspace` | `tests/e2e/drop.test.ts` | `file.write` to `/home/agent/drops/x.txt` in a scripted workspace. `cat` of the file gives the contents. A second write without a version gives `file-conflict`, and the contents stay. |

**Acceptance**

```sh
bun test src/controller/files/calls.test.ts
bun test tests/e2e/drop.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The handler writes no file on the controller machine.

### M4-S5-T09c Drop a file into a terminal

- Size: small
- Depends on: M4-S5-T09b
- Implements: none
- Secondary: CLS-22
- Read: docs/specs/window/client-state.md section 4 "Terminal connection and input", last paragraph
- Files: create `src/window/client-state/terminal-drop.ts`; change `src/window/client-state/terminal-view.tsx`; create `src/window/client-state/terminal-drop.test.tsx`
- Gives:
  - `dropFile` in `src/window/client-state/terminal-drop.ts`: `dropFile(calls: ServerCalls, workspaceId: string, file: File): Promise<CallResult<string>>`
- Uses:
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `CallResult` in `src/window/client-state/calls.ts`: `type CallResult<T> = Outcome<T, ErrorCode> & { error?: ApiError }` (M4-S2-T10)
  - `TerminalView` in `src/window/client-state/terminal-view.tsx`: `TerminalView(props: { workspace: Workspace; terminal: string; display?: (element: HTMLElement) => TerminalDisplay }): ReactElement` (M4-S5-T03b)
  - `WindowTerminalConnection` in `src/window/client-state/terminal-connection.ts`: `class WindowTerminalConnection { constructor(env: WindowEnvironment, id: string, terminal: string, display: TerminalDisplay); status: TerminalStatus; subscribe(run: () => void): () => void; send(bytes: Uint8Array): boolean; resize(cols: number, rows: number): void; start(): void; stop(): void }` (M4-S5-T03)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `StandInFaults` in `src/testing/stand-in-server.ts`: `interface StandInFaults { holdAnswers(): void; releaseAnswers(): void; closeSockets(): void; refuseToken(): void; acceptToken(): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person gives an agent a file by a drop or a paste, and its path is typed into the terminal.

**Steps**
1. In `terminal-drop.ts`, export `dropFile`. It sends `file.write` with the path `/home/agent/drops/<name>` and gives this path. Each character of the name other than letters, digits, `.`, `_` and `-` becomes `-`, and the name has at most 100 characters.
2. For `file-conflict`, try the name with `-2` before its ending, then `-3`, up to `-99`.
3. Refuse a file above `DROP_LIMIT_BYTES = 20971520` before the upload, with "The file has <n> MiB. The maximum is 20 MiB." This limit is an addition to the specification.
4. In `terminal-view.tsx`, a drop and a paste with a file call `dropFile`. During the upload, show the name and "Saves the file". A failure shows its cause and types nothing.
5. After success, send the path and one space if the status is `live` and the connection is the same one as at the drop. Else show the path as text with "Copy".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-22: a dropped file is saved and its path is typed` | `src/window/client-state/terminal-drop.test.tsx` | Drop `a b;$(x).png`. `file.write` has the path `/home/agent/drops/a-b---x-.png`, and the socket gets exactly this path and a space. |
| `CLS-22: a file with the name of a different one gets a number` | same | The first answer is `file-conflict`. The second path is `/home/agent/drops/a-2.png`. |
| `CLS-22: a path is not typed after a loss` | same | Close the socket during the upload. No socket gets a binary message, also after a new `reset`, and the view has the path and "Copy". |
| `CLS-22: a large file is refused before the upload` | same | A file of 20971521 bytes gives "The maximum is 20 MiB." and no entry in `requests`. |

**Acceptance**

```sh
bun test src/window/client-state/terminal-drop.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The typed path contains only the characters of step 1 and `/`.

**Common mistakes.** Do not type Enter after the path.

### M4-S5-T10 Demonstrate a terminal in the window

- Size: small
- Depends on: M4-S5-T09c
- Implements: none
- Secondary: API-28, CLS-19
- Read: docs/build/conventions.md sections 6.4 and 8
- Files: create `scripts/dev/demo-m4-s5.ts`; create `tests/browser/terminal-workspace.test.ts`
- Gives: none
- Uses:
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `findBrowser` in `src/testing/browser.ts`: `findBrowser(env: Record<string, string | undefined>, exists: (path: string) => boolean): Outcome<{ program: string } | { address: string }, "no_browser">` (M4-S2-T02)

**Goal.** A person types in a real workspace through a real browser.

**Steps**
1. The browser test needs an engine and a browser. It uses the first target of `forEachTarget` and the page of `BrowserTarget`. A missing engine fails the test.
2. In `demo-m4-s5.ts`, start `dist/mindhead serve`, make a workspace with the harness `scripted` and open its page in a headless browser of `findBrowser`.
3. Step 1 types `$ echo hello` as a prompt into the agent terminal and prints the line `hello`. Step 2 opens a shell, types `id` and prints the line. Step 3 loads the page again and prints that the same line is there.
4. Step 4 ends the link program of the workspace, types a key, and prints the message about the loss and that the new screen does not have this key. Step 5 prints the first five lines of the text copy.
5. Print `STEP <n> OK: <text>` for each step and `M4-S5 DEMO PASSED` as the last line. Exit with 1 at the first step that fails, and remove the workspace and the directory in each case. With `--keep`, print a sign-in link and wait for Enter.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-28 CLS-19: a command in a real workspace shows its output after a reload` | `tests/browser/terminal-workspace.test.ts` | Type `id` in a shell. The text copy has a line that starts with `uid=59000`. Load the page again. The same line is there. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/terminal-workspace.test.ts
bun scripts/dev/demo-m4-s5.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and the last line `M4-S5 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The demonstration removes its workspace and its directory.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| ACC-36 | A real screen reader says that the input is not available. | M6-S9 |
| ACC-35 | The transcript of a real screen reader has at most 10 lines for one announcement. | M6-S9 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run trace M4-S5
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s5.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows `uid=59000`. Step 4 shows "The terminal can contain incomplete input." The last line is `M4-S5 DEMO PASSED`.
